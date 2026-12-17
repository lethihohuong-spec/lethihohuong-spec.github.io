(function () {
  window.BLOG_LANG = 'en';
  try {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;
  const { file, where } = window.BLOG;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    '78-4': {
      time: '240 min', level: 'Capstone', project: true,
      goals: [
        'Build registration, login and JWT with Spring Security 7 in stateless, deny-by-default mode',
        'Defend against the classic attacks: email probing, password guessing, token forgery, privilege escalation, stale roles',
        'Validate configuration at startup (fail-fast) and keep no secrets in the repo',
        'Bring 401/403 errors from the filter layer into the same Problem Details contract; understand the "catch-all swallows AccessDeniedException" trap',
        'Verify with tests and by running the real application over HTTP',
      ],
      blocks: [
        where('step-04', 'After this step: 65 green tests. This is the longest step.'),
        ...window.BLOG.handsOn('step-04'),

        h('1. Threat model: what are we defending against?'),
        table(['What the attacker does', 'Defense in this step'], [
          ['Mass password guessing (brute force, password spraying)', '<code>LoginAttemptLimiter</code>: limits per email AND per IP, returns 429 + <code>Retry-After</code>'],
          ['Probing which emails are registered (enumeration)', 'A generic error message for every login failure; <strong>always hash once</strong> even when the email does not exist (defeats timing measurement)'],
          ['Forging tokens (editing the payload, <code>alg:none</code>, signing with another key, another issuer, expired)', '<code>NimbusJwtDecoder</code> accepts only HS256 and checks the signature, <code>exp</code> and <code>iss</code>'],
          ['Keeping an old token after the account is locked or demoted', 'Load the user from the database <strong>on every request</strong>: locking or changing roles takes effect immediately'],
          ['Granting oneself ADMIN at registration (<code>"role":"ADMIN"</code> in the body)', 'The DTO has no <code>role</code> field; the role is always <code>USER</code>'],
          ['Passing a very long password to fool bcrypt', 'bcrypt only uses the first 72 bytes: reject passwords &gt; 72 bytes'],
          ['Exhausting memory by trying millions of random emails', 'The counter is an LRU capped at 10,000 keys'],
        ]),

        h('2. Validated configuration, no secrets in the repo'),
        file('step-04', 'src/main/java/com/acme/blog/config/AppProperties.java', { from: '@Validated', to: 'public record Login' }),
        file('step-04', 'src/main/java/com/acme/blog/security/JwtConfig.java'),
        ul([
          '<code>app.jwt.secret</code> <strong>has no default value</strong>: if <code>JWT_SECRET</code> is missing the application does not start. A "convenient" default would be forgotten and turn into the production key.',
          'A key &lt; 32 bytes is rejected at startup (<code>JwtConfigTest</code>): HS256 needs a long enough key.',
          '<code>.macAlgorithm(MacAlgorithm.HS256)</code>: the decoder accepts <strong>only</strong> HS256, so an <code>alg: none</code> token or any other algorithm is rejected.',
          '<code>JwtValidators.createDefaultWithIssuer</code> checks both expiry (<code>exp</code>, <code>nbf</code>) and <code>iss</code>.',
        ]),
        note('HS256 (a symmetric key) makes sense when <strong>one</strong> service both issues and verifies tokens. When several services verify, use an asymmetric key (RS256/ES256) or delegate to Keycloak (lesson 48). This is ADR-0002.'),

        h('3. Issuing tokens and loading the user from the database'),
        file('step-04', 'src/main/java/com/acme/blog/security/JwtService.java', { from: 'public IssuedToken issue', to: 'public record IssuedToken' }),
        p('The <code>roles</code> claim is informational for the client only. <strong>The server does not rely on it</strong>:'),
        file('step-04', 'src/main/java/com/acme/blog/security/DbBackedJwtAuthenticationConverter.java'),
        warn('<strong>A deliberate trade-off:</strong> every authenticated request costs <em>one primary-key query</em>. In return, locking an account and changing a role take effect <strong>immediately</strong> instead of waiting for the token to expire (up to 30 minutes). If you measure this as a bottleneck, add a cache of a few seconds and accept that delay for account locking. Record this decision as an ADR (we do that in step 11).'),
        note('This converter is <strong>deliberately not a Spring bean</strong>. My first version was a <code>@Component</code> and broke <code>@WebMvcTest</code>: the web slice automatically loads every bean of type <code>Converter</code>, which pulled in <code>UserRepository</code>, which the slice does not have. See the error table in section 9.'),

        h('4. SecurityConfig: deny by default'),
        file('step-04', 'src/main/java/com/acme/blog/security/SecurityConfig.java'),
        ul([
          '<strong>Everything must be authenticated by default</strong> (<code>anyRequest().authenticated()</code>); we only <em>open</em> what must be open, listed explicitly. If you add a new endpoint and forget to declare it, it is safe by default, not wide open.',
          '<strong>Disabling CSRF is correct here</strong>: CSRF only targets authentication by <em>cookies</em> that the browser sends automatically. We use the <code>Authorization</code> header (which browsers do not send automatically) and there is no session.',
          '<strong>CORS is closed by default</strong>: the list of origins comes from configuration and is empty by default. Credentials are not allowed.',
          '<code>PasswordEncoderFactories.createDelegatingPasswordEncoder()</code> stores passwords as <code>{bcrypt}$2a$…</code>: changing the algorithm later does not break old passwords because the prefix tells which algorithm was used.',
        ]),

        h('5. Security errors go through the same Problem Details contract'),
        p('401/403 errors happen at the <em>filter layer</em>, before reaching the controller, so <code>@RestControllerAdvice</code> never sees them. By default Spring Security returns an empty body. We forward them to a <code>HandlerExceptionResolver</code> so that <code>GlobalExceptionHandler</code> itself builds the response:'),
        file('step-04', 'src/main/java/com/acme/blog/security/ProblemAuthenticationEntryPoint.java', { from: 'class ProblemAuthenticationEntryPoint', to: '    @Override' }),
        file('step-04', 'src/main/java/com/acme/blog/web/error/GlobalExceptionHandler.java', { from: 'bảo mật', to: 'handleAccessDenied' }),
        warn('<strong>The classic trap:</strong> if there is an <code>@ExceptionHandler(Exception.class)</code> at the end <em>without</em> a dedicated handler for <code>AccessDeniedException</code>, an error from <code>@PreAuthorize</code> thrown inside a controller is swallowed by the generic handler and returns <strong>500</strong> instead of 403. The more specific handler always wins, so the two security handlers above are <strong>mandatory</strong>. (Step 8 uses <code>@PreAuthorize</code>, and the permission-table test in step 9 will catch this if you forget.)'),
        p('The 401 message is deliberately <strong>generic</strong>: it does not say what is wrong with the token (expired, bad signature, locked account), so it does not help an attacker.'),

        h('6. AuthService: where small details decide safety'),
        file('step-04', 'src/main/java/com/acme/blog/auth/AuthService.java', { from: 'static final int MAX_PASSWORD_BYTES', to: 'public TokenResponse login' }),
        file('step-04', 'src/main/java/com/acme/blog/auth/AuthService.java', { from: 'public TokenResponse login', to: 'public void changePassword' }),
        h3('Every line in <code>login</code> has a reason'),
        ul([
          '<strong><code>matches()</code> is called exactly once, even when there is no account</strong> (against <code>dummyHash</code>). Otherwise a login with a nonexistent email returns in a few milliseconds while a real email takes tens to hundreds of milliseconds (bcrypt hashing time, depending on the machine; I have not measured a specific number): an attacker who measures timing knows which emails exist.',
          '<strong>One message for every failure</strong> (wrong email, wrong password, locked account): <code>"Email hoặc mật khẩu không đúng."</code> (in English: "Incorrect email or password.")',
          '<strong>Check the limit BEFORE hashing</strong>: if locked out, return 429 immediately and save bcrypt CPU.',
          '<strong>Registration</strong>: <code>existsByEmail</code> is not enough when two requests arrive at the same time: the unique index is the real safeguard, so we catch <code>DataIntegrityViolationException</code> and return 409 instead of 500. (The parallel test in step 9 proves it.)',
          '<strong>72 bytes, not 72 characters</strong>: "ế" takes 3 bytes, so 30 "ế" characters are 90 bytes. bcrypt only uses the first 72 bytes, so accepting longer passwords misleads users about their strength.',
        ]),
        file('step-04', 'src/main/java/com/acme/blog/security/LoginAttemptLimiter.java', { from: 'public synchronized void assertAllowed', to: 'public synchronized void recordSuccess' }),
        ul([
          'The limit per <strong>email</strong> (5 attempts/15 minutes) stops password guessing against one account; the limit per <strong>IP</strong> (4 times higher) stops password spraying (trying one password against many emails). The IP threshold is wider because many people can share one IP.',
          '<code>Retry-After</code> is computed correctly: the moment the oldest failure leaves the window.',
          '<strong>The real limitation of this layer</strong> (ADR-0007): the state lives in the memory of ONE instance; with several instances each counts separately. Production needs an additional limit at the gateway or in a shared store.',
        ]),

        h('7. Controllers and DTOs'),
        file('step-04', 'src/main/java/com/acme/blog/auth/RegisterRequest.java'),
        file('step-04', 'src/main/java/com/acme/blog/auth/MeController.java', { from: '@GetMapping', to: '@PostMapping("/password")' }),
        note('<code>/api/me</code> takes the identity from <code>@AuthenticationPrincipal</code> (the authenticated token), <strong>never</strong> from a path parameter. This is the foundational principle for step 5.'),

        h('8. Testing'),
        h3('Attacks on the token'),
        file('step-04', 'src/test/java/com/acme/blog/auth/AuthFlowTest.java', { from: 'void tamperedTokenIsRejected', to: 'void tokenOfADeletedUserStopsWorkingImmediately' }),
        h3('Roles come from the database, not from the token'),
        file('step-04', 'src/test/java/com/acme/blog/auth/AuthFlowTest.java', { from: 'void roleChangesTakeEffectImmediately', to: '    // ───────────────────────── đổi mật khẩu' }),
        p('The same old token (the <code>roles</code> claim still says <code>USER</code>), but after the role in the database changes to ADMIN, the request gets through the authorization gate (404 because the endpoint does not exist yet, not 403). That is proof the server does not trust the claim in the token.'),
        h3('Defending against password guessing'),
        file('step-04', 'src/test/java/com/acme/blog/auth/AuthFlowTest.java', { from: 'void loginFailuresAreIndistinguishable', to: '    // ───────────────────────── token' }),
        file('step-04', 'src/test/java/com/acme/blog/security/LoginAttemptLimiterTest.java', { from: 'void memoryIsBoundedEvenIfAnAttackerTriesMillionsOfEmails', to: '        assertThat(limiter.trackedKeys())' }),
        p('Time in the tests is controlled by <code>MutableClock</code> (a fake clock you can advance) instead of <code>Thread.sleep</code>: the 15-minute window test runs in milliseconds and is never flaky.'),
        file('step-04', 'src/test/java/com/acme/blog/support/MutableClock.java', { from: 'public final class MutableClock', to: '    @Override' }),

        h('9. Running the real application over HTTP'),
        p('MockMvc cannot prove everything (a real Tomcat, real filters, real character encoding). I ran <code>DevApplication</code> on port 8095 and called it with <code>curl</code>. Real results (the <code>detail</code> texts are the application\'s real Vietnamese messages: "A valid login is required to perform this action.", "This email is already registered.", "You do not have permission to perform this action."):'),
        code(J`
== /api/me when not logged in -> 401 problem+json
HTTP/1.1 401
WWW-Authenticate: Bearer
Content-Type: application/problem+json
{"detail":"Cần đăng nhập hợp lệ để thực hiện thao tác này.","status":401,"title":"Unauthorized",
 "type":"urn:blog-api:problem:unauthorized","code":"unauthorized"}

== duplicate registration (different letter case) -> 409
{"detail":"Email này đã được đăng ký.","status":409,"title":"Conflict",
 "type":"urn:blog-api:problem:email-already-registered","code":"email-already-registered"}

== token payload: does NOT contain a password or email
{"iss":"blog-api","sub":"5b312cdd-0bf8-4368-89b8-e5abf54332a8","exp":1796711835,
 "iat":1796710035,"jti":"5f3e739c-3f70-466e-962f-22d57df07c83","roles":["USER"]}

== /api/admin with a USER token -> 403
{"detail":"Bạn không có quyền thực hiện thao tác này.","status":403,"title":"Forbidden",
 "type":"urn:blog-api:problem:forbidden","code":"forbidden"}
`, { lang: 'text', title: 'Real curl output (abridged)' }),
        warn('<strong>A JWT is only signed, not encrypted.</strong> Anyone holding the token can read the payload (<code>base64</code>). So the payload must not contain a password, email or any secret, and we only put <code>sub</code>, <code>roles</code>, <code>iss</code>, timestamps and <code>jti</code> in it.'),

        h('10. What happened while I built this step'),
        p('These are <strong>real</strong> errors, in the order I hit them. This table is worth more than any generic advice.'),
        table(['Symptom', 'Cause', 'Fix'], [
          ['The application does not start: <code>No default constructor found</code> for <code>LoginAttemptLimiter</code>', 'The class has <strong>two constructors</strong> and neither is marked: Spring does not know which to choose and reports a very confusing error', 'Mark the constructor Spring must use with <code>@Autowired</code>'],
          ['<code>@WebMvcTest</code> fails: <code>No qualifying bean of type UserRepository</code>', '<code>@WebMvcTest</code> loads every bean of type <code>Converter</code>; our JWT converter was a <code>@Component</code> of that type, pulling in <code>UserRepository</code>, which the web slice does not have', 'Do not register it as a bean: <code>SecurityConfig</code> calls <code>new</code> on it itself'],
          ['The registration test returns 400 instead of 201', 'I sent an email with leading/trailing spaces; <code>@Email</code> (correctly) rejects it before normalization', 'The test was wrong, not the code: clients must not send whitespace'],
          ['Claim test error: <code>Unable to convert claim iss to URL</code>', '<code>Jwt.getIssuer()</code> returns a <code>URL</code>, but our issuer is <code>"blog-api"</code> (not a URL)', 'Read <code>getClaimAsString("iss")</code>'],
          ['Real run: a nonexistent path returns <code>"No static resource api/khong-co."</code>; 415 comes back in English and lacks <code>code</code>', 'Standard Spring MVC errors follow the default template, deviating from the contract and exposing internal concepts. <strong>MockMvc did not catch it because tests only check what we think of</strong>', 'Override <code>handleNoResourceFoundException</code>, <code>handleHttpRequestMethodNotSupported</code>, <code>handleHttpMediaTypeNotSupported</code>, <code>handleHttpMediaTypeNotAcceptable</code>; add tests'],
          ['Real run: the name "Nguyễn" becomes <code>Nguy?n</code>', 'The Windows command line corrupts Vietnamese when passing it as a <code>curl -d</code> argument (the application received exactly what was already corrupted; the MockMvc test uses proper UTF-8 so it passed)', 'Put the JSON in a UTF-8 file and use <code>--data-binary @tep.json</code>'],
          ['After stopping the real application, 6 orphaned <code>postgres.exe</code> processes remained', 'I killed the JVM hard so the shutdown hook did not run', 'Stop with Ctrl+C. If you already did, clean up exactly the processes launched from the <code>Temp\\embedded-pg</code> directory'],
        ]),

        h('11. Checkpoint'),
        ul([
          '65 green tests; tag <code>step-04</code>.',
          'Run <code>DevApplication</code>, register, log in, call <code>/api/me</code> with <code>curl</code>, and decode the token payload.',
          'Be able to explain: why <code>matches()</code> is always called even with no account; why the converter reads the user from the database; why a dedicated handler for <code>AccessDeniedException</code> is needed.',
        ]),
      ],
      summary: [
        'Validated configuration at startup (JWT key ≥ 32 bytes, no default); HS256 as the only algorithm; expiry and issuer checks.',
        'Against email probing: a generic message + always hash once. Against brute force: limits per email and IP, LRU with a cap. Against escalation: the DTO has no <code>role</code>.',
        'Permissions come from the database on every request (account locking and role changes take effect immediately), in exchange for one primary-key query.',
        '401/403 errors at the filter layer go through <code>HandlerExceptionResolver</code> into the same Problem Details contract; a dedicated handler for <code>AccessDeniedException</code> is mandatory.',
        'Running the real application reveals deviations MockMvc does not see (standard MVC errors, Vietnamese encoding).',
      ],
      exercises: [
        { title: 'Build step 4 from scratch', desc: 'Write <code>AppProperties</code>, <code>JwtConfig</code>, <code>JwtService</code>, <code>SecurityConfig</code>, <code>AuthService</code> and the controllers yourself. Only open the <code>step-04</code> tag when stuck. Write a test for each attack in the table in section 1 <em>before</em> writing the defense.', hint: 'The "alg:none" test requires assembling the Base64URL string by hand; the hint is in <code>AuthFlowTest</code>.' },
        { title: 'Prove the timing defense', desc: 'Measure the response time of 50 logins with a NONEXISTENT email and 50 with an existing email but a wrong password. Then deliberately remove <code>dummyHash</code> and measure again. Report the difference.', hint: 'bcrypt is deliberately slow (tens to hundreds of milliseconds depending on the machine); the gap between the two branches must disappear when the dummy hash is present.' },
        { title: 'Add rotating refresh tokens', desc: 'Design (no need to implement yet) a refresh token: store a hash on the server, rotate on every use, detect reuse. List the tables, endpoints, and the attacks it defends against or opens up.', hint: 'Reusing an already rotated token is a sign of theft: revoke the whole chain.' },
        { title: 'Write ADR-0002 in your own words', desc: 'Write an ADR for the decision "load the user from the database on every request" including context, decision, alternatives considered, and consequences. State clearly when you would revisit it.', hint: 'Compare with the sample ADR in step 11.' },
      ],
      quiz: [
        { q: 'Why does <code>login</code> always call <code>matches()</code> once, even when the email does not exist?', options: ['To keep the code short', 'So the response time does not reveal whether the email exists (bcrypt is deliberately slow)', 'Because Spring requires it', 'To increase latency'], answer: 1, explain: 'If hashing is skipped for an unknown email, an attacker measures response time to probe emails.' },
        { q: 'Why are permissions (roles) loaded from the database on every request instead of from the <code>roles</code> claim in the token?', options: ['The claim cannot be read', 'So account locking and role changes take effect immediately instead of waiting for the token to expire; in exchange for one extra primary-key query', 'To make the token shorter', 'Because JWT forbids role claims'], answer: 1, explain: 'This is a deliberate trade-off: immediate and safer, paid for with one query.' },
        { q: 'If there is an <code>@ExceptionHandler(Exception.class)</code> but no handler for <code>AccessDeniedException</code>, what happens to an error from <code>@PreAuthorize</code>?', options: ['It correctly returns 403', 'It is swallowed by the generic handler and returns 500', 'It returns 404', 'Nothing'], answer: 1, explain: 'The more specific handler wins; without it the generic handler catches the error and turns an authorization failure into a 500.' },
        { q: 'Why is disabling CSRF reasonable in this API?', options: ['Because CSRF is obsolete', 'CSRF targets authentication by cookies that the browser sends automatically; this API uses the Authorization header and has no session/authentication cookie', 'Because Spring Security 7 removed CSRF', 'To run faster'], answer: 1, explain: 'If you switch to cookie-based authentication you must turn CSRF back on.' },
        { q: 'Why reject passwords longer than 72 BYTES (not characters)?', options: ['To save memory', 'bcrypt only uses the first 72 bytes; accented characters take several bytes, so a character limit is not enough', 'Because JWT limits it', 'No need'], answer: 1, explain: 'Accepting longer passwords misleads users about their real strength.' },
      ],
    },

  });
  } finally {
    window.BLOG_LANG = 'vi';
  }
})();

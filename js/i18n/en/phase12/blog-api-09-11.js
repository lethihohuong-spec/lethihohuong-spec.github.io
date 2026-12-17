(function () {
  window.BLOG_LANG = 'en';
  try {
  const { h, h3, p, ul, code, note, warn, table } = window.B;
  const { file, where } = window.BLOG;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ═════════════════════════ STEP 9 ═════════════════════════ */
    '78-9': {
      time: '210 min', level: 'Capstone', project: true,
      goals: [
        'Build ONE single permission matrix: every endpoint × 5 kinds of user, each cell being one status code',
        'Block privilege escalation at registration and prove that no API can raise a role',
        'Prove that concurrent duplicate registrations create exactly one account (nobody gets a 500)',
        'Limit the request body size (413) and understand the real limits of this approach',
        'CORS closed by default, opening only the configured origin, with no credentials',
      ],
      blocks: [
        where('step-09', 'After this step: 293 green tests (the permission matrix alone is 135 cases).'),
        ...window.BLOG.handsOn('step-09'),

        h('1. Why ONE matrix instead of scattered tests?'),
        p('By step 8 every feature already has its own permission tests. The problem: <strong>nobody can see the whole picture</strong>. Authorization holes are rarely in a single endpoint; they are usually <em>a cell we forgot in the matrix</em> (a newly added endpoint, a newly added role). A single matrix turns that into something visible in code review.'),
        table(['Column (caller)', 'Who it is'], [
          ['<code>ANON</code>', 'Guest, no token'],
          ['<code>AUTHOR</code>', 'The author of the post and the owner of everything in the scenario'],
          ['<code>STRANGER</code>', 'A logged-in user who is unrelated'],
          ['<code>COMMENTER</code>', 'The person who wrote the comment (differs in exactly one cell: deleting their own comment)'],
          ['<code>ADMIN</code>', 'Administrator'],
        ]),
        file('step-09', 'src/test/java/com/acme/blog/security/SecurityMatrixTest.java', { from: 'enum Actor', to: 'private static Row row(' }),
        file('step-09', 'src/test/java/com/acme/blog/security/SecurityMatrixTest.java', { from: '//  Quy ước mã', to: 'return rows.stream()' }),
        p('Reading the table by eye, you read the <strong>security policy</strong> of the whole system. A few rows worth pausing on:'),
        ul([
          '<code>GET /api/posts/{draft}</code>: guests and strangers get <strong>404</strong>, the author and admin get 200 (policy: "a draft does not exist for outsiders").',
          '<code>PUT /api/posts/{published}</code>: author 200, stranger <strong>403</strong>, <strong>admin also 403</strong>. An admin can view but cannot edit other people\'s content.',
          '<code>GET /api/posts/{draft}/comments</code>: <strong>404 for everyone, including the author and admin</strong>. We chose this in step 7.',
          '<code>GET /api/duong-dan-khong-ton-tai</code>: a guest gets <strong>401</strong>; only a logged-in user gets 404. A guest cannot learn whether a path exists.',
          '<code>GET /actuator/env</code>: <strong>404</strong> for everyone. Sensitive Actuator endpoints must not be exposed.',
        ]),
        h3('Users are created without bcrypt'),
        file('step-09', 'src/test/java/com/acme/blog/security/SecurityMatrixTest.java', { from: 'private String tokenOf', to: '@ParameterizedTest' }),
        p('Users and tokens are created directly through the repository + <code>JwtService</code> (the fake <code>{noop}…</code> password is never used to log in). If every case had to register + log in through bcrypt, 135 cases would take minutes; this way it runs in a few seconds. Each case starts from <code>Db.reset</code>, so the <code>DELETE</code> rows do not affect each other.'),
        file('step-09', 'src/test/java/com/acme/blog/security/SecurityMatrixTest.java', { from: 'void everyEndpointEnforcesTheExpectedPermissionForEveryKindOfUser' }),
        note('<strong>27 rows × 5 columns = 135 cases</strong> in this step. Step 10 adds one row (<code>/v3/api-docs</code>), so the total becomes 28 × 5 = <strong>140</strong>. Every new endpoint <em>must</em> add a row: this is team discipline, not something the tool enforces. The test does not detect a forgotten endpoint by itself (exercise 2 suggests how to force that).'),

        h('2. Preventing privilege escalation'),
        file('step-09', 'src/test/java/com/acme/blog/security/HardeningTest.java', { from: 'void registrationCannotSelfAssignAnAdminRole', to: 'void manySimultaneousRegistrations' }),
        p('The attacker adds <code>"role":"ADMIN"</code>, <code>"enabled":false</code>, <code>"id":…</code> to the registration. The result: 201, the role is still <code>USER</code>, <code>enabled</code> is still <code>true</code>. The reason is not "we filter those fields" but that <strong><code>RegisterRequest</code> does not have those fields</strong> (step 4): Jackson ignores the extras. This test guards against anyone accidentally adding a field to the DTO.'),
        p('The next test tries three possible "self-promotion" paths and expects 403/404/405. <em>The real limit</em>: it only proves those three paths do not exist; it does not prove "there is no path at all" (that claim comes from reading the whole endpoint table). The first administrator is created outside the API (SQL or an operations tool).'),

        h('3. Concurrent duplicate registrations'),
        file('step-09', 'src/test/java/com/acme/blog/security/HardeningTest.java', { from: 'void manySimultaneousRegistrationsOfTheSameEmail', to: '// ─────' }),
        p('Eight virtual threads register the same email, released at the same moment with a <code>CountDownLatch</code>. The required result: <strong>exactly one 201, seven 409s, no 500</strong>, and exactly one row in the database. The defense has two halves: the "email already exists" check gives a friendly message, while the unique index in the database (step 2) is the backstop for the race the check cannot see; <code>GlobalExceptionHandler</code> (step 3) translates the unique violation into 409.'),

        h('4. Limiting the request body size'),
        file('step-09', 'src/main/java/com/acme/blog/web/RequestSizeLimitFilter.java', { from: 'protected void doFilterInternal' }),
        ul([
          'Default 1 MB, configured through <code>app.limits.max-body-bytes</code>, minimum 1024 (<code>@Min</code>; an invalid value stops the application from starting).',
          'Runs <strong>before</strong> Spring Security: a huge request from an unauthenticated caller is still rejected cheaply. It returns <strong>413</strong> in the proper Problem Details shape by delegating to a <code>HandlerExceptionResolver</code>, i.e. it goes through the same <code>GlobalExceptionHandler</code> as every other error.',
          'The code uses <code>HttpStatus.CONTENT_TOO_LARGE</code>: the RFC 9110 name for 413.',
        ]),
        warn('<strong>The real limit of this layer</strong> (also stated in the class Javadoc): it only looks at the <em>declared</em> <code>Content-Length</code> header. A <code>Transfer-Encoding: chunked</code> request that declares no length slips through. The main limit must be set at the reverse proxy/ingress (for example nginx\'s <code>client_max_body_size</code>); this filter is the second layer and gives the correctly shaped 413 response. <em>I have not written a test for the chunked case.</em>'),
        file('step-09', 'src/test/java/com/acme/blog/security/HardeningTest.java', { from: 'void anOversizedBodyIsRejectedWith413', to: 'void aBodyJustUnderTheLimit' }),

        h('5. CORS: closed by default'),
        p('<code>CORS_ALLOWED_ORIGINS</code> empty by default means <strong>no origin</strong> may call the API from a browser. Only when an origin is explicitly configured is that origin allowed; credentials are never allowed (the API uses the <code>Authorization</code> header, not cookies, so there is no reason to allow them).'),
        file('step-09', 'src/test/java/com/acme/blog/security/CorsAllowedOriginTest.java', { from: 'void theConfiguredOriginIsAllowedAndOthersAreNot', to: 'void methodsOutsideTheAllowList' }),
        p('The other two tests in the same class assert: by default no origin is allowed (preflight 403, no <code>Access-Control-Allow-Origin</code>), and <code>PATCH</code> is rejected even for a valid origin because it is outside the allowed method list. Remember that CORS is a <em>browser</em> mechanism: <code>curl</code> can still call the API. It protects users, not the server.'),

        h('6. A behavior worth remembering'),
        file('step-09', 'src/test/java/com/acme/blog/security/HardeningTest.java', { from: 'void anInvalidTokenIsRejectedEvenOnAPublicEndpoint' }),
        p('A public endpoint accepts <em>no token</em>, but a <em>bad</em> token gets 401 instead of being treated as a guest. This tells the client its token is broken so it can log in again, rather than silently being treated like a stranger. It separates "no information" from "wrong information".'),

        h('7. What happened while I built this step'),
        table(['Symptom', 'Cause', 'Fix'], [
          ['Permission matrix: <strong>1/135 cases red</strong>, expected 200 but got <strong>412</strong>', 'The published-post <code>PUT</code> row sent <code>If-Match: "0"</code>, but the post had been published so its version was <strong>1</strong> (publishing also bumps the version, see step 5)', 'Change the row to <code>"1"</code> with the comment "create = 0, publish = 1". The matrix did its job: it caught a wrong assumption of my own'],
          ['After adding <code>RequestSizeLimitFilter</code>, the <code>ProblemDetailsTest</code> (<code>@WebMvcTest</code>) would not start: <code>No qualifying bean of type AppProperties</code>', '<code>@WebMvcTest</code> automatically loads every <code>Filter</code> bean; the new filter needs <code>AppProperties</code>, which the web slice does <strong>not</strong> load', 'Add <code>@EnableConfigurationProperties(AppProperties.class)</code> to that test class (the line below)'],
        ]),
        file('step-09', 'src/test/java/com/acme/blog/web/ProblemDetailsTest.java', { from: '@EnableConfigurationProperties(AppProperties.class)', to: 'class ProblemDetailsTest' }),
        p('The general lesson: <strong>adding a <code>Filter</code>/<code>Converter</code> to the application changes the <code>@WebMvcTest</code> slices too</strong>, not just the integration tests.'),

        h('8. Checkpoint'),
        ul([
          '293 green tests; tag <code>step-09</code>.',
          'You add a fake endpoint to the code, <em>do not</em> add a row to the matrix, and notice that the tests are still green (that is the reason for exercise 2).',
          'You can explain why the application-level 413 limit is not enough and a proxy is needed as well.',
        ]),
      ],
      summary: [
        'One matrix of endpoint × 5 users × status code is a readable security policy and the most important regression test.',
        'Prevent privilege escalation with a DTO that has no sensitive fields; the first admin is created outside the API.',
        'Concurrent registration: unique index + translating the error to 409; the test proves exactly one account and no 500.',
        '413 based on the declared Content-Length is a second layer; chunked slips through, so the limit must also be set at the proxy. CORS is closed by default, with no credentials.',
      ],
      exercises: [
        { title: 'Build the permission matrix for your project', desc: 'Write the endpoint × role matrix BEFORE writing the controller. Fill in the expectations by hand, then let the tests drive the security configuration.', hint: 'Start with the ANON column: everything is 401 except the public endpoints.' },
        { title: 'Force yourself not to forget a row', desc: 'Write a test that walks <code>RequestMappingHandlerMapping</code>, collects every (method, path) pair of the API, and asserts each one is present in the matrix. Add a fake endpoint to see it go red.', hint: 'You need to normalize <code>{id}</code> to the patterns in the matrix.' },
        { title: 'Chunked test', desc: 'Write a test that sends a large body with <code>Transfer-Encoding: chunked</code> and observe the behavior. Does the filter handle it? If not, where do you put the real limit (Tomcat, proxy)?', hint: 'Try <code>server.tomcat.max-swallow-size</code> and <code>spring.servlet.multipart.max-request-size</code> (multipart only).' },
        { title: 'Add a MODERATOR role', desc: 'Add a role that can only delete comments (not posts). Update the permission matrix FIRST, look at the red rows, then fix the code until it is green.', hint: 'You need a new column and a migration for the role <code>CHECK</code> constraint (V3).' },
      ],
      quiz: [
        { q: 'Why use a single permission matrix instead of scattered tests?', options: ['To be shorter', 'To see the whole policy at once and immediately spot a cell that was missed or accidentally changed', 'Because JUnit requires it', 'To run faster'], answer: 1, explain: 'Authorization holes are usually a forgotten cell; the matrix makes empty cells show up.' },
        { q: 'Why does a registration with <code>"role":"ADMIN"</code> still produce <code>USER</code>?', options: ['The server filters the string ADMIN', 'The registration DTO has no role field, so Jackson ignores the extra', 'The database rejects it', 'Because of CORS'], answer: 1, explain: 'With no field there is nothing to assign: defense by the design of the data type.' },
        { q: 'Which limitation of <code>RequestSizeLimitFilter</code> must you know?', options: ['It is slow', 'It only looks at the declared Content-Length; chunked requests slip through, so a proxy limit is needed', 'It only runs in tests', 'It cannot return Problem Details'], answer: 1, explain: 'A second line of defense, not the only one.' },
        { q: 'Why does adding a <code>Filter</code> break the <code>@WebMvcTest</code> tests?', options: ['A JUnit bug', '@WebMvcTest loads Filter beans automatically; if the Filter needs a bean that the slice does not load, it fails to start', 'Filters cannot be used in tests', 'Because of Maven'], answer: 1, explain: 'Provide the missing dependency (here with @EnableConfigurationProperties) or use @MockitoBean.' },
        { q: 'What does CORS protect?', options: ['The server from all unauthorized access', 'Browser users from a foreign page using their session to call the API; curl can still call it', 'The database', 'Passwords'], answer: 1, explain: 'CORS is a browser policy, not access control on the server.' },
      ],
    },

    /* ═════════════════════════ STEP 10 ═════════════════════════ */
    '78-10': {
      time: '210 min', level: 'Capstone', project: true,
      goals: [
        'Generate OpenAPI documentation from code and COMMIT it as a contract guarded by a test',
        'Assign a correlation id (X-Request-Id) safely to every request: present in the log, the header and the error body',
        'Per-environment configuration: the <code>prod</code> profile disables docs, uses JSON logs, and error pages do not leak messages',
        'Log security events without leaking personal data (mask the email)',
        'RUN the real application with the prod profile and verify it with curl',
      ],
      blocks: [
        where('step-10', 'After this step: 313 green tests.'),
        ...window.BLOG.handsOn('step-10'),

        h('1. Three operational questions'),
        table(['Question from a user/ops team', 'Answer in this step'], [
          ['"What does this API accept and return?"', 'OpenAPI generated from code, committed, guarded by a test'],
          ['"My request at 14:03 failed, where do I look?"', 'Correlation id: the user reads the id in the error body, and you find exactly that id in the log'],
          ['"How is the real deployment different from dev?"', '<code>application-prod.yaml</code>: overrides only what differs; secrets still come from environment variables'],
        ]),

        h('2. OpenAPI generated from code'),
        p('Dependency: <code>springdoc-openapi-starter-webmvc-ui</code> <strong>3.2.1</strong>. The <strong>3.x</strong> line is for Spring Boot 4 (Boot 3.x uses 2.x). Using the wrong line gives confusing startup errors.'),
        file('step-10', 'src/main/java/com/acme/blog/config/OpenApiConfig.java', { from: '@OpenAPIDefinition', to: 'class OpenApiConfig' }),
        p('Two things make the documentation <em>actually useful</em> instead of merely present: declaring how authentication works (so the <strong>Authorize</strong> button in the UI works) and describing the shape of <strong>errors</strong>. Without them, the docs only tell the success story:'),
        file('step-10', 'src/main/java/com/acme/blog/config/OpenApiConfig.java', { from: 'ApiResponse error = new ApiResponse()', to: '// URL tương đối' }),
        p('The <code>default</code> response pointing at the <code>Problem</code> schema is attached automatically to <em>every</em> operation, so controller authors do not need to remember it. The server is declared as the relative URL <code>/</code>: the contract file does not depend on which machine generated it.'),

        h3('The contract is a COMMITTED FILE'),
        file('step-10', 'src/test/java/com/acme/blog/web/OpenApiContractTest.java', { from: 'void theCommittedOpenApiFileMatchesTheCode', to: 'void theSpecDeclaresBearer' }),
        p('The test generates the documentation from the running application and compares it <strong>character by character</strong> with <code>docs/openapi.yaml</code>. The benefit: every API change (even an accidental one, like renaming a DTO field) becomes <strong>a visible line of diff in the pull request</strong>. For an intentional change, rerun with <code>-Dopenapi.update=true</code> and commit the new file together with the code change. A condition for a stable comparison: <code>springdoc.writer-with-order-by-keys: true</code>.'),
        file('step-10', 'src/main/resources/application.yaml', { from: 'logging:' }),
        file('step-10', 'src/test/java/com/acme/blog/web/OpenApiContractTest.java', { from: 'void protectedOperationsAreMarkedAsSecured', to: 'void theContractContainsOnlyTheRealApi' }),
        note('<strong>The real limit</strong>: a contract generated from code only reflects the code. It does not reflect <em>intent</em>. "Contract-first" design is the opposite direction; this project chose code-first for simplicity. Step 11 has ADR-0008 recording this decision. Spectral (a contract quality linter) was mentioned in the overview lesson; <strong>I have not run it because I am not permitted to run downloaded tools</strong>.'),

        h('3. Correlation id: X-Request-Id'),
        file('step-10', 'src/main/java/com/acme/blog/web/RequestIdFilter.java', { from: 'static final String HEADER' }),
        ul([
          '<strong>Log forging prevention</strong>: an id sent by the client is only accepted if it matches <code>[A-Za-z0-9_-]{1,64}</code>. Otherwise it is discarded and a UUID is generated. Without this, a client could send <code>abc\\nINFO admin da dang nhap</code> and forge a log line.',
          '<strong><code>MDC.remove</code> in <code>finally</code></strong>: Tomcat threads are reused; if you forget to clean up, this request\'s id leaks into the next request.',
          'The id goes to three places: the response header, the Problem Details error body (<code>requestId</code>), and every log line (<code>%X{requestId}</code>).',
          '<code>RequestSizeLimitFilter</code> is moved down to <code>HIGHEST_PRECEDENCE + 1</code> so the 413 error also carries the correlation id.',
        ]),
        file('step-10', 'src/test/java/com/acme/blog/web/RequestIdTest.java', { from: 'void aRequestIdThatCouldForgeLogLinesIsReplaced', to: 'void anOverlongRequestId' }),
        file('step-10', 'src/test/java/com/acme/blog/web/RequestIdTest.java', { from: 'void theRequestIdAlsoAppearsOnRejectionsMadeBeforeAnyControllerRuns' }),

        h('4. Security event logging, masking personal data'),
        file('step-10', 'src/main/java/com/acme/blog/security/Redact.java', { from: 'public static String email' }),
        p('Logs live a long time, get copied to many systems and are readable by many people: they should not contain a full email. <code>n***@example.com</code> is still enough for an operator to recognize "the same account" when tracing an incident. Two events are logged: a failed login (<code>AuthService</code>) and a temporarily locked login (<code>LoginAttemptLimiter</code>), both with the correlation id through the MDC.'),
        note('Caution: this masking <strong>still reveals the first letter and the domain</strong>. For strict compliance requirements (GDPR…) you may need a salted hash or to log nothing at all. This is a trade-off between traceability and privacy, and a team decision, not the one right answer.'),

        h('5. Per-environment configuration'),
        file('step-10', 'src/main/resources/application-prod.yaml'),
        ul([
          'API documentation is <strong>off</strong> in production unless you deliberately turn it on.',
          '<strong>ECS</strong> logs: each record is one JSON line that machines (Loki/ELK) can read; built-in Spring Boot support, no extra library needed.',
          '<code>server.error.include-message: never</code> etc.: a <em>second</em> layer of protection for Boot\'s default error page. The first layer is <code>GlobalExceptionHandler</code> (step 3).',
        ]),

        h('6. Run the REAL application with the prod profile'),
        p('Green integration tests are not proof that the application starts in production. I ran the real packaged build with <code>SPRING_PROFILES_ACTIVE=prod</code> on port 8095 (avoiding ports 8080/8090 which were in use) and checked it with curl. Observed results:'),
        table(['Check', 'Actual result'], [
          ['<code>/v3/api-docs</code> and <code>/swagger-ui</code> in prod', '<strong>404</strong> for both (disabled)'],
          ['<code>/actuator/health</code>', '<code>{"groups":["liveness","readiness"],"status":"UP"}</code>'],
          ['Call <code>/api/me</code> without a token with <code>X-Request-Id: tra-cuu-prod-001</code>', '401; the response header returns the same id; the error body has <code>"requestId":"tra-cuu-prod-001"</code>'],
          ['Register and create a post containing Vietnamese text (sent via a UTF-8 file)', '201; <code>ETag: "0"</code>; <code>"title":"Bài viết đầu tiên"</code> intact'],
          ['Wrong login with id <code>dang-nhap-sai-777</code>', '401, and exactly one JSON log line carrying that id (below)'],
        ]),
        code('{"@timestamp":"2026-12-08T06:44:54.482156800Z","log":{"level":"WARN","logger":"com.acme.blog.auth.AuthService"},"process":{"pid":38796,"thread":{"name":"http-nio-8095-exec-1"}},"service":{"name":"blog-api"},"message":"Đăng nhập thất bại: email=n***@example.com ip=0:0:0:0:0:0:0:1","requestId":"dang-nhap-sai-777","ecs":{"version":"8.11"}}', { lang: 'json', title: 'A real log line from the prod run (email masked)' }),
        warn('<strong>Do not overstate this part.</strong> This prod run <em>did not</em> verify two things that are still proven only by unit tests: (1) a correlation id containing a newline is replaced (the <code>RequestIdTest</code> test) and (2) a 500 error does not leak details (<code>ProblemDetailsTest</code>). My "call Boot\'s <code>/error</code>" probe returned 401 because that path requires authentication, so it is <strong>not evidence</strong> about 500s.'),

        h('7. What happened while I built this step'),
        table(['Symptom', 'Cause', 'Fix'], [
          ['Vietnamese text in YAML/JSON turns into "Ã¡»…" (mojibake) in tests', 'MockMvc reads the response as ISO-8859-1 if the content type declares no charset (springdoc\'s YAML endpoint)', '<code>Api.body()</code> decodes the raw bytes with explicit UTF-8; there is a test <code>vietnameseTextSurvivesTheRoundTripIntactNoMojibake</code>'],
          ['Compile error <code>unreported exception UnsupportedEncodingException</code> in <code>Api.java</code>', '<code>getContentAsString(Charset)</code> throws a checked exception', 'Switch to <code>new String(getContentAsByteArray(), UTF_8)</code>'],
          ['The contract could leak the endpoints of a fake controller used for tests', 'The fake controller is a regular bean so springdoc scans it', 'Switch to <code>@TestComponent</code>; the test <code>theContractContainsOnlyTheRealApi…</code> asserts that every path starts with <code>/api/</code>'],
          ['Searching the JSON log for correlation id <code>tao-bai-001</code>: <strong>no line found</strong>', 'My inference: a successful request produces no application log line to carry the id (not measured further)', 'Add the security event logs (section 4) and recheck with a wrong login: the line in section 6 appears'],
          ['<code>servers</code> in the contract is an absolute URL based on the request that generated the docs', 'springdoc derives the URL from the request itself, so the committed file depends on where it was generated', 'Override it to the relative URL <code>/</code> in <code>OpenApiConfig</code> (with a test)'],
        ]),

        h('8. Checkpoint'),
        ul([
          '313 green tests; tag <code>step-10</code>.',
          'You rename a DTO field and see <code>OpenApiContractTest</code> go red with instructions on how to update.',
          'You run the application with the prod profile and see <code>/v3/api-docs</code> return 404.',
        ]),
      ],
      summary: [
        'OpenAPI generated from code, committed and guarded by a test: every API change becomes a line of diff in the PR. The <code>Problem</code> schema is attached to every operation.',
        '<code>X-Request-Id</code>: accept only safe ids (against log forging), put it in the MDC and clean up in finally, return it via the header, the error body and the log.',
        'Prod profile: docs off, ECS single-line JSON logs, error pages do not leak messages; secrets still come from environment variables.',
        'A real curl run is a different kind of evidence from green tests, but you must also state clearly what it does NOT prove.',
      ],
      exercises: [
        { title: 'Build step 10 from scratch', desc: 'Add springdoc 3.x, write <code>OpenApiContractTest</code>, generate <code>docs/openapi.yaml</code> for the first time, then deliberately rename a field to see the test go red.', hint: 'Use <code>-Dopenapi.update=true</code> (PowerShell: put the parameter in quotes).' },
        { title: 'Run Spectral', desc: 'Run a contract linter (Spectral or Redocly) on <code>docs/openapi.yaml</code> and handle the warnings. Which rules make sense, which do you disable and why?', hint: 'I could not run it in this lesson; this part is yours to verify.' },
        { title: 'Correlation logging for normal requests', desc: 'Add an access log line carrying <code>requestId</code>, method, path, status code and processing time, without a query string that contains sensitive data.', hint: 'Consider logging in <code>RequestIdFilter</code> after <code>chain.doFilter</code>; be careful not to log tokens.' },
        { title: 'Stronger masking', desc: 'Change <code>Redact.email</code> to a salted SHA-256 hash. What are the consequences for incident investigation?', hint: 'The same email always gives the same hash (events can be linked) but it is unreadable.' },
      ],
      quiz: [
        { q: 'Why is <code>docs/openapi.yaml</code> committed and compared with the generated version in a test?', options: ['To look nice', 'Every API change becomes a visible line of diff in the pull request instead of silently changing the client\'s contract', 'Springdoc requires it', 'To speed up startup'], answer: 1, explain: 'The contract is what clients depend on; changes must be intentional and reviewed.' },
        { q: 'Why must a client-sent <code>X-Request-Id</code> be validated?', options: ['To be shorter', 'If it contains a newline, an attacker can forge log lines (log forging)', 'Because HTTP requires it', 'To save memory'], answer: 1, explain: 'Accept only safe characters and a limited length; otherwise generate a new id.' },
        { q: 'Why is <code>MDC.remove</code> inside <code>finally</code>?', options: ['To look nice', 'Threads are reused; without cleanup this request\'s id leaks into another request', 'Because Java requires it', 'To speed things up'], answer: 1, explain: 'The MDC is tied to the thread, not to the request.' },
        { q: 'Which thing does the prod curl run NOT prove?', options: ['API docs are disabled', 'Health is UP', 'A 500 error does not leak details (my probe returned 401, not 500)', 'The correlation id is returned'], answer: 2, explain: 'State clearly which probe proves what, and which things only unit tests cover.' },
        { q: 'Which Spring Boot version is springdoc 3.x for?', options: ['Boot 2', 'Boot 3', 'Boot 4', 'Every version'], answer: 2, explain: 'The springdoc 3.x line is for Boot 4; Boot 3.x uses the 2.x line.' },
      ],
    },

    /* ═════════════════════════ STEP 11 ═════════════════════════ */
    '78-11': {
      time: '240 min', level: 'Capstone', project: true,
      goals: [
        'Package with a multi-stage Dockerfile (layered jar), run as non-root, array-form ENTRYPOINT',
        'Write a safe Compose file: secrets required from .env, ports only on 127.0.0.1, read-only, cap_drop ALL',
        'Build minimal-permission CI/CD: pinned SHAs, vulnerability scan BEFORE pushing the image, provenance attestation',
        'Turn the safety rules of the delivery configuration into TESTS, and guard migration immutability',
        'State plainly what has and has not been verified (Docker/Actions could not be run in this environment)',
      ],
      blocks: [
        where('step-11', 'After this step: 328 green tests. This is the final step of Project 1.'),
        ...window.BLOG.handsOn('step-11'),

        warn('<strong>Read first: part of this step was NOT RUN.</strong> The environment I worked in has no Docker and no GitHub. So <code>docker build</code>, <code>docker compose up</code> and the GitHub Actions workflows <strong>have never been run</strong>. What I did: wrote them from official documentation and samples, cross-checked every action SHA against the real tag with <code>git ls-remote</code>, and wrote <em>static analysis</em> tests for the safety rules. Static tests prove "the configuration has the lines it needs", they do <strong>not</strong> prove "the configuration works". Run the commands in section 8 on your own machine.'),

        h('1. Multi-stage Dockerfile'),
        file('step-11', 'Dockerfile'),
        table(['Choice', 'Reason'], [
          ['Layered jar (<code>extract --layers</code>)', 'Libraries (~60 MB) rarely change, your code (a few hundred KB) changes often: editing code only rebuilds and re-pushes the small layer'],
          ['Stage 2 has only a JRE', 'No Maven, JDK or source code in the runtime image: smaller attack surface'],
          ['<code>USER 10001</code> (not root)', 'If the application is exploited, the attacker does not have root in the container'],
          ['Array-form <code>ENTRYPOINT ["java", …]</code>', 'The JVM is PID 1 so it receives SIGTERM and shuts down gracefully; the string form runs through a shell and the signal never reaches the JVM'],
          ['<code>-XX:MaxRAMPercentage=75</code>', 'The heap follows the container\'s memory limit instead of the host\'s'],
        ]),
        note('<strong>I have not run <code>docker build</code>.</strong> The <code>25-cds</code> tag is a major-version tag (not <code>:latest</code>) but it still "drifts" when a patch is released. For absolute reproducibility, pin by digest (<code>@sha256:…</code>) and let Dependabot (enabled for Docker) propose updates. The test forbids <code>:latest</code> but does not require a digest.'),

        h('2. Compose: safe defaults'),
        file('step-11', 'compose.yaml'),
        ul([
          '<strong><code>${DB_PASSWORD:?…}</code></strong>: if the variable is missing, Compose <em>stops immediately</em> with a clear message instead of running with an empty password. There is no default value for a secret.',
          '<strong>Ports bound only to <code>127.0.0.1</code></strong>: the database is not exposed to the LAN just because you forgot.',
          '<strong><code>depends_on … service_healthy</code></strong>: waits for PostgreSQL to be <em>ready</em>, not just "container started". Otherwise the API starts first, Flyway fails, and you waste time looking for the wrong cause.',
          '<strong><code>read_only</code> + <code>tmpfs: /tmp</code> + <code>cap_drop: ALL</code> + <code>no-new-privileges</code></strong>: the application cannot write into the image, has no Linux capabilities, and cannot escalate privileges. The health check uses <code>bash</code> + <code>/dev/tcp</code> because the image has only a JRE (no curl).',
        ]),
        file('step-11', '.env.example'),
        p('<code>.env.example</code> contains only <strong>placeholders</strong> like <code>doi-thanh-…</code>; the real <code>.env</code> is in <code>.gitignore</code> and <code>.dockerignore</code> (guarded by a test). The password in the file is an example for learning: in real life generate one with <code>openssl rand</code>.'),

        h('3. CI: least privilege, pinned SHAs'),
        file('step-11', '.github/workflows/ci.yml'),
        ul([
          '<code>permissions: contents: read</code> at workflow level: no write access by default.',
          '<strong>Pin actions by the 40-character SHA</strong>, with a <code># v7.0.1</code> comment: a movable tag like <code>@v4</code> can be repointed to different code if the action\'s repo is taken over. Dependabot (enabled for <code>github-actions</code>) updates the SHA and the comment.',
          '<code>persist-credentials: false</code> on checkout: the token does not stay in <code>.git/config</code> for later steps.',
          'The job name <code>build-test</code> is <strong>unique across the whole repo</strong>: it is used as the ruleset\'s "required status check" with no ambiguity.',
          '<code>concurrency</code> cancels the older run when a new commit arrives on the same branch.',
        ]),
        note('Lessons 66 and 82 illustrate with movable tags (<code>@v6</code>, <code>@v4</code>) for readability. This project uses <strong>SHAs of newer versions</strong> (checkout v7.0.1, setup-java v6.3.0, upload-artifact v7.0.2…), cross-checked against the real tags with <code>git ls-remote</code> on the day of writing. If you are reading this later, use the latest version Dependabot proposes.'),

        h('4. Release: scan BEFORE pushing'),
        file('step-11', '.github/workflows/release.yml', { from: 'publish-image:', to: 'env:' }),
        file('step-11', '.github/workflows/release.yml', { from: '# 1) Build vào Docker cục bộ' }),
        p('The order is <strong>build → scan → push</strong>: if an image has CRITICAL/HIGH vulnerabilities <em>that already have a fix</em> (<code>ignore-unfixed</code>), Trivy returns an error code and <strong>the image is not pushed</strong>. The <code>packages: write</code>, <code>id-token: write</code>, <code>attestations: write</code> permissions are declared only on <em>this job</em>, not at workflow level. Finally the build provenance is attested so users can verify which workflow the image came from.'),
        warn('<strong>Worth knowing</strong>: <code>GITHUB_TOKEN</code> is issued automatically and expires when the job ends: no secret needs to be stored for GHCR. But <code>docker/build-push-action</code> rebuilds from cache the second time; scanning one image and then pushing a "rebuilt" one could in theory differ slightly. A stricter way is to scan the very digest that was pushed, or to <code>docker push</code> exactly the image that was scanned. <em>I have not verified this on real Actions.</em>'),

        h('5. Tests turn rules into something guarded'),
        p('A rule written in documentation gets forgotten. A rule in a test does not. <code>DeliveryConfigTest</code> reads the YAML/Dockerfile files themselves and asserts:'),
        file('step-11', 'src/test/java/com/acme/blog/hygiene/DeliveryConfigTest.java', { from: 'void everyThirdPartyActionIsPinnedToAFullCommitSha', to: 'void noWorkflowUsesTheDangerousPullRequestTargetTrigger' }),
        file('step-11', 'src/test/java/com/acme/blog/hygiene/DeliveryConfigTest.java', { from: 'void theReleaseWorkflowScansBeforePushing', to: '// ─────' }),
        table(['The test asserts', 'It guards against'], [
          ['Every workflow declares <code>permissions</code> at workflow level, only <code>contents: read</code>', 'Broad default write permissions'],
          ['Every <code>uses:</code> is pinned to a 40-character SHA', 'Supply-chain attacks via movable tags'],
          ['<code>pull_request_target</code> is not used', 'Running secrets on code from a fork'],
          ['No <code>run</code> command contains <code>${{ github.event.* }}</code> / <code>head_ref</code>', 'Command injection via branch name/PR title'],
          ['Every job has <code>timeout-minutes</code>; job names are unique across the repo', 'Hung jobs cost money; ambiguous required check'],
          ['<code>checkout</code> has <code>persist-credentials: false</code>', 'Token left behind in .git'],
          ['build → scan → push in order; only release has <code>packages: write</code>', 'Pushing an unscanned image'],
          ['Compose: no hardcoded secrets, port on 127.0.0.1, read_only, cap_drop ALL', 'Loose default configuration'],
          ['Dockerfile: non-zero numeric USER, ENTRYPOINT exec form, no <code>:latest</code>', 'Running as root, losing SIGTERM'],
        ]),
        p('I did <strong>mutation checks</strong>: deliberately broke the configuration and confirmed the tests turned red (recorded in the <code>step-11</code> commit). You should repeat this yourself with a few rules you care about: a test that has never been seen red may not guard anything.'),
        warn('A reminder of the limit: these tests read the <strong>text</strong> of the configuration. A Dockerfile that passes every test may still fail to build.'),

        h3('Migrations are never edited'),
        file('step-11', 'src/test/java/com/acme/blog/hygiene/MigrationImmutabilityTest.java', { from: 'void appliedMigrationsAreNeverEditedOrDeleted', to: 'void migrationNumbersAreConsecutive' }),
        p('Migration rule number one: <strong>never edit a file that has already run in any environment</strong>. Flyway also checks checksums, but only when it reaches a database that already has them; this test catches it right in the pull request. Editing an old file turns it red and <em>there is no flag to "fix" it</em>; to change the schema, create a new migration. When adding a migration, run once with <code>-Dmigrations.update=true</code> and commit the checksum file. The second test asserts that names follow the convention and version numbers are consecutive from 1.'),

        h('6. Documentation for whoever comes next'),
        ul([
          '<strong>README</strong>: quick start (option A needs no PostgreSQL install; option B Docker Compose), architecture, a condensed API table, environment variables, design decisions and <strong>known limitations stated plainly</strong>.',
          '<strong>8 ADRs</strong> (<code>docs/adr</code>): for each hard-to-change decision, one short page with context, decision and consequences. See ADR-0006 below, and notice that it already records what was not done.',
          '<code>SECURITY.md</code> (how to report a vulnerability), <code>CONTRIBUTING.md</code>, PR/issue templates, <code>dependabot.yml</code>, <code>LICENSE</code>.',
        ]),
        file('step-11', 'docs/adr/0006-append-only-audit-log.md'),
        file('step-11', 'README.md', { from: '## Giới hạn đã biết', to: '## Giấy phép' }),

        h('7. An honest inventory at the end of Project 1'),
        table(['Item', 'Status', 'Evidence'], [
          ['328 tests', 'RAN, green', 'Run on real PostgreSQL 17 via Zonky (the branch that needs no Docker)'],
          ['Install from a fresh clone + <code>git checkout step-05</code>', 'RAN', 'Tried on a fresh clone'],
          ['Application running the prod profile, checked with curl', 'RAN', 'Section 6 of lesson 78-10'],
          ['Testcontainers branch (Docker)', 'NOT RUN', 'No Docker; the code exists but was never executed'],
          ['<code>docker build</code>, <code>docker compose up</code>', 'NOT RUN', 'Only static analysis tests'],
          ['GitHub Actions workflows', 'NOT RUN', 'SHAs cross-checked with <code>git ls-remote</code>; no real run yet'],
          ['Spectral/Redocly on the contract', 'NOT RUN', 'Not permitted to run downloaded tools'],
          ['<code>./mvnw</code> (wrapper)', 'NOT RUN', 'I used the installed Maven; the wrapper is in the repo but untried'],
          ['Database account permissions for the append-only log', 'NOT DONE', 'Only a trigger so far (lesson 78-8, exercise 2)'],
        ]),

        h('8. Your job on a machine with Docker'),
        code('./mvnw -B -ntp verify                      # Testcontainers branch if you have Docker\n./mvnw -B -DskipTests package\ndocker build -t blog-api .\ncp .env.example .env                          # then fill in real values\ndocker compose up -d --build --wait\ncurl http://localhost:8080/actuator/health', { lang: 'bash', title: 'Run the whole delivery chain' }),
        p('If any of these commands fails, that is valuable information: fix it, then write one more test that guards exactly the place that just broke, the same way the tests in section 5 came to be.'),

        h('9. Checkpoint: completing Project 1'),
        ul([
          '328 green tests; tag <code>step-11</code>; a fresh clone of the repo runs following the README.',
          'You can run the command chain in section 8 yourself (or record exactly where it fails).',
          'You can cross-check every "not run" item in section 7 and turn at least one into "ran".',
          'Grade yourself with the scale in the overview lesson (<a href="#/lesson/78">lesson 78</a>).',
        ]),
      ],
      summary: [
        'Multi-stage image, JRE-only, non-root, exec-form ENTRYPOINT; Compose with no default secrets, loopback-only ports, locked-down containers.',
        'Least-privilege CI, pinned SHAs, vulnerability scan before push; release is the only place with package write permission.',
        'The safety rules of the delivery configuration become tests (including mutation checks); old migrations are never edited (checksum).',
        'State plainly what is unverified: Docker, Compose, Actions, Spectral, wrapper, database permissions; static tests do not replace a real run.',
      ],
      exercises: [
        { title: 'Run it for real and patch', desc: 'Run the command chain in section 8. For each error you hit, fix the configuration and add a test that guards exactly that place.', hint: 'Common errors: write permission inside a <code>read_only</code> container; the health check; missing environment variables.' },
        { title: 'Pin a digest for the base image', desc: 'Replace the <code>25-cds</code> tag with a <code>@sha256:…</code> digest and extend <code>DeliveryConfigTest</code> to require it. What is the trade-off?', hint: 'The cost: you must update the digest actively; Dependabot (docker) helps with that.' },
        { title: 'Scan exactly what is pushed', desc: 'Modify <code>release.yml</code> so the scanned image is the very image that is pushed (no second build). Update the ordering test accordingly.', hint: 'Push first with a temporary tag and then scan the digest, or use <code>docker save</code> + the same layers.' },
        { title: 'Your own project', desc: 'Apply all of section 5 to a project of yours: at least one test that blocks a missing workflow-level <code>permissions</code> and one that forbids <code>:latest</code>. Break the configuration to see the tests go red.', hint: 'Reuse the YAML parsing with SnakeYAML that already ships with Spring Boot.' },
        { title: 'Ready for Project 2', desc: 'List three things you will do DIFFERENTLY in the next project thanks to Project 1 (for example: write the permission matrix first, generate the contract from day one, write an ADR when deciding).', hint: 'Reread the "What happened" tables from all 11 steps: every bug is a lesson.' },
      ],
      quiz: [
        { q: 'Why is <code>ENTRYPOINT</code> in array form?', options: ['To look nice', 'The JVM is PID 1 so it receives SIGTERM and shuts down gracefully; the string form runs through a shell so the signal never reaches the JVM', 'Docker requires it', 'To be faster'], answer: 1, explain: 'A graceful shutdown needs the signal to reach the Java process itself.' },
        { q: 'Why pin an action by SHA instead of <code>@v4</code>?', options: ['A SHA is shorter', 'A movable tag can be repointed to different code; a SHA is immutable', 'GitHub requires it', 'To run faster'], answer: 1, explain: 'Protects against supply-chain attacks; Dependabot updates the SHA in a controlled way.' },
        { q: 'What is the correct order in the release workflow?', options: ['Push → scan', 'Build → scan → push; if the scan fails, do not push', 'Scan → build → push', 'Build only'], answer: 1, explain: 'An image with serious vulnerabilities that already have fixes must not reach the registry.' },
        { q: 'What does <code>DeliveryConfigTest</code> prove, and what does it NOT prove?', options: ['It proves the Dockerfile builds', 'It proves the configuration has the required safety rules (text analysis); it does not prove it runs', 'It proves the workflow runs green', 'It proves nothing'], answer: 1, explain: 'Static tests guard rules; they do not replace a real run.' },
        { q: 'Why must a migration file that has already run never be edited?', options: ['To keep it tidy', 'Other environments have already run the old version; editing makes the schema diverge between environments and Flyway reports a wrong checksum', 'Because of Git', 'Because of speed'], answer: 1, explain: 'To change the schema, create a new migration.' },
      ],
    },

  });
  } finally {
    window.BLOG_LANG = 'vi';
  }
})();

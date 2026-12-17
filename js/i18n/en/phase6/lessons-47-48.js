(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 47 ───────────────────────── */
    47: {
      time: '140 min', level: 'Advanced',
      goals: [
        'Distinguish authentication from authorization; understand why 401 differs from 403',
        'Understand the Spring Security architecture: filter chain, SecurityContext, Authentication, UserDetailsService, PasswordEncoder',
        'Write a SecurityFilterChain in the Spring Security 7 style (lambda-only, requestMatchers, deny by default)',
        'Return 401/403 as Problem Details; get the current user; prevent unauthorized access to resources you do not own',
        'Know the major changes in Spring Security 7 compared to 6.x',
      ],
      blocks: [
        h('1. Two different questions'),
        table(['', 'Authentication', 'Authorization'], [
          ['Question', '"Who are you?"', '"What are you allowed to do?"'],
          ['Example', 'Signing in with a password, token, fingerprint, or passkey', 'Only librarians can view reports; members can only view their own loans'],
          ['HTTP on failure', '<strong>401 Unauthorized</strong> (identity could not be proven)', '<strong>403 Forbidden</strong> (identity is known but not permitted)'],
          ['Order', 'Always first', 'After the identity is known'],
        ]),
        p('Security is not a feature bolted on at the end of a project but a set of <strong>design habits</strong>. Three principles are used throughout this phase:'),
        ul([
          '<strong>Deny by default:</strong> anything not explicitly allowed is blocked.',
          '<strong>Least privilege:</strong> each user/service gets only the permissions it needs to do its job.',
          '<strong>Defense in depth:</strong> web filters, method security, DB constraints, HTTPS, rate limiting… never rely on a single layer.',
        ]),
        note('Spring Security helps you <strong>get authentication and authorization right</strong>, but it does not automatically protect you from every vulnerability: SQL injection (lesson 26), data leaks through DTOs (lesson 33), misconfiguration (lesson 32), secrets in Git (lesson 25)… all remain your responsibility. Reference lists: <strong>OWASP Top 10</strong> and <strong>OWASP API Security Top 10</strong>.'),

        h('2. Adding Spring Security and its default behavior'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-security</artifactId>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-security-test</artifactId>      <!-- Boot 4: needed for @WithMockUser, jwt() … -->
  <scope>test</scope>
</dependency>
`, { lang: 'xml' }),
        p('Just by adding the starter, <strong>the whole application is locked down</strong>:'),
        ul([
          'Every endpoint (including <code>/error</code>) requires authentication.',
          'There is a <code>user</code> account with a random password printed in the log (<code>Using generated security password: …</code>).',
          'Form login, logout, HTTP Basic, <strong>CSRF</strong>, session fixation protection, and security headers are enabled (HSTS over HTTPS, <code>X-Content-Type-Options</code>, <code>X-Frame-Options</code>, <code>Cache-Control</code>…).',
        ]),
        code(J`
curl -i http://localhost:8080/api/items            # HTTP/1.1 401
curl -i -u user:<password from the log> http://localhost:8080/api/items     # passes authentication
`, { lang: 'bash' }),
        warn('The randomly generated password and the <code>user</code> account are only a default so you can get started: <strong>never</strong> use them in a real environment. In later sections we replace them with real users or tokens from an identity provider.'),

        h('3. Architecture: every request goes through the filter chain'),
        p('Spring Security is built from <strong>servlet filters</strong> that sit <em>in front of</em> the <code>DispatcherServlet</code> (lesson 33): a request is blocked or given an identity before it reaches your controller.'),
        code(J`
HTTP request
   │
   ▼
FilterChainProxy ─► picks the SecurityFilterChain that matches the request (there can be several chains)
   │   ├─ CorsFilter                         handles the CORS preflight first (lesson 49)
   │   ├─ CsrfFilter                         blocks write requests missing a CSRF token (lesson 49)
   │   ├─ AUTHENTICATION filter              depends on the login method you enable:
   │   │     UsernamePasswordAuthenticationFilter   (form login)
   │   │     BasicAuthenticationFilter              (HTTP Basic)
   │   │     BearerTokenAuthenticationFilter        (JWT/OAuth2, lesson 48)
   │   ├─ ExceptionTranslationFilter         turns authentication/authorization errors into 401/403
   │   └─ AuthorizationFilter                checks the authorizeHttpRequests rules
   ▼
DispatcherServlet ─► Controller (+ method security, lesson 50)
`, { lang: 'text' }),
        table(['Concept', 'Role'], [
          ['<code>SecurityContextHolder</code> / <code>SecurityContext</code>', 'Stores "who is calling" for the current thread (bound to the thread; works fine with virtual threads)'],
          ['<code>Authentication</code>', 'The authentication result: <em>principal</em> (the user), <em>credentials</em>, and <code>GrantedAuthority</code> (permissions/roles)'],
          ['<code>GrantedAuthority</code>', 'A single permission: <code>ROLE_LIBRARIAN</code>, <code>SCOPE_items:read</code>, <code>FACTOR_PASSWORD</code>…'],
          ['<code>UserDetails</code> / <code>UserDetailsService</code>', 'Describes a user and where users are loaded by name (DB, LDAP, memory)'],
          ['<code>AuthenticationManager</code> → <code>AuthenticationProvider</code>', 'The authentication machinery: takes an untrusted <code>Authentication</code>, returns a trusted one or throws <code>AuthenticationException</code>'],
          ['<code>PasswordEncoder</code>', 'Hashes and matches passwords (section 5)'],
          ['<code>AuthorizationManager</code>', 'Decides whether to allow or deny a request or method call'],
        ]),
        note('A role is just a <code>GrantedAuthority</code> with the <code>ROLE_</code> prefix: <code>hasRole("ADMIN")</code> checks the <code>ROLE_ADMIN</code> authority. Every mechanism in later lessons (OAuth2 scopes, MFA factors) boils down to this same authority concept.'),

        h('4. SecurityFilterChain in the Spring Security 7 style'),
        code(J`
@Configuration
class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http,
                            ProblemDetailAuthenticationEntryPoint entryPoint,
                            ProblemDetailAccessDeniedHandler deniedHandler) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health/**", "/actuator/info").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/items", "/api/items/*").permitAll()
                .requestMatchers("/api/reports/**").hasRole("LIBRARIAN")
                .requestMatchers("/api/**").authenticated()
                .anyRequest().denyAll())                                      // deny everything else by default
            .httpBasic(Customizer.withDefaults())                             // temporary, lesson 48 replaces it with JWT
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(csrf -> csrf.disable())                                     // stateless API without cookies: see lesson 49
            .exceptionHandling(e -> e
                .authenticationEntryPoint(entryPoint)                         // 401 as Problem Details
                .accessDeniedHandler(deniedHandler));                         // 403 as Problem Details
        return http.build();
    }
}
`, { title: 'SecurityConfig.java' }),
        ul([
          '<strong>Rules are matched in order, and the first match wins.</strong> Put specific rules first and general ones after, with <code>anyRequest()</code> last. Putting a broad <code>permitAll()</code> before a narrow rule disables that narrow rule.',
          '<strong><code>anyRequest().denyAll()</code></strong> (instead of <code>authenticated()</code>) turns "forgot to declare a new path" into <em>blocked</em> rather than "accidentally open".',
          '<code>.sessionManagement(STATELESS)</code>: Spring Security neither creates nor uses an <code>HttpSession</code>; each request must carry its own credentials (a token, lesson 48).',
          '<code>HttpMethod</code> in <code>requestMatchers</code> distinguishes reads (public) from writes (login required) on the same path.',
        ]),
        h3('Spring Security 7: what changed'),
        table(['Spring Security 6.x', 'Spring Security 7'], [
          ['<code>http.csrf().disable().and().…</code> (chained with <code>and()</code>)', '<code>and()</code> <strong>has been removed</strong>: use lambdas only, <code>http.csrf(c -> c.disable())</code>'],
          ['<code>authorizeRequests(...)</code>', 'Removed: use <code>authorizeHttpRequests(...)</code>'],
          ['<code>MvcRequestMatcher</code>, <code>AntPathRequestMatcher</code>', 'Removed: use <code>PathPatternRequestMatcher</code> (and <code>requestMatchers("…")</code> as above)'],
          ['<code>AuthorizationManager#check</code>', 'Replaced by <code>AuthorizationManager#authorize</code> (returns <code>AuthorizationResult</code>)'],
          ['<code>AccessDecisionManager</code>, <code>AccessDecisionVoter</code>…', 'Moved to the <code>spring-security-access</code> module (add it only if you still use them)'],
          ['OAuth2 password grant', 'Removed'],
          ['Spring Authorization Server, Kerberos extension (separate projects)', '<strong>Merged into</strong> Spring Security'],
          ['—', 'New: <strong>multi-factor authentication</strong> (<code>FactorGrantedAuthority</code>, <code>@EnableMultiFactorAuthentication</code>), <code>AuthorizationManagerFactory</code>, <code>csrf.spa()</code>, <code>PasswordEncoder</code>s based on Password4j, Jackson 3 for Security serialization'],
        ]),
        note('Spring Security 7 requires Java 17 or later and ships with Spring Boot 4. Many older articles/StackOverflow answers that use <code>WebSecurityConfigurerAdapter</code>, <code>antMatchers</code>, <code>.and()</code>, or <code>authorizeRequests</code> will <strong>not compile</strong> on the new version. When looking things up, prefer documentation with a versioned path (<code>/reference/7.0/…</code>).'),
        h3('Multiple SecurityFilterChains'),
        code(J`
@Bean @Order(1)
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")                              // this chain applies only to /api/**
        .authorizeHttpRequests(a -> a.anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .csrf(c -> c.disable());
    return http.build();
}

@Bean @Order(2)
SecurityFilterChain web(HttpSecurity http) throws Exception {   // everything else: web pages with session + form login
    http.authorizeHttpRequests(a -> a.requestMatchers("/login", "/css/**").permitAll().anyRequest().authenticated())
        .formLogin(Customizer.withDefaults());
    return http.build();
}
`),

        h('5. Users and passwords'),
        p('<strong>Never store raw passwords.</strong> Store a <em>hash</em> produced by a deliberately slow algorithm, with a unique salt per password. Spring Security uses <code>PasswordEncoder</code>:'),
        code(J`
@Bean
PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();      // stored as  {id}hash
}

String stored = encoder.encode("my-password");
// {bcrypt}$2a$10$dXJ3SW6G7P50lGmMkkmwe.20cQQubK3.HZWzG3YB1tlRy.fqvM/BG
boolean ok = encoder.matches("my-password", stored);                        // true
`),
        ul([
          '<code>DelegatingPasswordEncoder</code> writes the <strong>algorithm id at the start of the hash</strong> (<code>{bcrypt}</code>…), so you can <em>change algorithms later</em> and still log in with old hashes.',
          'Tune the work factor so that a single password check takes about <strong>1 second</strong> on your real server.',
          '<code>DaoAuthenticationProvider</code> still compares against a dummy hash when the username does not exist, so an attacker cannot discover which accounts exist from response times.',
          '<code>User.withDefaultPasswordEncoder()</code> is for demos only: the documentation explicitly says it is not safe for production.',
        ]),
        p('Real users live in a database. The minimal approach is to implement <code>UserDetailsService</code>:'),
        code(J`
@Service
class DatabaseUserDetailsService implements UserDetailsService {
    private final AppUserRepository users;
    DatabaseUserDetailsService(AppUserRepository users) { this.users = users; }

    @Override
    public UserDetails loadUserByUsername(String username) {
        AppUser u = users.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));   // generic message
        return User.withUsername(u.getUsername())
                .password(u.getPasswordHash())                          // already {bcrypt}…
                .roles(u.getRoles().toArray(String[]::new))             // → ROLE_LIBRARIAN…
                .disabled(!u.isEnabled())
                .build();
    }
}
`),
        warn('In lessons 48–49 you will <strong>no longer manage passwords yourself</strong>: you delegate sign-in to an identity provider (Keycloak, Entra ID, Auth0…) and the API only accepts tokens. Storing passwords yourself means taking on responsibility for password resets, account lockout, detecting leaked passwords, MFA, sign-in logs… Do it only when you really have to.'),

        h('6. 401 and 403 as Problem Details'),
        p('Authentication/authorization errors happen in the <strong>filters</strong>, <em>before</em> reaching the controller, so <code>@RestControllerAdvice</code> (lesson 34) <strong>cannot catch them</strong>. You must configure two separate components:'),
        code(J`
@Component
class ProblemDetailAuthenticationEntryPoint implements AuthenticationEntryPoint {
    private final JsonMapper mapper;
    ProblemDetailAuthenticationEntryPoint(JsonMapper mapper) { this.mapper = mapper; }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
                         AuthenticationException ex) throws IOException {
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, "Sign-in required or the token is invalid");
        pd.setTitle("Unauthenticated");
        pd.setInstance(URI.create(request.getRequestURI()));
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        mapper.writeValue(response.getWriter(), pd);                   // Jackson 3 JsonMapper: no more checked exceptions
    }
}

@Component
class ProblemDetailAccessDeniedHandler implements AccessDeniedHandler {
    private final JsonMapper mapper;
    ProblemDetailAccessDeniedHandler(JsonMapper mapper) { this.mapper = mapper; }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException ex) throws IOException {
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, "You do not have permission to perform this action");
        pd.setTitle("Insufficient permissions");
        pd.setInstance(URI.create(request.getRequestURI()));
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        mapper.writeValue(response.getWriter(), pd);
    }
}
`),
        tip('Security error messages should be <strong>generic</strong>: "wrong username or password", not "wrong password" or "account does not exist". Specific messages help attackers enumerate your user list (user enumeration).'),

        h('7. Knowing who is calling, and checking permissions per resource'),
        code(J`
@GetMapping("/api/me")
MeResponse me(@AuthenticationPrincipal UserDetails user, Authentication authentication) {
    return new MeResponse(user.getUsername(),
            authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority).sorted().toList());
}
`),
        p('Checking by <em>role</em> alone is not enough. The number one vulnerability in the OWASP API Top 10 is <strong>Broken Object Level Authorization (BOLA / IDOR)</strong>: user A changes the id in the URL to view user B\'s data.'),
        code(J`
// WRONG: just being logged in lets you view ANY loan if you guess the id
@GetMapping("/api/loans/{id}")
LoanResponse get(@PathVariable UUID id) { return loanService.get(id); }

// RIGHT: check ownership in the service (or with method security, lesson 50)
@Transactional(readOnly = true)
public LoanResponse get(UUID id, Authentication auth) {
    Loan loan = loans.findWithDetailsById(id).orElseThrow(() -> new LoanNotFoundException(id));
    boolean librarian = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_LIBRARIAN"));
    if (!librarian && !loan.getMember().getUsername().equals(auth.getName())) {
        throw new LoanNotFoundException(id);                 // 404, not 403: do not reveal that the loan exists
    }
    return LoanResponse.from(loan);
}
`),
        warn('Every endpoint that takes a <strong>resource id</strong> must ask itself: "does the caller have permission on <em>this resource</em>?" and not just "is the caller logged in?". Write a test for the case "user B reads user A\'s data" (lesson 59).'),

        h('8. Quick testing'),
        code(J`
@WebMvcTest(ItemController.class)
@Import(SecurityConfig.class)
class ItemSecurityTest {

    @Autowired MockMvc mvc;

    @Test
    void anonymousCanReadItems() throws Exception {
        mvc.perform(get("/api/items")).andExpect(status().isOk());
    }

    @Test
    void anonymousCannotCreate() throws Exception {
        mvc.perform(post("/api/items").contentType("application/json").content("{}"))
           .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(roles = "MEMBER")
    void memberCannotSeeReports() throws Exception {
        mvc.perform(get("/api/reports/overdue")).andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "LIBRARIAN")
    void librarianCanSeeReports() throws Exception {
        mvc.perform(get("/api/reports/overdue")).andExpect(status().isOk());
    }
}
`),
        note('<code>@WithMockUser</code> needs the <code>spring-boot-starter-security-test</code> test starter in Boot 4. Lesson 59 goes deeper into testing and uses <code>RestTestClient</code>; Spring Security 7 also adds <code>SecurityMockMvcResultMatchers.withAuthorities(…)</code> to check the user\'s authorities in the result.'),
      ],
      summary: [
        '401 = unauthenticated; 403 = insufficient permissions. Deny by default, least privilege, defense in depth.',
        'Requests go through the Spring Security filter chain before the controller; <code>SecurityContext</code> holds the identity; a role is just an authority with the <code>ROLE_</code> prefix.',
        'Spring Security 7: lambda-only (no <code>and()</code>), <code>authorizeHttpRequests</code>, <code>requestMatchers</code>; rules match in order and end with <code>anyRequest().denyAll()</code>.',
        'Hash passwords with <code>DelegatingPasswordEncoder</code>; keep error messages generic; errors raised in filters need their own entry point/handler to return Problem Details.',
        'Always check permissions per resource (prevent BOLA/IDOR), not just by role.',
      ],
      exercises: [
        { title: 'Lock and open the API', desc: 'Add Spring Security to the Library API. Observe that the whole API is blocked, then write a <code>SecurityFilterChain</code> that makes <code>GET /api/items/**</code> and <code>/actuator/health</code> public, restricts <code>/api/reports/**</code> to <code>LIBRARIAN</code>, requires <code>authenticated()</code> for everything else under <code>/api</code>, and uses <code>denyAll()</code> for the rest. Use HTTP Basic with two in-memory users.', hint: 'In memory: <code>InMemoryUserDetailsManager</code> with passwords hashed by <code>PasswordEncoder</code>; never use <code>withDefaultPasswordEncoder</code> in real code.' },
        { title: 'Rule order', desc: 'Place <code>.requestMatchers("/api/**").permitAll()</code> <em>before</em> the <code>/api/reports/**</code> rule and prove that the reports are publicly exposed. Fix the order and write a test to prevent a regression.', hint: 'The first matching rule wins. This is a very common configuration mistake.' },
        { title: 'Nice 401 and 403', desc: 'Implement <code>ProblemDetailAuthenticationEntryPoint</code> and <code>ProblemDetailAccessDeniedHandler</code>. Verify with curl that the response has <code>application/problem+json</code>, and explain why <code>@RestControllerAdvice</code> cannot handle these two errors.', hint: 'Because the errors occur in the filter chain, before the DispatcherServlet.' },
        { title: 'Hunt for BOLA', desc: 'Create two members, each with their own loans. Show that member A calling <code>GET /api/loans/{B\'s id}</code> gets the data when there is no ownership check; then fix it (return 404) and write a test.', hint: 'Test with two <code>@WithMockUser(username = "a")</code> / <code>"b"</code>.' },
      ],
      quiz: [
        { q: 'A logged-in user who is not a librarian calls <code>/api/reports</code>. Which status code should be returned?', options: ['401', '403', '404', '500'], answer: 1, explain: 'Authenticated (identity known) but lacking permission → 403. 401 is for unauthenticated.' },
        { q: 'Why should the configuration end with <code>anyRequest().denyAll()</code>?', options: ['It runs faster', 'A new path you forgot to declare is blocked instead of accidentally opened', 'Spring requires it', 'To enable CSRF'], answer: 1, explain: 'Deny by default is a core principle; grant permissions explicitly.' },
        { q: 'Which of the following is NO LONGER valid in Spring Security 7?', options: ['Using the lambda <code>http.csrf(c -> c.disable())</code>', 'Chaining configuration with <code>.and()</code>', 'Using <code>authorizeHttpRequests</code>', 'Using <code>requestMatchers</code>'], answer: 1, explain: '<code>and()</code> and <code>authorizeRequests</code> were removed in version 7.' },
        { q: 'What is BOLA/IDOR?', options: ['A compile error', 'A user can access someone else\'s data just by changing an id, because there is no per-resource permission check', 'A password hashing error', 'A CORS error'], answer: 1, explain: 'Checking roles is not enough: you must check that the caller has permission on the specific resource.' },
      ],
    },

    /* ───────────────────────── LESSON 48 ───────────────────────── */
    48: {
      time: '150 min', level: 'Advanced',
      goals: [
        'Understand the structure and limitations of JWT; distinguish sessions from tokens',
        'Know the roles and flows of OAuth2 and OpenID Connect (Authorization Code + PKCE, Client Credentials)',
        'Configure Spring Boot as a Resource Server that validates JWTs; map scopes/roles to authorities',
        'Validate audience/issuer; handle 401/403; test with the mock jwt()',
        'Know the common mistakes when using JWT',
      ],
      blocks: [
        h('1. Session or token?'),
        table(['', 'Session (cookie)', 'Token (JWT) in a header'], [
          ['State', 'The server remembers the session (memory/Redis)', 'The server <strong>remembers nothing</strong>: the token carries its own data and signature'],
          ['Scaling', 'Sessions must be shared across instances', 'Easy: any instance can validate it'],
          ['Revocation', 'Easy: delete the session', 'Hard: the token stays valid until it expires'],
          ['Best for', 'Server-side rendered web applications', 'APIs, SPAs, mobile, microservices'],
          ['Main risk', 'CSRF (lesson 49)', 'Token leaks (XSS, logs); cannot be revoked instantly'],
        ]),
        h('2. JWT: JSON Web Token'),
        code(J`
eyJhbGciOiJSUzI1NiIsImtpZCI6IjEyMyJ9 . eyJpc3MiOiJodHRwOi8vLi4uIiwic3ViIjoiMjFh... . kB9w0s...
└────────── header ──────────────┘   └──────────────── payload ─────────────────┘   └ signature ┘

header : { "alg": "RS256", "kid": "123" }           signing algorithm, which key to use
payload: { "iss": "http://localhost:8081/realms/library",   who issued the token
           "sub": "21a4…",                                  subject (the user)
           "aud": "library-api",                            who the token is for
           "exp": 1796400000, "iat": 1796399700,            expiry / issued at
           "scope": "openid profile items:read",
           "realm_access": { "roles": ["MEMBER"] } }
signature: signed with the token issuer's private key; anyone with the public key can verify it
`, { lang: 'text' }),
        ul([
          'A JWT is usually a <strong>JWS</strong> (<em>signed</em>, not encrypted). The header and payload are just <strong>Base64URL</strong>: <em>anyone can read them</em>. Never put passwords, card numbers, or secret data in a token.',
          'The signature guarantees <strong>integrity</strong> (not tampered with) and <strong>origin</strong> (who signed it), not secrecy.',
          '<strong>RS256 (asymmetric):</strong> the token issuer keeps the private key, and APIs only need the public key (fetched from JWKS). <strong>HS256 (symmetric):</strong> all parties share one secret key: less safe when there are many services.',
          'Standard claims: <code>iss</code> (issuer), <code>sub</code> (subject), <code>aud</code> (audience), <code>exp</code>/<code>nbf</code>/<code>iat</code> (times), <code>jti</code> (token id).',
        ]),
        warn('Do not paste real tokens into public online decoder sites. To inspect a token on your own machine: <code>echo "&lt;middle part&gt;" | base64 -d</code> (you may need to add <code>=</code> to pad the length), or use a local tool.'),
        tip('<strong>Access tokens</strong> should be <em>short-lived</em> (a few minutes to 1 hour) to limit the damage if leaked. Long sign-in sessions are maintained with a <strong>refresh token</strong> (stored carefully, revocable) used to request new access tokens.'),

        h('3. OAuth2 and OpenID Connect'),
        p('<strong>OAuth2</strong> is an <em>authorization</em> protocol: it lets an application access resources on behalf of a user without knowing their password. <strong>OpenID Connect (OIDC)</strong> is an authentication layer on top of OAuth2: it adds an <em>ID token</em> that tells you who the user is.'),
        table(['Role', 'Who', 'Example'], [
          ['<strong>Resource Owner</strong>', 'The user who owns the data', 'Member An'],
          ['<strong>Client</strong>', 'The application that wants to access the data', 'A web SPA, a mobile app, another service'],
          ['<strong>Authorization Server</strong>', 'Authenticates users and issues tokens', 'Keycloak, Entra ID, Auth0, Okta, Spring Authorization Server'],
          ['<strong>Resource Server</strong>', 'The API that protects the data and validates tokens', '<strong>Your Library API</strong>'],
        ]),
        code(J`
Authorization Code + PKCE  (the user signs in on a SPA / mobile / web app)

 User ──► Client ──(1) redirect + code_challenge──► Authorization Server (sign-in page)
                                                                  │ (2) user signs in and consents
 Client ◄──────(3) redirect back with "code" ─────────────────────┘
 Client ──(4) exchange code + code_verifier ──► Authorization Server ──► access_token (+ id_token, refresh_token)
 Client ──(5) GET /api/loans   Authorization: Bearer <access_token> ──► Resource Server (your API)
`, { lang: 'text' }),
        table(['Grant', 'Use when', 'Notes'], [
          ['<strong>Authorization Code + PKCE</strong>', 'A user is interacting (SPA, mobile, web)', 'The default choice for applications with users. PKCE protects against theft of the <em>code</em>'],
          ['<strong>Client Credentials</strong>', 'Service-to-service calls, no user involved', 'The client has a <code>client_id</code> + <code>client_secret</code> (or a certificate)'],
          ['<strong>Refresh Token</strong>', 'Request a new access token without signing in again', 'Protect carefully, rotate it'],
          ['<s>Password</s>, <s>Implicit</s>', 'Do not use', 'Spring Security 7 has <strong>removed</strong> the password grant; Implicit is deprecated because it is insecure'],
        ]),
        note('<strong>Do not build your own sign-in and token issuing system</strong> unless you must: use an identity provider (Keycloak in lesson 49, or a cloud service). If you truly must run your own authorization server, <em>Spring Authorization Server</em> is now part of Spring Security 7 (PKCE enabled by default). Your API\'s job in this lesson is much simpler: <strong>just validate tokens</strong>.'),

        h('4. Spring Boot as a Resource Server (JWT)'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-security-oauth2-resource-server</artifactId>     <!-- Boot 4: new name -->
</dependency>
`, { lang: 'xml' }),
        code(J`
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: http://localhost:8081/realms/library          # Spring discovers the public keys from here
          audiences: library-api                                    # the token must be meant for this API (the "aud" claim)
`, { lang: 'yaml' }),
        ul([
          '<strong><code>issuer-uri</code></strong>: Spring calls the issuer\'s "well-known" endpoint to find the public keys (JWKS) and checks that the <code>iss</code> claim matches. Discovery is deferred until the first request carrying a JWT, so the API can start even if the authorization server is not ready yet.',
          '<strong><code>jwk-set-uri</code></strong>: points directly at the JWKS address if you do not want discovery (<code>issuer-uri</code> is still used to validate <code>iss</code>).',
          '<strong><code>audiences</code></strong>: requires the <code>aud</code> claim to contain this value: <em>a token issued for another application cannot be used at your API</em>.',
          'By default only the <strong>RS256</strong> algorithm is trusted; change it with <code>jws-algorithms</code> if the token issuer uses a different algorithm.',
        ]),
        code(J`
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/actuator/health/**").permitAll()
            .requestMatchers(HttpMethod.GET, "/api/items", "/api/items/*").permitAll()
            .requestMatchers("/api/reports/**").hasRole("LIBRARIAN")
            .requestMatchers("/api/**").authenticated()
            .anyRequest().denyAll())
        .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()))     // authenticate with a Bearer JWT
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .csrf(csrf -> csrf.disable());                                              // see lesson 49
    return http.build();
}
`, { title: 'Filter chain for a JWT API' }),
        p('The client sends the token in a header; if it is missing/invalid, Spring returns <code>401</code> with a <code>WWW-Authenticate: Bearer …</code> header; if it is valid but lacks permission, <code>403</code>:'),
        code(J`
curl -H "Authorization: Bearer eyJhbGciOi..." http://localhost:8080/api/loans
`, { lang: 'bash' }),
        note('If you replace the default <code>BearerTokenAuthenticationEntryPoint</code> with the Problem Details entry point from lesson 47, keep the <code>WWW-Authenticate: Bearer</code> header in the 401 response: OAuth2 clients rely on it. You can configure this on <code>oauth2ResourceServer</code> itself (<code>.authenticationEntryPoint(…)</code>, <code>.accessDeniedHandler(…)</code>).'),

        h('5. From token claims to Spring permissions'),
        p('By default Spring turns each <strong>scope</strong> in the token into an authority with the <code>SCOPE_</code> prefix (<code>SCOPE_items:read</code>); <code>Authentication#getName()</code> is the <code>sub</code> claim; the principal is a <code>Jwt</code> object.'),
        code(J`
import static org.springframework.security.oauth2.core.authorization.OAuth2AuthorizationManagers.hasScope;

.requestMatchers(HttpMethod.POST, "/api/items").access(hasScope("items:write"))
`),
        p('But servers such as Keycloak put <strong>roles</strong> in a different claim (<code>realm_access.roles</code>), so you need a <em>converter</em> to make <code>hasRole("LIBRARIAN")</code> work:'),
        code(J`
@Bean
JwtAuthenticationConverter jwtAuthenticationConverter() {
    var scopes = new JwtGrantedAuthoritiesConverter();                    // keeps SCOPE_…

    var converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(jwt -> {
        var authorities = new LinkedHashSet<GrantedAuthority>(scopes.convert(jwt));

        Map<String, Object> realmAccess = jwt.getClaimAsMap("realm_access");
        if (realmAccess != null && realmAccess.get("roles") instanceof Collection<?> roles) {
            roles.forEach(r -> authorities.add(new SimpleGrantedAuthority("ROLE_" + r)));   // LIBRARIAN → ROLE_LIBRARIAN
        }
        return authorities;
    });
    converter.setPrincipalClaimName("preferred_username");                // getName() returns the username instead of sub
    return converter;
}

// and use it in the filter chain:
.oauth2ResourceServer(o -> o.jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter())))
`),
        tip('Name claims and roles consistently across the whole system and <strong>document them</strong> (a "token contract" document). Renaming a role on the token issuer without updating the API is a common mistake that makes everyone suddenly get 403.'),
        h3('Customizing token validation (JwtDecoder)'),
        code(J`
@Bean
JwtDecoder jwtDecoder(@Value("§{spring.security.oauth2.resourceserver.jwt.issuer-uri}") String issuer) {
    NimbusJwtDecoder decoder = (NimbusJwtDecoder) JwtDecoders.fromIssuerLocation(issuer);

    OAuth2TokenValidator<Jwt> audience = jwt -> jwt.getAudience().contains("library-api")
            ? OAuth2TokenValidatorResult.success()
            : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Invalid audience", null));

    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
            JwtValidators.createDefaultWithIssuer(issuer), audience));      // default: exp/nbf + iss; add aud
    return decoder;
}
`),
        warn('When you declare your own <code>JwtDecoder</code> bean, it <strong>completely replaces</strong> Boot\'s auto-configured bean (including the <code>audiences</code> property). If you only need to validate the audience, the <code>audiences</code> property is enough and you do not need this code.'),

        h('6. Using token information in code'),
        code(J`
@GetMapping("/api/loans/mine")
List<LoanResponse> myLoans(@AuthenticationPrincipal Jwt jwt) {
    String username = jwt.getClaimAsString("preferred_username");
    String subject = jwt.getSubject();                      // the user's stable id at the token issuer
    return loanService.findByMemberSubject(subject);
}
`),
        ul([
          '<strong>The identifying key should be <code>sub</code></strong> (immutable), not the email/username (which can change). Store <code>sub</code> in the members table (<code>members.subject</code>).',
          'The first time a new user calls the API, you can <strong>create a member profile</strong> from the claims (<em>just-in-time provisioning</em>) or synchronize through events.',
          'A token contains the <em>permissions at the time it was issued</em>: if you revoke a role, old tokens still carry the old permissions until they expire: a reason to keep access tokens short-lived.',
        ]),

        h('7. OAuth2 Login and Client Credentials (client side)'),
        p('When the <em>Spring application itself</em> is the client (a web application with a UI where users sign in with Google/GitHub/Keycloak, or a service that must call another API):'),
        code(J`
spring:
  security:
    oauth2:
      client:
        registration:
          keycloak:
            client-id: library-web
            client-secret: §{LIBRARY_WEB_SECRET}               # secret: from an environment variable, never commit it (lesson 32)
            scope: openid,profile,email
        provider:
          keycloak:
            issuer-uri: http://localhost:8081/realms/library    # Spring discovers the endpoints
`, { lang: 'yaml' }),
        code(J`
http.authorizeHttpRequests(a -> a.anyRequest().authenticated())
    .oauth2Login(Customizer.withDefaults());                     // enables OIDC login; redirect URL: {baseUrl}/login/oauth2/code/{registrationId}
`),
        ul([
          'When the <code>registrationId</code> matches a well-known provider (Google, GitHub, Facebook, Okta), Spring already knows the URLs: you only need <code>client-id</code> and <code>client-secret</code>.',
          'Starter for the client side: <code>spring-boot-starter-security-oauth2-client</code> (Boot 4).',
          'Call other services with <strong>Client Credentials</strong>: Spring Security 7 adds OAuth2 support for HTTP Service Clients; lesson 51 will use it.',
        ]),
        note('For a SPA (React/Angular/Vue), a common and safe model is: the SPA signs in through Authorization Code + PKCE with the identity provider, receives an access token, and sends it to your API. The "BFF" (backend-for-frontend) model keeps tokens on the server side and uses a session cookie for the browser: safer against XSS but requires CSRF handling.'),

        h('8. Testing without an authorization server'),
        code(J`
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

@Test
void librarianCanReadReports() throws Exception {
    mvc.perform(get("/api/reports/overdue")
            .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_LIBRARIAN"))))
       .andExpect(status().isOk());
}

@Test
void tokenWithoutRoleIsForbidden() throws Exception {
    mvc.perform(get("/api/reports/overdue")
            .with(jwt().jwt(j -> j.subject("user-1").claim("scope", "items:read"))))
       .andExpect(status().isForbidden());
}
`),
        p('<code>jwt()</code> creates a fake JWT <code>Authentication</code>: you can test your API\'s authorization rules without Keycloak or a real signature. Don\'t forget a set of real <strong>integration</strong> tests (Testcontainers + Keycloak, lessons 46/59) for the sign-in → token → API chain.'),

        h('9. Common mistakes'),
        table(['Mistake', 'Consequence', 'The right way'], [
          ['Not validating <code>aud</code> / <code>iss</code>', 'A token from another application works at your API', 'Set <code>issuer-uri</code> and <code>audiences</code>'],
          ['Trusting an arbitrary <code>alg</code> in the header (even <code>none</code>)', 'An attacker signs forged tokens themselves', 'Use a standard library (Nimbus) and allow only the expected algorithm (RS256 by default)'],
          ['Putting sensitive data in a JWT', 'Anyone can read it', 'Put only identity and permissions; fetch other data from the API'],
          ['Very long-lived access tokens', 'A leaked token stays usable for a long time; cannot be revoked', 'A few minutes to 1 hour; use refresh tokens'],
          ['Storing the token in <code>localStorage</code> on a page with XSS', 'Malicious code steals the token', 'Prevent XSS (CSP, escaping), consider BFF/<code>HttpOnly</code> cookies'],
          ['Writing your own JWT signature verification/decoding', 'Subtle bugs are easy to introduce', 'Use the Spring Security resource server'],
          ['Writing tokens to logs or URLs', 'Secrets leak via logs, proxies, browser history', 'Send only via headers; mask in logs'],
          ['Using roles as the only authorization key', 'BOLA/IDOR (lesson 47)', 'Combine with per-resource ownership checks'],
        ]),
      ],
      summary: [
        'JWT = header.payload.signature; signed, not encrypted; do not put secrets in it; short-lived access token + refresh token.',
        'OAuth2 authorizes, OIDC adds authentication. Authorization Code + PKCE for users; Client Credentials for services; the password grant is gone.',
        'The API is a Resource Server: <code>issuer-uri</code>, <code>audiences</code>, <code>oauth2ResourceServer(jwt)</code>; convert role claims to authorities with <code>JwtAuthenticationConverter</code>.',
        'Use <code>sub</code> as the identifying key; design per-resource permission checks; test with <code>jwt()</code>.',
        'Do not build your own sign-in/token issuing; avoid mistakes with aud/iss, alg, lifetime, and token storage.',
      ],
      exercises: [
        { title: 'Anatomy of a JWT', desc: 'Take a sample JWT (generated in lesson 49 or your own test token on your machine), split it into three parts, decode the header and payload on the command line, and list each claim and its meaning. Try changing one character in the payload and explain why the signature will no longer match.', hint: 'The encoding is Base64URL (it uses <code>-</code> and <code>_</code> instead of <code>+</code> and <code>/</code>).' },
        { title: 'Resource Server', desc: 'Switch the Library API from HTTP Basic to JWT using <code>spring-boot-starter-security-oauth2-resource-server</code> and <code>issuer-uri</code> (use Keycloak from lesson 49). Call the API with no token, a bad token, and a good token, and observe 401/403.', hint: 'See the <code>WWW-Authenticate</code> header in the 401 response with <code>curl -i</code>.' },
        { title: 'Keycloak role mapping', desc: 'Implement a <code>JwtAuthenticationConverter</code> that converts <code>realm_access.roles</code> into <code>ROLE_*</code> so that <code>hasRole("LIBRARIAN")</code> works; write two <code>jwt()</code> tests (with and without the role).', hint: 'Keep the <code>SCOPE_*</code> authorities too if you need them.' },
        { title: 'Audience', desc: 'Configure things so that a token issued for another client (<code>aud = other-api</code>) is rejected by the API with 401. Try it with <code>audiences</code> in YAML, then with a custom <code>JwtDecoder</code>.', hint: 'Remember that a self-declared <code>JwtDecoder</code> bean completely replaces Boot\'s configuration.' },
      ],
      quiz: [
        { q: 'Why should you not put passwords or secret data in a JWT?', options: ['A JWT is too small', 'A JWT is only signed, not encrypted: anyone can decode (Base64URL) and read the payload', 'A JWT does not support strings', 'Because Spring forbids it'], answer: 1, explain: 'The signature guarantees integrity and origin, not secrecy.' },
        { q: 'Which flow is appropriate when a user signs in on a SPA or a mobile app?', options: ['Client Credentials', 'Password grant', 'Authorization Code + PKCE', 'No flow is needed'], answer: 2, explain: 'Authorization Code + PKCE is the default for applications with users; the password grant has been removed.' },
        { q: 'What does the resource server\'s <code>audiences</code> property protect against?', options: ['Expired tokens', 'A token issued for a different application being used at your API', 'SQL injection attacks', 'CORS'], answer: 1, explain: 'The <code>aud</code> claim must contain your API\'s value; tokens meant for other services are rejected.' },
        { q: 'What is an inherent drawback of JWT compared to server-side sessions?', options: ['Slower', 'Hard to revoke instantly; the token stays valid until it expires', 'Cannot be used with HTTPS', 'Has no signature'], answer: 1, explain: 'Because the server keeps no state: mitigate with short-lived access tokens and revocable refresh tokens.' },
      ],
    },

  });
})();

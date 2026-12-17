(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 49 ───────────────────────── */
    49: {
      time: '150 min', level: 'Advanced',
      goals: [
        'Set up Keycloak with Docker as an identity provider (SSO): realm, client, roles, users',
        'Get a token from Keycloak and use it to call the Library API (issuer, audience, and role configuration)',
        'Understand CORS: why it exists, what preflight is, how to configure it correctly with Spring Security, and common errors',
        'Understand CSRF: when you need protection, when you can turn it off; configuration for APIs and SPAs',
        'Know the security headers and the extra layers of defense you should add',
      ],
      blocks: [
        h('1. SSO and Keycloak'),
        p('<strong>SSO (Single Sign-On)</strong>: users sign in <em>once</em> at a trusted place and can use many applications. <strong>Keycloak</strong> is an open-source identity server: it manages users, sign-in (password, MFA, passkey, social login), issues OAuth2/OIDC tokens, and manages roles. You <em>hand over</em> all the hard parts (storing passwords, password reset, account lockout, MFA) to it; your API only validates tokens (lesson 48).'),
        table(['Keycloak concept', 'Meaning'], [
          ['<strong>Realm</strong>', 'An isolated "zone" holding the users, roles, and clients of one system. The <code>master</code> realm is only for administering Keycloak; create your own realm (for example <code>library</code>)'],
          ['<strong>Client</strong>', 'An application allowed to sign in through the realm: SPA, web app, service. <em>Public</em> (cannot keep a secret: SPA, mobile) or <em>confidential</em> (has a <code>client_secret</code>: backend)'],
          ['<strong>Realm role</strong> / client role', 'Roles: <code>LIBRARIAN</code>, <code>MEMBER</code>'],
          ['<strong>Group</strong>', 'A group of users that share assigned roles'],
          ['<strong>Client scope / mapper</strong>', 'Decide which claims appear in the token (for example audience, roles, email)'],
        ]),

        h('2. Running Keycloak with Docker'),
        code(J`
docker run -p 127.0.0.1:8081:8080 \
  -e KC_BOOTSTRAP_ADMIN_USERNAME=admin -e KC_BOOTSTRAP_ADMIN_PASSWORD=admin \
  quay.io/keycloak/keycloak:26.8.2 start-dev
`, { lang: 'bash', title: 'Keycloak in development mode, port 8081' }),
        ul([
          'This is the command from the official "Getting started" page, with only the host port changed to <strong>8081</strong> so it does not clash with port 8080 of the Library API. The version tag (<code>26.8.2</code>) is current at the time of writing; use the latest stable release.',
          'Open <code>http://localhost:8081/admin</code> and sign in as <code>admin</code>/<code>admin</code>.',
          'The <code>127.0.0.1:</code> prefix on the port only allows access from your own machine.',
        ]),
        warn('<code>start-dev</code> with the admin password <code>admin</code> is for a <strong>development machine</strong> only. Production needs: a PostgreSQL database (not the embedded DB), HTTPS, a correct hostname, a strong admin password, and its own configuration (<code>start</code>, not <code>start-dev</code>).'),
        h3('Building the configuration through the UI (first time)'),
        ol([
          '<strong>Manage realms → Create realm</strong>, named <code>library</code>.',
          '<strong>Realm roles → Create role</strong>: <code>LIBRARIAN</code> and <code>MEMBER</code>.',
          '<strong>Users → Create new user</strong>: <code>an</code> (role <code>MEMBER</code>) and <code>binh</code> (role <code>LIBRARIAN</code>); in the <em>Credentials</em> tab set a password and turn off <em>Temporary</em>. Assign roles in the <em>Role mapping</em> tab.',
          '<strong>Clients → Create client</strong> (OpenID Connect): <code>library-web</code> for the SPA (public, enable <em>Standard flow</em>, the SPA redirect URI, for example <code>http://localhost:5173/*</code>, and PKCE); <code>library-cli</code> only for testing with curl (public, enable <em>Direct access grants</em>).',
          '<strong>Audience:</strong> create a client scope with an <em>Audience</em> mapper that adds <code>library-api</code> to the access token, then assign that scope as a default to the clients above (see the warning below).',
        ]),
        warn('<strong>Audience is the most common trap when integrating Keycloak:</strong> by default the <code>aud</code> claim of a Keycloak access token is <code>account</code>, not your API. If the API sets <code>audiences: library-api</code> and you forgot the mapper, every token is rejected with 401. Decode the token (lesson 48) and check the actual <code>aud</code>. The Keycloak UI changes between versions; if a menu name differs, look it up by concept (client scope → mappers → Audience).'),
        h3('Building the configuration from a file (repeatable)'),
        p('The manual way is not reproducible. Export the realm to a JSON file and let Keycloak <strong>import it at startup</strong>, so the whole team and CI share the same configuration:'),
        code(J`
services:
  keycloak:
    image: quay.io/keycloak/keycloak:26.8.2
    command: start-dev --import-realm
    environment:
      KC_BOOTSTRAP_ADMIN_USERNAME: admin
      KC_BOOTSTRAP_ADMIN_PASSWORD: admin
    ports:
      - "127.0.0.1:8081:8080"
    volumes:
      - ./keycloak/import:/opt/keycloak/data/import          # put library-realm.json here
`, { lang: 'yaml', title: 'compose.yaml (Keycloak section)' }),
        code(J`
{
  "realm": "library",
  "enabled": true,
  "roles": { "realm": [ { "name": "LIBRARIAN" }, { "name": "MEMBER" } ] },
  "clientScopes": [
    {
      "name": "library-api-audience",
      "protocol": "openid-connect",
      "attributes": { "include.in.token.scope": "false" },
      "protocolMappers": [
        {
          "name": "audience-library-api",
          "protocol": "openid-connect",
          "protocolMapper": "oidc-audience-mapper",
          "config": { "included.client.audience": "library-api", "access.token.claim": "true", "id.token.claim": "false" }
        }
      ]
    }
  ],
  "clients": [
    {
      "clientId": "library-cli", "publicClient": true, "standardFlowEnabled": false,
      "directAccessGrantsEnabled": true, "defaultClientScopes": ["library-api-audience"]
    },
    {
      "clientId": "library-web", "publicClient": true, "standardFlowEnabled": true,
      "redirectUris": ["http://localhost:5173/*"], "webOrigins": ["http://localhost:5173"],
      "attributes": { "pkce.code.challenge.method": "S256" }, "defaultClientScopes": ["library-api-audience"]
    }
  ],
  "users": [
    { "username": "an",   "enabled": true, "email": "an@example.com",
      "credentials": [ { "type": "password", "value": "an-dev",   "temporary": false } ], "realmRoles": ["MEMBER"] },
    { "username": "binh", "enabled": true, "email": "binh@example.com",
      "credentials": [ { "type": "password", "value": "binh-dev", "temporary": false } ], "realmRoles": ["LIBRARIAN"] }
  ]
}
`, { lang: 'json', title: 'keycloak/import/library-realm.json (minimal, for reference)' }),
        note('The format of Keycloak\'s exported realm file is quite long and changes between versions. The safest approach: build it through the UI, then use <em>Realm settings → Action → Partial export</em> (or <code>kc.sh export</code>) to get the canonical file for the exact version you use. The passwords in the example file (<code>an-dev</code>…) are for learning environments only; <strong>never</strong> put real passwords in the repo.'),

        h('3. Connecting the Library API to Keycloak'),
        code(J`
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: http://localhost:8081/realms/library
          audiences: library-api
`, { lang: 'yaml' }),
        code(J`
# Useful realm endpoints
http://localhost:8081/realms/library/.well-known/openid-configuration      # discovery: every other URL
http://localhost:8081/realms/library/protocol/openid-connect/certs         # JWKS: public keys
`, { lang: 'text' }),
        p('Get a token to try with curl (the <code>library-cli</code> client is for testing only):'),
        code(J`
TOKEN=$(curl -s -X POST http://localhost:8081/realms/library/protocol/openid-connect/token \
  -d grant_type=password -d client_id=library-cli -d username=an -d password=an-dev | jq -r .access_token)

curl -i -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/loans/mine
`, { lang: 'bash' }),
        warn('The <code>grant_type=password</code> flow (Direct access grants) is <strong>for learning and testing only</strong> because the application sees the user\'s password. It has been removed from OAuth 2.1 and Spring Security 7 dropped support for it. Real applications (SPA, mobile) use <strong>Authorization Code + PKCE</strong> with the <code>library-web</code> client: to try it yourself, use Postman or the <code>oidc-client-ts</code>/<code>keycloak-js</code> library in a SPA.'),
        warn('<strong>The issuer must match the <code>iss</code> claim in the token exactly</strong>, and Keycloak derives <code>iss</code> from the address the client used to request the token. If the API runs in Docker and calls Keycloak via <code>http://keycloak:8080</code> but the user requests the token via <code>http://localhost:8081</code>, the two issuers differ and the token is rejected. The fix: configure Keycloak\'s hostname (<code>KC_HOSTNAME</code>) so there is <em>one</em> single public address, and have the API use that same address for <code>issuer-uri</code> (or set a separate <code>jwk-set-uri</code> for the internal path, keeping <code>issuer-uri</code> as the public address).'),

        h('4. CORS'),
        h3('Why does CORS exist?'),
        p('Browsers apply the <strong>same-origin policy</strong>: JavaScript from <code>http://localhost:5173</code> (the SPA) is <em>not allowed to read</em> responses from <code>http://localhost:8080</code> (the API) because they have different <em>origins</em> (scheme + host + port). <strong>CORS (Cross-Origin Resource Sharing)</strong> is the mechanism for the API to tell the browser: "this origin is allowed".'),
        code(J`
Browser (SPA at http://localhost:5173) calls the API with an Authorization header or a PUT/DELETE method:

1) PREFLIGHT (sent automatically by the browser, WITHOUT cookies/token)
   OPTIONS /api/loans
   Origin: http://localhost:5173
   Access-Control-Request-Method: POST
   Access-Control-Request-Headers: authorization, content-type

   ◄── 200 / 204
       Access-Control-Allow-Origin: http://localhost:5173
       Access-Control-Allow-Methods: GET, POST, …
       Access-Control-Allow-Headers: authorization, content-type
       Access-Control-Max-Age: 3600

2) The actual request  POST /api/loans   (if the preflight allows it; otherwise the browser BLOCKS it and reports a CORS error)
`, { lang: 'text' }),
        warn('<strong>CORS is not a server-side security mechanism.</strong> Only the <em>browser</em> enforces it, to protect the user; curl, Postman, or another server can call your API freely regardless of the CORS configuration. Protecting the API is still the job of authentication/authorization. Conversely, turning off CORS in Spring Security does not remove the browser\'s barrier, it only means a cross-origin SPA cannot call the API.'),
        code(J`
@Bean
UrlBasedCorsConfigurationSource corsConfigurationSource(LibraryProperties props) {
    var config = new CorsConfiguration();
    config.setAllowedOrigins(props.cors().allowedOrigins());                   // EXPLICIT list of origins from configuration
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
    config.setAllowedHeaders(List.of("Authorization", "Content-Type", "API-Version", "X-Request-Id"));
    config.setExposedHeaders(List.of("Location", "X-Request-Id", "Deprecation", "Sunset"));   // headers JS is allowed to read
    config.setMaxAge(Duration.ofHours(1));                                     // cache the preflight result

    var source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", config);
    return source;
}

// In the SecurityFilterChain:
http.cors(Customizer.withDefaults());                  // automatically uses the UrlBasedCorsConfigurationSource bean above
`),
        ul([
          '<strong>CORS must be handled before Spring Security</strong>: a preflight carries no cookie or token, so if it goes through authorization it gets a 401. Configure it with <code>http.cors(...)</code> as above (Spring Security only auto-configures CORS when there is a <code>UrlBasedCorsConfigurationSource</code> bean), and do <em>not</em> rely only on <code>@CrossOrigin</code> or <code>WebMvcConfigurer</code>.',
          '<strong>List specific origins</strong> per environment (dev: <code>http://localhost:5173</code>; prod: the real domain) taken from configuration. Do not use <code>*</code> together with credentials (cookies); do not reflect the request\'s <code>Origin</code> header verbatim.',
          '<strong>Custom headers</strong> (<code>API-Version</code> in lesson 35, <code>X-Request-Id</code> in lesson 37) must be in <code>allowedHeaders</code> (to be sent) and/or <code>exposedHeaders</code> (so JS can read them from the response).',
          'The symptom "works with curl but the SPA reports a CORS error" is almost always one of: a missing origin, a header missing from the allowed list, or the preflight being blocked by security.',
        ]),

        h('5. CSRF'),
        p('<strong>CSRF (Cross-Site Request Forgery)</strong>: a malicious page makes the <em>victim\'s browser</em> send a request to a site they are signed in to; because the browser <strong>automatically attaches cookies</strong>, the server thinks it is a genuine action by the user.'),
        code(J`
Victim is signed in to their bank (session cookie stored)
   │ opens the malicious page evil.example, which has a hidden form:
   │   <form action="https://bank.example/transfer" method="POST"> <input name="to" value="attacker">…
   ▼
The browser automatically sends the POST to bank.example WITH THE COOKIE → the server performs the transfer
Defense: the server requires an extra CSRF TOKEN that the malicious page cannot read/know
`, { lang: 'text' }),
        table(['Authentication type', 'Cookie sent automatically?', 'Need CSRF protection?'], [
          ['Session cookie (form login, session)', 'Yes', '<strong>Yes</strong>: enabled by default in Spring Security'],
          ['HTTP Basic', 'The browser resends the credentials automatically after the first time', 'Yes (if serving browsers)'],
          ['Bearer JWT in the <code>Authorization</code> header set by JS', '<strong>No</strong>: the browser does not add it automatically', 'Usually not needed: can be turned off'],
          ['JWT stored in a <strong>cookie</strong>', 'Yes', '<strong>Yes</strong>'],
        ]),
        ul([
          'According to the Spring Security documentation: <em>"if your service is only used by non-browser clients, you can disable CSRF"</em>; but if authentication relies on something the <strong>browser sends automatically</strong> (cookies, basic), you are still vulnerable even when the API is "stateless".',
          'Your Library API uses a <strong>Bearer token in a header</strong>, not cookies → turning off CSRF for the <code>/api/**</code> filter chain is reasonable (as done in lessons 47–48), with the reason noted right next to the configuration line.',
        ]),
        code(J`
// Application with session cookies (traditional web): KEEP CSRF, send the token via cookie for the SPA
http.csrf(csrf -> csrf.csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse()));   // JS reads the XSRF-TOKEN cookie and sends it back in the X-XSRF-TOKEN header

// Spring Security 7: preconfigured for Single Page Applications
http.csrf(csrf -> csrf.spa());

// Exempt specific paths (for example webhooks with their own signature)
http.csrf(csrf -> csrf.ignoringRequestMatchers("/webhooks/**"));
`),
        tip('Besides the CSRF token, <strong>the <code>SameSite=Lax/Strict</code> cookie attribute</strong> is a very effective additional defense (the browser does not send the cookie on cross-site requests). Use both; do not rely on just one.'),
        warn('Every <strong>state-changing</strong> request (POST/PUT/PATCH/DELETE) must use the right method; <code>GET</code> must be read-only (lesson 27), because CSRF protection only covers "unsafe" methods. A <code>GET /delete?id=1</code> breaks the whole model.'),

        h('6. Security headers and other layers of defense'),
        code(J`
http.headers(headers -> headers
    .contentSecurityPolicy(csp -> csp.policyDirectives("default-src 'none'; frame-ancestors 'none'"))   // pure JSON API: load nothing at all
    .frameOptions(frame -> frame.deny())
    .referrerPolicy(ref -> ref.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER)));
`),
        table(['Threat', 'Defense', 'Lesson'], [
          ['SQL injection', 'Parameterization (<code>PreparedStatement</code>, JPA, <code>JdbcClient</code>)', '26, 39, 43'],
          ['XSS', 'Output encoding (template engines escape automatically), CSP, never trust user input; the API returns JSON with the correct <code>Content-Type</code>', 'This lesson'],
          ['BOLA/IDOR (accessing someone else\'s resource)', 'Check ownership for every resource', '47, 50'],
          ['Mass assignment', 'Use dedicated DTOs, do not bind directly to entities', '33'],
          ['Brute force, API abuse', 'Rate limiting (Redis), temporary account lockout, MFA', '44, 50'],
          ['Secret leakage', 'Environment variables/secret stores, do not commit, do not log', '25, 32'],
          ['Vulnerable libraries', 'Update regularly (Dependabot), scan dependencies', '24'],
          ['SSRF (server tricked into calling internal addresses)', 'Validate/block input URLs; Spring Boot 4.1 adds an address filter for HTTP clients', '51'],
          ['Information leakage through errors', 'Generic Problem Details, no stack traces', '34'],
          ['Unencrypted communication', 'HTTPS everywhere; HSTS', '67'],
        ]),
        note('In real environments, HTTPS is usually terminated at a <strong>reverse proxy / ingress</strong> (lesson 67) rather than in the application; configure the application to honor <code>X-Forwarded-*</code> (<code>server.forward-headers-strategy</code>) so redirects and HSTS work correctly. The HSTS header only has an effect over HTTPS.'),
      ],
      summary: [
        'Keycloak: realm, client, roles, mappers; set it up with Docker and an import file to make it repeatable; make sure <strong>audience</strong> and <strong>issuer</strong> match.',
        'Test tokens from the password grant are for learning only; real applications use Authorization Code + PKCE.',
        'CORS is a browser mechanism, not server-side security: specific origins, handled before Spring Security, correct allowed/exposed headers.',
        'CSRF is needed with cookie-based authentication; Bearer-header APIs can deliberately turn it off; add SameSite as an extra layer.',
        'Defense in depth: security headers, DTOs, rate limiting, HTTPS, dependency updates.',
      ],
      exercises: [
        { title: 'Keycloak up and running', desc: 'Run Keycloak with Docker (port 8081), set up the <code>library</code> realm with two roles, two users, and the <code>library-cli</code> client. Get a token with curl and decode the payload to find <code>iss</code>, <code>aud</code>, <code>realm_access.roles</code>, <code>preferred_username</code>.', hint: 'Use <code>jq</code> to extract the <code>access_token</code> and the middle part of the token.' },
        { title: 'Hunt the audience bug', desc: 'Set <code>audiences: library-api</code> <em>before</em> adding the mapper and observe the 401. Add the Audience mapper, get a new token, and confirm the API accepts it.', hint: 'Before the fix: <code>aud</code> is usually <code>account</code>.' },
        { title: 'Package the configuration', desc: 'Export the realm with Partial export and let Keycloak import it at startup via <code>--import-realm</code>. Prove it works: delete the container, run it again, and the users and roles are still there.', hint: 'Put the file in the directory mounted at <code>/opt/keycloak/data/import</code>.' },
        { title: 'CORS in practice', desc: 'Set up a static HTML page on port 5173 (<code>python -m http.server 5173</code>) that uses <code>fetch</code> to call the API with an <code>Authorization</code> header. Observe the CORS error before configuring anything, then configure <code>UrlBasedCorsConfigurationSource</code> and confirm the preflight (<code>OPTIONS</code>) in the Network tab.', hint: 'Remember to add <code>Authorization</code> to <code>allowedHeaders</code>.' },
      ],
      quiz: [
        { q: 'The API sets <code>audiences: library-api</code> and every Keycloak token gets a 401. What is the most common cause?', options: ['Wrong password', 'Keycloak\'s default <code>aud</code> claim is <code>account</code>; the Audience mapper adding <code>library-api</code> is missing', 'Missing CORS', 'Keycloak has not started'], answer: 1, explain: 'You need to add an audience mapper to the client scope; confirm by decoding the token.' },
        { q: 'Does CORS protect the API from calls made by curl or another server?', options: ['Yes', 'No: CORS is only enforced by browsers; protecting the API is the job of authentication/authorization', 'Only when using HTTPS', 'Only for POST'], answer: 1, explain: 'Non-browser clients ignore CORS entirely.' },
        { q: 'When is it reasonable to turn CSRF off?', options: ['Always', 'When the API only authenticates with a Bearer token in a header (the browser does not send it automatically)', 'When using session cookies', 'When CORS is enabled'], answer: 1, explain: 'CSRF exploits the browser automatically attaching cookies; a token in a header set by JS is not affected.' },
        { q: 'Why must the CORS preflight not go through the authentication check?', options: ['Because it takes time', 'Because the preflight is sent by the browser without cookies/token, so it would get a 401', 'Because the preflight uses GET', 'Because CORS is turned off'], answer: 1, explain: 'That is why CORS must be handled before Spring Security (<code>http.cors(...)</code>).' },
      ],
    },

    /* ───────────────────────── LESSON 50 ───────────────────────── */
    50: {
      time: '150 min', level: 'Advanced',
      goals: [
        'Use method security (@PreAuthorize, @PostAuthorize…) and custom expressions/beans for resource-level authorization',
        'Store passwords correctly, know the algorithms and strategies for upgrading hashes',
        'Configure one-time token (magic link) and passkey (WebAuthn) sign-in',
        'Understand multi-factor authentication in Spring Security 7 (FactorGrantedAuthority) and choose a suitable sign-in strategy',
      ],
      blocks: [
        h('1. Method security'),
        p('Rules in <code>authorizeHttpRequests</code> are based on <strong>paths</strong>. But many rules depend on <strong>data</strong> ("only the owner of this loan"). <em>Method security</em> puts the rule right on the service method, so it also protects the method when it is called from elsewhere (a job, an event, another controller).'),
        code(J`
@Configuration
@EnableMethodSecurity                       // NOT enabled by default: you must declare it
class MethodSecurityConfig { }
`),
        warn('Spring Boot Starter Security does <strong>not enable</strong> method security automatically. Without <code>@EnableMethodSecurity</code>, every <code>@PreAuthorize</code> is <em>silently ignored</em> and the method is not protected at all. Have a test that proves access is denied (section 7). The old <code>@EnableGlobalMethodSecurity</code> annotation has been replaced.'),
        table(['Annotation', 'When it runs', 'Used for'], [
          ['<code>@PreAuthorize</code>', '<strong>Before</strong> the method runs', 'The main approach: check roles, parameters, ownership'],
          ['<code>@PostAuthorize</code>', 'After it runs, with <code>returnObject</code> available', 'Check based on the returned result (careful: the method has already run)'],
          ['<code>@PreFilter</code> / <code>@PostFilter</code>', 'Filter a collection parameter / result', 'Filter elements, but <em>load everything first, then filter</em>: inefficient for large data'],
        ]),
        code(J`
@Service
class LoanService {

    @PreAuthorize("hasRole('LIBRARIAN')")
    public List<OverdueRow> overdueReport() { … }

    @PreAuthorize("hasRole('LIBRARIAN') or @loanAuthz.isOwner(#id, authentication)")
    @Transactional(readOnly = true)
    public LoanResponse get(UUID id) { … }                     // #id is the method parameter

    @PreAuthorize("hasAuthority('SCOPE_loans:write') and #request.memberId() == authentication.name")
    public LoanResponse borrow(BorrowRequest request) { … }
}

@Component("loanAuthz")                                         // bean name used after the @ in the expression
class LoanAuthorization {
    private final LoanRepository loans;
    LoanAuthorization(LoanRepository loans) { this.loans = loans; }

    boolean isOwner(UUID loanId, Authentication auth) {
        if (!(auth.getPrincipal() instanceof Jwt jwt)) return false;
        return loans.existsByIdAndMemberSubject(loanId, jwt.getSubject());          // a lightweight query, no entity loading
    }
}
`),
        ul([
          'SpEL expressions: <code>hasRole</code>, <code>hasAnyRole</code>, <code>hasAuthority</code>, <code>hasAllAuthorities</code>, <code>permitAll</code>, <code>denyAll</code>, the variables <code>authentication</code>, <code>principal</code>; parameters via <code>#name</code> (requires compiling with <code>-parameters</code>: Boot\'s Maven parent already enables it).',
          'When a rule is complex, <strong>call a bean</strong> (<code>@loanAuthz.isOwner(...)</code>) instead of stuffing long logic into a SpEL string: easier to read, test, and refactor.',
          '<strong>Multiple annotations on the same method are combined with "and".</strong> Do not repeat the same annotation twice on one method (use <code>and</code>/<code>or</code> inside the expression).',
          'A method <strong>without an annotation is not protected</strong>: keep a catch-all rule in <code>HttpSecurity</code> (<code>anyRequest().denyAll()</code>/<code>authenticated()</code>).',
          '<strong>Method security works through proxies</strong> (lesson 22): calling <code>this.method()</code> within the same bean skips the check, exactly like the <code>@Transactional</code> trap (lesson 41). Put the annotation on methods called from outside the bean.',
          '<code>@PostAuthorize</code> on a <strong>write</strong> method is bad: the method has already run and written before being rejected. Use <code>@PreAuthorize</code> for write operations.',
          'Prefer granting specific <strong>authorities</strong> (<code>loans:write</code>) over complex role expressions; you can build a hierarchy with <code>RoleHierarchy</code> (<code>ROLE_ADMIN &gt; ROLE_LIBRARIAN</code>).',
        ]),
        tip('A <strong>meta-annotation</strong> keeps things concise and reusable: <code>@Target({METHOD, TYPE}) @Retention(RUNTIME) @PreAuthorize("hasRole(\'LIBRARIAN\')") public @interface LibrarianOnly {}</code>, then put <code>@LibrarianOnly</code> on methods.'),
        note('Combine two layers: <code>authorizeHttpRequests</code> for coarse path-based rules (<em>"must be signed in"</em>, <em>"librarians only"</em>) and method security for data-based rules (<em>"only the loan owner"</em>). This is "defense in depth" (lesson 47). With a <code>members.subject</code> column storing the <code>sub</code> claim (lesson 48), ownership matching does not depend on a username that can change.'),

        h('2. Storing passwords correctly'),
        p('If your application <em>still</em> manages passwords (it does not delegate to an identity provider), this knowledge is mandatory:'),
        table(['Algorithm', 'Notes'], [
          ['<strong>bcrypt</strong>', 'Popular and proven; <code>BCryptPasswordEncoder</code> (default strength 10, adjustable); input length limited to ~72 bytes'],
          ['<strong>Argon2</strong>', 'Modern, resists specialized hardware well; <code>Argon2PasswordEncoder</code> requires the BouncyCastle library'],
          ['<strong>scrypt</strong>, <strong>PBKDF2</strong>', 'scrypt is memory-hard; PBKDF2 is accepted when FIPS compliance is required'],
          ['<strong>Password4j</strong> (new in Spring Security 7)', 'Encoders based on Password4j: <code>Argon2Password4jPasswordEncoder</code>, <code>BcryptPassword4jPasswordEncoder</code>, <code>ScryptPassword4jPasswordEncoder</code>, <code>Pbkdf2Password4jPasswordEncoder</code>, <code>BalloonHashingPassword4jPasswordEncoder</code>'],
          ['<strong>Plain MD5, SHA-1, SHA-256</strong>', '<strong>Do not use</strong>: too fast, cracked in bulk with GPUs'],
        ]),
        ul([
          '<strong>Hashing ≠ encryption:</strong> encryption is reversible (with a key); hashing is one-way. A password only needs to be <em>matched</em>, so hash it.',
          'A random <strong>salt</strong> unique to each password is added automatically by the encoders above and stored inside the hash string.',
          'Tune the <strong>work factor</strong> so that one check takes about <strong>1 second</strong> on the real server. Increase it gradually as hardware improves.',
          '<strong><code>DelegatingPasswordEncoder</code></strong> stores <code>{id}hash</code>, so you can change the algorithm/cost later without breaking existing users. Spring Security lets you <strong>upgrade the hash when a user signs in successfully</strong> (through <code>UserDetailsPasswordService</code>: check the Javadoc to implement it).',
          '<strong>Modern password policy:</strong> favor <em>length</em> over complex character rules, <em>check for passwords exposed</em> in breaches (Spring Security supports compromised-password checking: see the documentation), allow password managers to paste, and do not force pointless periodic changes.',
          '<strong>Password reset:</strong> send a short-lived <em>one-time token</em> by email; do not reveal whether an email exists; invalidate the token after use and invalidate old sessions after the change.',
          '<strong>Password-guessing defense:</strong> rate-limit sign-in per account and IP (Redis, lesson 44), temporarily lock after many failures, add MFA (section 5).',
        ]),

        h('3. One-time token (magic link)'),
        p('<strong>Passwordless</strong> sign-in: the user enters a username/email, the server generates a short-lived single-use token and sends it over a channel they control (email); clicking the link signs them in. Spring Security supports this out of the box:'),
        code(J`
http
    .authorizeHttpRequests(auth -> auth
        .requestMatchers("/login/**", "/ott/**").permitAll()
        .anyRequest().authenticated())
    .formLogin(Customizer.withDefaults())
    .oneTimeTokenLogin(Customizer.withDefaults());
`),
        ul([
          'Defaults: <code>POST /ott/generate</code> generates the token; the token submission page is at <code>GET /login/ott</code> (generated for you); change them with <code>tokenGeneratingUrl(…)</code> and <code>defaultSubmitPageUrl(…)</code>.',
          '<strong>You must provide the way to deliver the token yourself</strong> with a <code>OneTimeTokenGenerationSuccessHandler</code>: Spring does not know how to send your email or SMS.',
          'By default the token <strong>expires after 5 minutes</strong>; change it with a <code>GenerateOneTimeTokenRequestResolver</code> bean.',
          'By default tokens are stored <strong>in memory</strong> (<code>InMemoryOneTimeTokenService</code>): they are lost on restart and not shared between instances. <strong>Production should use <code>JdbcOneTimeTokenService</code></strong> (create the table using the schema in the documentation, managed with Flyway, lesson 42).',
          'By default <code>OneTimeTokenAuthenticationProvider</code> <strong>does not check</strong> for locked/disabled/expired accounts: configure an <code>AccountStatusUserDetailsChecker</code> for it if needed.',
        ]),
        code(J`
@Component
class MagicLinkSuccessHandler implements OneTimeTokenGenerationSuccessHandler {

    private final MailSender mailSender;
    private final UserEmailLookup emails;
    private final OneTimeTokenGenerationSuccessHandler redirect = new RedirectOneTimeTokenGenerationSuccessHandler("/ott/sent");

    MagicLinkSuccessHandler(MailSender mailSender, UserEmailLookup emails) { this.mailSender = mailSender; this.emails = emails; }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response, OneTimeToken token)
            throws IOException, ServletException {
        String link = UriComponentsBuilder.fromUriString(UrlUtils.buildFullRequestUrl(request))
                .replacePath(request.getContextPath()).replaceQuery(null).fragment(null)
                .path("/login/ott").queryParam("token", token.getTokenValue())
                .toUriString();

        var mail = new SimpleMailMessage();
        mail.setTo(emails.emailOf(token.getUsername()));
        mail.setSubject("Library sign-in link");
        mail.setText("Click here to sign in (expires in 5 minutes): " + link);
        mailSender.send(mail);

        redirect.handle(request, response, token);                  // redirect to the "email sent" page
    }
}
`, { title: 'Sending the magic link by email' }),
        warn('The "email sent" page must return the <strong>same message</strong> whether or not the email exists ("if the account exists, we have sent a link"), so it does not leak the list of users. Do not write the token to logs. Use HTTPS: anyone who obtains the link can sign in.'),

        h('4. Passkeys (WebAuthn)'),
        p('A <strong>passkey</strong> replaces the password with <em>public-key cryptography</em>: the user\'s device holds the private key (unlocked with fingerprint/face/PIN) and the server stores only the public key. Big advantages: <strong>phishing resistance</strong> (the key is bound to the real domain), no password to leak or guess, and a fast experience.'),
        code(J`
REGISTRATION (user already signed in another way)        SIGN-IN
 server ──challenge──► browser/device                      server ──challenge──► device
 the device creates a key pair for this domain,            the device signs the challenge with the private key
 sends the PUBLIC KEY back                                 (after verifying the user locally)
 the server stores the public key                          the server verifies the signature with the stored public key
`, { lang: 'text' }),
        code(J`
<dependency>
  <groupId>org.springframework.security</groupId>
  <artifactId>spring-security-webauthn</artifactId>          <!-- version managed by Boot/BOM -->
</dependency>
`, { lang: 'xml' }),
        code(J`
http
    .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
    .formLogin(Customizer.withDefaults())
    .webAuthn(webAuthn -> webAuthn
            .rpName("Library")                                        // display name shown during registration
            .rpId("library.example.com")                              // "Relying Party ID": your domain (localhost during development)
            .allowedOrigins("https://library.example.com"));          // the exact origin of the web page
`),
        ul([
          'This configuration adds a <strong>passkey registration page</strong> (<code>/webauthn/register</code>) and a passkey sign-in button to the default login page. The endpoints: <code>POST /webauthn/register/options</code>, <code>POST /webauthn/register</code>, <code>POST /webauthn/authenticate/options</code>, <code>POST /login/webauthn</code>; they are POSTs so they need a <strong>CSRF token</strong>.',
          '<strong><code>rpId</code> and <code>allowedOrigins</code> must match the real domain</strong> users visit; otherwise the browser refuses. WebAuthn requires a secure context (HTTPS), except for <code>localhost</code> during development.',
          'Stored <strong>in memory</strong> by default. Production: the <code>JdbcPublicKeyCredentialUserEntityRepository</code> and <code>JdbcUserCredentialRepository</code> beans (which take a <code>JdbcOperations</code>) to store them in the database (create tables using the schema in the documentation, managed with Flyway).',
          'You can replace the component that stores <code>PublicKeyCredentialCreationOptions</code> (by default in the <code>HttpSession</code>) or the message converters by declaring them in the DSL.',
        ]),
        warn('<strong>Design account recovery</strong> before enabling passkeys: what if the user loses or changes their device? Allow registering <em>multiple</em> passkeys, provide a safe recovery channel (recovery codes, magic link with verification), and do not let "forgot password" by email become a backdoor weaker than the rest of the system.'),

        h('5. Multi-factor authentication (MFA) in Spring Security 7'),
        p('One factor can be compromised; <strong>two independent factors</strong> (something you know + something you have) are much harder to defeat. Spring Security 7 adds core-level MFA support: each successful authentication mechanism attaches a <code>FactorGrantedAuthority</code> to the <code>Authentication</code> (password sign-in → <code>FACTOR_PASSWORD</code>, one-time token → <code>FACTOR_OTT</code>, passkey → <code>FACTOR_WEBAUTHN</code>). Access rules simply <strong>require those factors</strong>.'),
        code(J`
// Require BOTH password AND one-time token for every authenticated request
@EnableMultiFactorAuthentication(authorities = {
        FactorGrantedAuthority.PASSWORD_AUTHORITY,
        FactorGrantedAuthority.OTT_AUTHORITY })
@Configuration
class SecurityConfig { … }
// Users who sign in with a password are sent to the one-time token page, and vice versa.
`),
        code(J`
// Selective MFA: only sensitive areas need multiple factors
@EnableMultiFactorAuthentication(authorities = {})                  // turn off global MFA

@Bean
SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
    var mfa = AuthorizationManagerFactories.multiFactor()
            .requireFactors(FactorGrantedAuthority.PASSWORD_AUTHORITY, FactorGrantedAuthority.OTT_AUTHORITY)
            .build();

    http.authorizeHttpRequests(authorize -> authorize
                .requestMatchers("/admin/**").access(mfa.hasRole("ADMIN"))          // role + all factors
                .requestMatchers("/user/settings/**").access(mfa.authenticated())
                .anyRequest().authenticated())
        .formLogin(Customizer.withDefaults())
        .oneTimeTokenLogin(Customizer.withDefaults());
    return http.build();
}
`),
        ul([
          '<strong>Factor lifetime:</strong> you can require re-authentication if a factor is older than a given period, for example <code>.requireFactor(factor -> factor.passwordAuthority().validDuration(Duration.ofMinutes(30)))</code>.',
          'A simpler way: <code>.anyRequest().hasAllAuthorities(FactorGrantedAuthority.PASSWORD_AUTHORITY, FactorGrantedAuthority.OTT_AUTHORITY)</code>.',
          'The documentation also describes <em>conditional</em> MFA (for example requiring multiple factors only for users who have registered a passkey) and <em>per-user</em> MFA; for details and the version each feature became available, see the MFA page of the Spring Security documentation.',
        ]),
        note('If you use Keycloak (lesson 49), MFA is usually enabled <strong>in Keycloak</strong> (requiring OTP/passkey at the sign-in step), and the API simply accepts tokens that already carry that result. Spring Security\'s MFA mechanism fits when the Spring application itself is where users sign in.'),

        h('6. Choosing a sign-in strategy'),
        table(['Strategy', 'Pros', 'Cons', 'Use when'], [
          ['<strong>Delegate to an IdP</strong> (OIDC: Keycloak, Entra ID, Auth0…)', 'You do not carry passwords/MFA/recovery yourself; SSO; standard', 'Depends on an external service/running Keycloak', '<strong>The default for most systems</strong>'],
          ['Password + bcrypt/Argon2 (self-managed)', 'Full control', 'You must build password reset, account lockout, breach detection yourself…', 'Small, internal applications where self-management is required'],
          ['One-time token (magic link)', 'No password to forget/leak; simple for users', 'Depends on mailbox security', 'Consumer applications, a second verification step'],
          ['<strong>Passkeys</strong>', 'Phishing-resistant, great experience, no password', 'Recovery must be designed; requires HTTPS and domain configuration', 'User-facing applications, as the primary or second factor'],
          ['MFA (password + second factor)', 'Greatly increases security', 'Adds a step for users', 'Privileged accounts (admin), sensitive operations'],
        ]),
        tip('For a new system: <strong>delegate to an identity provider</strong>, enable MFA/passkeys there, and only manage passwords yourself when you have no other choice. The fewer user secrets in your database, the less there is to leak.'),

        h('7. Security testing'),
        code(J`
@SpringBootTest
@AutoConfigureMockMvc
class LoanSecurityIT {

    @Autowired MockMvc mvc;

    @Test
    @WithMockUser(roles = "MEMBER")
    void memberCannotCallLibrarianOnlyMethod() {
        assertThatThrownBy(() -> loanService.overdueReport())
            .isInstanceOf(AccessDeniedException.class);             // proves @EnableMethodSecurity is working
    }

    @Test
    void memberCannotReadSomeoneElsesLoan() throws Exception {
        UUID bobsLoan = …;
        mvc.perform(get("/api/loans/{id}", bobsLoan)
                .with(jwt().jwt(j -> j.subject("an-subject")).authorities(new SimpleGrantedAuthority("ROLE_MEMBER"))))
           .andExpect(status().isForbidden());                      // or 404 if you choose not to reveal existence
    }

    @Test
    void librarianCanReadAnyLoan() throws Exception {
        mvc.perform(get("/api/loans/{id}", bobsLoan)
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_LIBRARIAN"))))
           .andExpect(status().isOk());
    }
}
`),
        ul([
          '<strong>Negative tests</strong> matter more than positive ones: "someone without permission must NOT get in".',
          'Test that every new path is <em>denied by default</em> when there is no rule (verifying <code>denyAll</code>).',
          'You need <code>spring-boot-starter-security-test</code> in Boot 4 (lesson 47); lesson 59 covers the testing tools in full.',
        ]),
      ],
      summary: [
        'Method security: you must add <code>@EnableMethodSecurity</code>; <code>@PreAuthorize</code> + custom beans for data-based rules; works through proxies.',
        'Passwords: slow salted hashing (bcrypt/Argon2…), ~1 second work factor, <code>DelegatingPasswordEncoder</code>, modern policy, safe reset.',
        'One-time token: provide the delivery method yourself, expires in 5 minutes, production uses <code>JdbcOneTimeTokenService</code>.',
        'Passkey: <code>spring-security-webauthn</code>, <code>rpId</code> + <code>allowedOrigins</code> matching the domain, JDBC storage, design recovery.',
        'MFA in Spring Security 7 is based on <code>FactorGrantedAuthority</code>; prefer delegating to an IdP and enabling MFA/passkeys there.',
      ],
      exercises: [
        { title: 'Method security with ownership', desc: 'Enable <code>@EnableMethodSecurity</code>, protect <code>LoanService.get</code> with <code>@PreAuthorize("hasRole(\'LIBRARIAN\') or @loanAuthz.isOwner(#id, authentication)")</code> using a <code>loanAuthz</code> bean. Write a test proving that member B cannot read member A\'s loan.', hint: 'Remember to store <code>sub</code> in <code>members.subject</code> (a new migration) for matching.' },
        { title: 'Forgetting @EnableMethodSecurity', desc: 'Remove <code>@EnableMethodSecurity</code> from the configuration and rerun the test above. Observe that the protection disappears without any warning, and explain why that is the reason you need negative tests.', hint: 'Put this test in CI so you never lose the protection layer by accident.' },
        { title: 'Magic link', desc: 'Set up a small separate Spring Boot application (form login + <code>oneTimeTokenLogin</code>). Implement a <code>OneTimeTokenGenerationSuccessHandler</code> that writes the link to the log instead of sending an email, try signing in, and try reusing the link a second time to see it rejected.', hint: 'Use the default <code>InMemoryOneTimeTokenService</code>; note why production must replace it.' },
        { title: 'Passkey on localhost', desc: 'In the demo application, add <code>.webAuthn(...)</code> with <code>rpId("localhost")</code> and origin <code>http://localhost:8080</code>, register a passkey and sign in with it. Write down what you would have to change when deploying to a real domain.', hint: 'Needs a browser that supports WebAuthn; list the items: HTTPS, <code>rpId</code>, <code>allowedOrigins</code>, JDBC storage.' },
      ],
      quiz: [
        { q: 'You use <code>@PreAuthorize</code> but forget <code>@EnableMethodSecurity</code>. What happens?', options: ['The application does not start', 'The annotation is ignored and the method is not protected', 'Every request gets a 403', 'Spring enables it automatically'], answer: 1, explain: 'Method security is not enabled by default; this is why you need a test that proves access is denied.' },
        { q: 'Why should you call a bean (<code>@loanAuthz.isOwner(...)</code>) in <code>@PreAuthorize</code> when the rule is complex?', options: ['It runs faster', 'It is easier to read and test than a long SpEL string', 'Spring requires it', 'To turn off CSRF'], answer: 1, explain: 'Authorization logic is important code: it should live in a class that can be tested.' },
        { q: 'What is the biggest advantage of passkeys over passwords?', options: ['Easier to set up', 'Phishing resistance (the key is bound to the real domain) and no password to leak', 'No HTTPS needed', 'No users needed'], answer: 1, explain: 'The private key stays on the user\'s device; the server only holds the public key.' },
        { q: 'Why is <code>InMemoryOneTimeTokenService</code> unsuitable for production with multiple instances?', options: ['Slow', 'Tokens are lost on restart and not shared between instances; use <code>JdbcOneTimeTokenService</code>', 'Cryptographically insecure', 'Does not support email'], answer: 1, explain: 'It stores tokens in each JVM\'s memory, so one instance does not recognize a token generated by another.' },
      ],
    },

    /* ─────────────────────── PHASE 6 PROJECT ─────────────────────── */
    p6: {
      time: '12–16 hours', level: 'Capstone',
      project: true,
      goals: [
        'Secure the Library API with Keycloak (OIDC) using Spring Security 7: JWT Resource Server, roles, resource-level authorization',
        'Apply deny-by-default, method security, CORS, CSRF, security headers, and standard Problem Details 401/403 errors',
        'Prove with tests that the security rules work; produce a checklist based on the OWASP API Top 10',
      ],
      blocks: [
        h('1. The brief'),
        p('Secure the <strong>Library API</strong> (Phase 5) like a real system: users sign in through <strong>Keycloak</strong>; <strong>librarians</strong> manage items, members, and view reports; <strong>members</strong> can only view and borrow under their own name and only see their own loans. Guests (not signed in) can only browse the item catalog.'),

        h('2. Requirements'),
        h3('A. Identity provider'),
        ul([
          'Keycloak runs with Docker Compose (port 8081) alongside the project\'s PostgreSQL/Redis; the <code>library</code> realm is <strong>imported from a JSON file</strong> in the repo (roles <code>LIBRARIAN</code>, <code>MEMBER</code>, two sample users, the <code>library-web</code> client with PKCE and the <code>library-cli</code> client for testing only).',
          'An <strong>audience</strong> mapper adds <code>library-api</code> to the access token; document in the README how to confirm it by decoding the token.',
          'The sample users\' passwords are learning-only passwords, stated clearly in the README; no real secrets in the repo.',
        ]),
        h3('B. Resource Server'),
        ul([
          '<code>spring-boot-starter-security</code> + <code>spring-boot-starter-security-oauth2-resource-server</code> (+ <code>…-security-test</code>). <code>issuer-uri</code> and <code>audiences</code> configured per profile/environment variable.',
          'A <code>JwtAuthenticationConverter</code> maps <code>realm_access.roles</code> → <code>ROLE_*</code> and keeps <code>SCOPE_*</code>.',
          'Add a <code>subject</code> column to the <code>members</code> table (a new Flyway migration, <code>UNIQUE</code>); the first time a user calls the API, create the member profile from the claims (<em>just-in-time provisioning</em>), with <code>sub</code> as the identity key.',
          '<strong>Both 401 and 403 are <code>application/problem+json</code></strong> (entry point and access denied handler), keeping the <code>WWW-Authenticate: Bearer</code> header on 401; do not leak sensitive information.',
        ]),
        h3('C. Authorization'),
        code(J`
GET    /api/items, /api/items/{id}           public (guests can view)
POST   /api/items, PUT/DELETE /api/items/…   LIBRARIAN
POST   /api/members                          LIBRARIAN
GET    /api/members/me                       signed in
POST   /api/loans                            MEMBER (borrow for yourself)  |  LIBRARIAN (borrow on behalf)
GET    /api/loans/mine                       signed in: your own loans
GET    /api/loans/{id}                       LIBRARIAN  or  the loan owner
POST   /api/loans/{id}/return                LIBRARIAN  or  the loan owner
GET    /api/reports/**                       LIBRARIAN
GET    /actuator/health/**                   public; other Actuator endpoints: LIBRARIAN (or a separate management port)
every other path                             denied (denyAll)
`, { lang: 'text' }),
        ul([
          '<code>anyRequest().denyAll()</code> at the end; specific rules first, general ones last.',
          '<code>@EnableMethodSecurity</code> + <code>@PreAuthorize</code> with the <code>loanAuthz</code> bean checking ownership by <code>sub</code>; use a lightweight query (<code>existsBy…</code>), do not load the entity just to check permissions.',
          'A member cannot borrow <em>on behalf of</em> someone else (the <code>memberId</code> in the body is ignored or validated against <code>sub</code>); no mass assignment on DTOs.',
          'Policy when accessing someone else\'s resource: choose <strong>404</strong> or <strong>403</strong> and apply it consistently; record the decision in the README.',
        ]),
        h3('D. Browser and defense layers'),
        ul([
          '<strong>CORS</strong>: <code>UrlBasedCorsConfigurationSource</code> with a list of origins taken from <code>LibraryProperties</code> per profile (dev: <code>http://localhost:5173</code>); the <code>Authorization</code>, <code>API-Version</code>, <code>X-Request-Id</code> headers allowed; <code>Location</code>, <code>Deprecation</code>, <code>Sunset</code> exposed. Do not use <code>*</code>.',
          '<strong>CSRF</strong>: off for the Bearer-only <code>/api/**</code> filter chain with a comment explaining why; a small static HTML page calling the API with <code>fetch</code> proves CORS works.',
          '<strong>Security headers</strong>: a CSP suitable for a JSON API, <code>X-Frame-Options</code>, <code>Referrer-Policy</code>; HSTS when running behind HTTPS.',
          '<strong>Rate limiting</strong> by <code>sub</code> (or IP for guests) using Redis (lesson 44): over the threshold return <code>429</code> + <code>Retry-After</code>.',
          '<strong>Logs</strong>: never log tokens/passwords; log security events (denied sign-in, 403) with <code>requestId</code> and <code>sub</code> (lesson 37).',
        ]),
        h3('E. Testing (mandatory)'),
        ul([
          '<code>jwt()</code> + MockMvc tests: a guest can read the catalog but cannot write (401); a member cannot view reports (403); a librarian can.',
          '<strong>BOLA test</strong>: member A cannot read/return member B\'s loan (according to the 403/404 policy); a librarian can.',
          'Method security test: call the service directly with <code>@WithMockUser</code> and prove <code>AccessDeniedException</code> (detects a missing <code>@EnableMethodSecurity</code>).',
          'Test that every undeclared path is <code>denyAll</code> (add a test endpoint and forget the rule → it is blocked).',
          'CORS configuration test: a preflight <code>OPTIONS</code> from an allowed origin returns the right headers; an unknown origin is not granted.',
          'One end-to-end integration test (Testcontainers Keycloak or compose): request a real token for <code>an</code> → call <code>GET /api/loans/mine</code> → 200; a token for the wrong audience → 401.',
        ]),

        h('3. OWASP API Security Top 10 checklist'),
        p('For each item, write in <code>SECURITY.md</code> what you did (or why it does not apply yet) and the evidence (tests, configuration):'),
        table(['Item', 'Suggested application to the Library API'], [
          ['Broken Object Level Authorization', 'Check ownership for every loan/profile; BOLA tests'],
          ['Broken Authentication', 'Delegate to Keycloak; validate <code>iss</code>/<code>aud</code>/<code>exp</code>; short-lived access tokens'],
          ['Broken Object Property Level Authorization', 'Separate DTOs per role; do not expose internal fields (<code>internalNotes</code>); no mass assignment'],
          ['Unrestricted Resource Consumption', 'Limit page size (<code>size ≤ 100</code>), rate limiting, timeouts (lesson 41)'],
          ['Broken Function Level Authorization', 'Role rules at the HTTP and method levels; <code>denyAll</code> by default'],
          ['Unrestricted Access to Sensitive Business Flows', 'Maximum borrow limit; rate limit borrowing operations'],
          ['Server Side Request Forgery', 'The API does not yet call user-supplied URLs; note it when adding integrations (lesson 51)'],
          ['Security Misconfiguration', 'CORS/CSRF/headers; restricted Actuator; no default passwords; prod profile'],
          ['Improper Inventory Management', 'API versioning and deprecation (lesson 35); disable unused endpoints; OpenAPI documentation'],
          ['Unsafe Consumption of APIs', 'None yet; note it when calling external services'],
        ]),

        h('4. Suggested structure'),
        code(J`
library/
├── compose.yaml                           postgres + redis + keycloak
├── keycloak/import/library-realm.json
├── SECURITY.md                            decisions + OWASP checklist + evidence
├── src/main/resources/db/migration/V4__members_subject.sql
├── src/main/java/com/example/library/security/
│   ├── SecurityConfig.java                SecurityFilterChain, CORS, headers
│   ├── MethodSecurityConfig.java          @EnableMethodSecurity
│   ├── JwtRoleConverter.java
│   ├── LoanAuthorization.java             the @loanAuthz bean
│   ├── ProblemDetailAuthenticationEntryPoint.java
│   ├── ProblemDetailAccessDeniedHandler.java
│   ├── MemberProvisioningFilter.java      creates the member profile from claims
│   └── RateLimitFilter.java
└── src/test/java/…/security/              SecurityRulesTest, LoanOwnershipTest, CorsTest, KeycloakIT
`, { lang: 'text' }),

        h('5. Work plan'),
        table(['Stage', 'Work', 'Suggested time'], [
          ['1', 'Keycloak in compose + realm import; get a token with curl; decode it and confirm <code>aud</code>', '3 hours'],
          ['2', 'Resource Server + role converter + HTTP rules + Problem Details 401/403', '3 hours'],
          ['3', 'Method security + ownership check + member provisioning by <code>sub</code> + migration', '3 hours'],
          ['4', 'CORS, headers, deliberate CSRF decision, Redis rate limiting', '3 hours'],
          ['5', 'Security test suite (positive, negative, BOLA, CORS, Keycloak integration); <code>SECURITY.md</code>', '3 hours'],
        ]),

        h('6. Self-assessment criteria'),
        ul([
          'Clone the repo, run <code>docker compose up -d</code>, get tokens for <code>an</code> and <code>binh</code> with curl: <code>an</code> cannot view reports (403), <code>binh</code> can; no token (401).',
          'A token issued for a different audience is rejected; an expired token is rejected.',
          'Add a new controller and forget to declare a rule: the request is denied (denyAll), with a test proving it.',
          'Remove <code>@EnableMethodSecurity</code>: at least one test goes red.',
          'An cannot read/return Binh\'s loan; Binh (a librarian) can.',
          'Every security error is Problem Details; no stack traces, and your side does not distinguish "wrong user" from "wrong password".',
          'No tokens/secrets in logs or in Git (check with <code>git log -p</code>).',
          '<code>SECURITY.md</code> covers all 10 OWASP items with evidence.',
        ]),
        h3('Extensions'),
        ul([
          'Build a small SPA (HTML + <code>oidc-client-ts</code>) that signs in using Authorization Code + PKCE with <code>library-web</code> and calls the API.',
          'Enable MFA/passkeys in Keycloak for the <code>LIBRARIAN</code> role and observe the token (the <code>acr</code>/<code>amr</code> claims).',
          'Try <code>@EnableMultiFactorAuthentication</code> in a separate form-login application with password + one-time token.',
          'Read the configuration via <code>.well-known/openid-configuration</code> and add a contract test for the token format.',
          'Scan for vulnerable dependencies with a tool in CI (lesson 66) and enable Dependabot (lesson 24).',
          'Write a short threat model (STRIDE) for the "member borrows a book" flow.',
        ]),
      ],
      summary: [
        'The Library API now has a real identity: Keycloak issues tokens, the API validates them, and authorizes by role <em>and</em> by resource.',
        'Security is proven by tests (including negative and BOLA tests), not by trust.',
        'Phase 7 will add service-to-service communication, resilience, messaging, and virtual threads to this same API.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

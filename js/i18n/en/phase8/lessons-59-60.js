(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 59 ───────────────────────── */
    59: {
      time: '150 min', level: 'Advanced',
      goals: [
        'Choose the right kind of Spring Boot test: a test slice (@WebMvcTest…) or @SpringBootTest, with the right web environment',
        'Write web tests with MockMvc/MockMvcTester and RestTestClient (new in Spring Framework 7)',
        'Use @MockitoBean / @MockitoSpyBean in place of the removed @MockBean/@SpyBean; understand the impact on the context cache',
        'Test security, Problem Details, validation, and error handling',
        'Keep the test suite fast, deterministic, and maintainable',
      ],
      blocks: [
        h('1. A map of Spring Boot test types'),
        code(J`
        ▲  @SpringBootTest + real server + real dependencies (Testcontainers)        — few, slow, highest confidence
       ╱ ╲
      ╱   ╲   @SpringBootTest (MOCK) + MockMvc/RestTestClient                        — medium
     ╱     ╲
    ╱───────╲ Test slices: @WebMvcTest, @DataJpaTest, @JsonTest, @RestClientTest…    — fast, focused on one layer
   ╱─────────╲
  ╱ Unit test ╲ Plain JUnit + Mockito/AssertJ, NO Spring                             — very fast, the most numerous (lesson 28)
`, { lang: 'text' }),
        table(['Type', 'What it loads', 'Speed', 'Use it to test'], [
          ['Plain unit test', 'No Spring', 'Milliseconds', 'Business logic in services/domain (lesson 28)'],
          ['<code>@WebMvcTest</code>', 'Only the web layer (controllers, ControllerAdvice, filters, Jackson, security)', 'Fast', 'Mappings, validation, JSON, status codes, Problem Details, path-based authorization'],
          ['<code>@DataJpaTest</code>', 'Only JPA + DB (lesson 46)', 'Fast', 'Repositories, queries, constraints, migrations'],
          ['<code>@JsonTest</code>, <code>@RestClientTest</code>, <code>@GraphQlTest</code>', 'A narrow slice', 'Fast', 'JSON contracts, HTTP clients, GraphQL'],
          ['<code>@SpringBootTest</code>', 'The whole application (or nearly)', 'Slower', 'End-to-end flows: controller → service → DB, real configuration, real security'],
        ]),
        tip('Rule of thumb: <strong>use the narrowest test that is enough to prove what you care about</strong>. Testing DTO validation does not require starting the whole application and PostgreSQL; testing "concurrent borrowing of a book" does.'),

        h('2. Setup (Spring Boot 4)'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-webmvc-test</artifactId>             <!-- @WebMvcTest, MockMvc… for web MVC applications -->
  <scope>test</scope>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-security-test</artifactId>           <!-- @WithMockUser, jwt()… -->
  <scope>test</scope>
</dependency>
`, { lang: 'xml' }),
        ul([
          '<strong>Each technology has its own test starter</strong> (<code>…-webmvc-test</code>, <code>…-data-jpa-test</code>, <code>…-security-test</code>, <code>…-restclient-test</code>); they already pull in <code>spring-boot-starter-test</code> (JUnit, Spring Test, AssertJ, Hamcrest, Mockito, JSONassert, JsonPath, Awaitility), so you only list the test starters for the technologies you use.',
          'Boot 4 package convention: slice annotations live in <code>org.springframework.boot.&lt;technology&gt;.test.autoconfigure</code>, for example <code>org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest</code>, <code>org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest</code>, <code>org.springframework.boot.restclient.test.autoconfigure.RestClientTest</code>, <code>org.springframework.boot.graphql.test.autoconfigure.GraphQlTest</code>. The old Boot 3 imports (<code>org.springframework.boot.test.autoconfigure.web.servlet…</code>) no longer work: let your IDE suggest the right ones.',
          '<strong>You no longer need</strong> <code>@ExtendWith(SpringExtension.class)</code>: the <code>@SpringBootTest</code>, <code>@WebMvcTest</code>… annotations already include it (with JUnit 6, Boot 4).',
        ]),

        h('3. @WebMvcTest — testing the web layer'),
        code(J`
@WebMvcTest(ItemController.class)                               // loads only ItemController + web infrastructure; does NOT load @Service, @Repository
@Import({SecurityConfig.class, ApiExceptionHandler.class})     // add whatever else you want to test together
class ItemControllerTest {

    @Autowired MockMvcTester mvc;                                // AssertJ-style API for MockMvc
    @MockitoBean ItemService items;                              // replace the real bean with a mock

    @Test
    void returnsItem() {
        given(items.get("b001")).willReturn(new ItemResponse("b001", "Clean Code", List.of("Robert Martin"), true));

        assertThat(mvc.get().uri("/api/items/b001").accept(MediaType.APPLICATION_JSON))
                .hasStatusOk()
                .bodyJson().extractingPath("$.title").isEqualTo("Clean Code");
    }

    @Test
    void returnsProblemDetailWhenNotFound() {
        given(items.get("zzz")).willThrow(new ItemNotFoundException("zzz"));

        assertThat(mvc.get().uri("/api/items/zzz"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson().extractingPath("$.title").isEqualTo("Resource not found");
    }

    @Test
    void rejectsInvalidBody() {
        assertThat(mvc.post().uri("/api/items").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"title\":\"\",\"author\":\"A\",\"loanDays\":500}"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.errors[*].field").asList().contains("title", "loanDays");
    }
}
`, { title: 'ItemControllerTest.java' }),
        ul([
          '<code>MockMvc</code> calls the controller <strong>without a network and without a real server</strong>, but still goes through the <code>DispatcherServlet</code>, filters, converters, validation, security, and <code>@ControllerAdvice</code>: close to the real thing, but fast.',
          '<code>MockMvcTester</code> is an AssertJ-style API (<code>assertThat(mvc.get()…).hasStatusOk()…</code>), easier to read than the Hamcrest/<code>andExpect</code> style of traditional <code>MockMvc</code>; both styles coexist. Check the Javadoc for the exact names of the assertions (<code>bodyJson().extractingPath(…)</code>, <code>hasStatus</code>…).',
          'A slice <strong>does not load your beans</strong> outside the web layer: every dependency of the controller (services) must be provided with <code>@MockitoBean</code>, or the test fails with "No qualifying bean".',
          'Security is loaded according to the configuration you <code>@Import</code>. Test both 401 and 403 (section 6).',
        ]),

        h('4. @SpringBootTest and test clients'),
        p('<code>@SpringBootTest</code> loads the whole application. By default it <strong>does not start a server</strong>:'),
        table(['<code>webEnvironment</code>', 'Behavior'], [
          ['<code>MOCK</code> (default)', 'A <em>mock</em> web context, no embedded server; used together with <code>@AutoConfigureMockMvc</code> / <code>@AutoConfigureRestTestClient</code>'],
          ['<code>RANDOM_PORT</code>', 'A real embedded server on a random port (inject the port with <code>@LocalServerPort</code>)'],
          ['<code>DEFINED_PORT</code>', 'A real server on the configured port (or 8080): prone to port clashes, use sparingly'],
          ['<code>NONE</code>', 'No web environment (pure service/batch tests)'],
        ]),
        warn('With <code>RANDOM_PORT</code>/<code>DEFINED_PORT</code>, the client and the server run on <strong>two different threads</strong>: a <code>@Transactional</code> test will <em>not</em> roll back what the server has written (lesson 46). Clean up data manually (<code>TRUNCATE</code>, <code>@Sql</code>) and do not rely on the test transaction.'),
        h3('RestTestClient (new in Spring Framework 7)'),
        p('<code>RestTestClient</code> is a fluent test client (carrying on the style of <code>WebTestClient</code>) that <strong>works for MVC applications</strong>, both without a server (running on top of MockMvc) and against a real server.'),
        code(J`
@SpringBootTest                                                       // MOCK: no server
@AutoConfigureRestTestClient                                          // Boot 4: injects a RestTestClient running on MockMvc underneath
@Import(TestcontainersConfig.class)
class ItemApiTest {

    @Autowired RestTestClient client;

    @Test
    void createsAndReadsItem() {
        client.post().uri("/api/items")
                .header("Authorization", "Bearer librarian")                 // fake token (see section 6)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new CreateItemRequest("Clean Code", "Robert Martin", 14))
                .exchange()
                .expectStatus().isCreated()
                .expectHeader().exists("Location")
                .expectBody()
                .jsonPath("$.title").isEqualTo("Clean Code");
    }

    @Test
    void anonymousCannotCreate() {
        client.post().uri("/api/items").contentType(MediaType.APPLICATION_JSON)
                .body(new CreateItemRequest("X", "Y", 7))
                .exchange()
                .expectStatus().isUnauthorized();
    }
}
`, { title: 'ItemApiTest.java' }),
        code(J`
// Alternative: use a real server on a random port
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
class ItemApiServerTest { @Autowired RestTestClient client; … }       // the client automatically points at the server that was just started

// Build it yourself, no Boot needed
RestTestClient client = RestTestClient.bindToController(new ItemController(itemService)).build();
RestTestClient remote = RestTestClient.bindToServer().baseUrl("http://localhost:8080").build();
`),
        ul([
          '<code>@AutoConfigureRestTestClient</code> lives in <code>org.springframework.boot.resttestclient.autoconfigure</code> (module <code>spring-boot-resttestclient</code>). <code>@AutoConfigureWebTestClient</code> is the equivalent for <code>WebTestClient</code> (WebFlux, lesson 53). <strong>In Boot 4, <code>@SpringBootTest</code> no longer provides <code>MockMvc</code>/test clients automatically</strong>: you must add the matching <code>@AutoConfigure…</code> annotations.',
          'Ways to create one: <code>bindToController</code>, <code>bindToApplicationContext</code>, <code>bindToRouterFunction</code>, <code>bindToServer</code>; it offers <code>expectStatus()</code>, <code>expectHeader()</code>, <code>expectBody()</code>, <code>jsonPath</code>, <code>returnResult()</code>, <code>expectAll</code> (soft assertions); an AssertJ flavor is available via <code>RestTestClientResponse</code>. Check the exact method names against the Spring Framework 7.1 Javadoc.',
          '<strong>API versioning</strong> (lesson 35): the test client needs an <code>ApiVersionInserter</code> configured to attach the version header; for tests that build directly on the application context, the server side uses the real configuration.',
          '<code>TestRestTemplate</code> moved packages in Boot 4 (<code>org.springframework.boot.resttestclient.TestRestTemplate</code>) and needs its own configuration; new code should prefer <code>RestTestClient</code>.',
        ]),

        h('5. @MockitoBean and @MockitoSpyBean'),
        note('In Boot 4, <code>@MockBean</code> and <code>@SpyBean</code> have been removed: use Spring Framework\'s <code>@MockitoBean</code> / <code>@MockitoSpyBean</code> (package <code>org.springframework.test.context.bean.override.mockito</code>; let your IDE suggest the import).'),
        code(J`
@WebMvcTest(LoanController.class)
class LoanControllerTest {

    @MockitoBean LoanService loans;                      // replacement mock (or created fresh if there is no such bean)
    @MockitoSpyBean Clock clock;                         // wraps the real bean to observe / partially override it

    @Test
    void borrowDelegatesToService() {
        given(loans.borrow(any(), any())).willReturn(sampleLoan());
        …
        then(loans).should().borrow(memberId, itemId);
    }
}
`),
        ul([
          'It can be placed on a <strong>field</strong> (any access level), on a <strong>constructor parameter</strong> of the test class, or at the <strong>class level</strong> (<code>@MockitoBean(types = {A.class, B.class})</code>); placing it inside a <code>@Configuration</code> class is not supported.',
          '<code>@MockitoBean</code>: replaces the bean of the same type/name with a mock (creating a new one if there is no such bean); <code>@MockitoSpyBean</code>: wraps an <em>existing</em> bean (there must be exactly one candidate). Both turn non-singleton beans into singletons.',
          '<strong>A <code>@Cacheable</code> method makes stubbing harder</strong>: the call may go through the cache proxy. Unwrap the proxy with <code>AopTestUtils.getUltimateTargetObject(...)</code> or use a fake cache (<code>NoOpCacheManager</code>) in tests.',
          '<strong>Performance impact:</strong> every different combination of <code>@MockitoBean</code> creates a <em>new Spring context</em> (section 7). Do not scatter different mocks across every test class.',
        ]),

        h('6. Testing security, errors, and validation'),
        code(J`
// Fake token for whole-application tests: replace the JwtDecoder so Keycloak is not needed
@TestConfiguration(proxyBeanMethods = false)
class FakeJwtConfig {
    @Bean
    JwtDecoder jwtDecoder() {
        return token -> switch (token) {
            case "librarian" -> jwt("binh-sub", "ROLE_LIBRARIAN");
            case "member"    -> jwt("an-sub", "ROLE_MEMBER");
            default -> throw new BadJwtException("invalid token");
        };
    }

    private static Jwt jwt(String subject, String role) {
        return Jwt.withTokenValue("t").header("alg", "none").subject(subject)
                .claim("realm_access", Map.of("roles", List.of(role.replace("ROLE_", ""))))
                .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(300)).build();
    }
}
`),
        table(['What to test', 'How', 'Expected'], [
          ['Anonymous user', 'Send no <code>Authorization</code> header', '401 + <code>application/problem+json</code>'],
          ['Wrong role', 'A <code>member</code> token calls <code>/api/reports/**</code>', '403'],
          ['<strong>Cross-resource access</strong> (BOLA, lesson 47)', 'Member A reads member B\'s loan', '403/404 depending on the chosen policy'],
          ['Validation', 'A body that violates the constraints', '400 + a list of <code>errors</code>'],
          ['Business errors', 'Borrow an item that is already on loan', '409 Problem Details'],
          ['API version', 'Send <code>API-Version: 1.0</code> / <code>1.1</code> / missing / unknown', 'Different content; unknown → 400'],
          ['500 errors', 'A service throws an unexpected <code>RuntimeException</code>', 'A generic Problem Details response that does <strong>not</strong> leak a stack trace'],
        ]),
        warn('<strong>Positive tests ("an authorized person gets in") are not enough.</strong> A missed security rule still passes every positive test. Every rule needs a <em>negative</em> test ("an unauthorized person is blocked"), plus a test proving that new, undeclared paths are <code>denyAll</code> (lesson 47).'),

        h('7. The context cache and test suite speed'),
        p('Starting a Spring context takes a few seconds. Spring <strong>caches contexts</strong> across test classes: classes with the same "configuration key" share one already-started context.'),
        ul([
          'The key depends on: the configuration classes, <code>@ActiveProfiles</code>, <code>@TestPropertySource</code>/<code>properties</code>, the <code>@MockitoBean</code>/<code>@MockitoSpyBean</code> in use, <code>@Import</code>, <code>@DynamicPropertySource</code>…',
          '<strong>Every different combination is a new context.</strong> 30 test classes each with a different set of <code>@MockitoBean</code> = 30 startups. Group tests that need the same mocks into the same class/base class, or use test slices.',
          '<strong>Avoid <code>@DirtiesContext</code></strong> (it evicts the context from the cache): it forces every following class to start up again. Use it only when you really change state that cannot be cleaned up.',
          'Share one <code>TestcontainersConfig</code> (lesson 46) via <code>@Import</code> so the whole suite has just one PostgreSQL and few distinct contexts.',
          'Temporary configuration for one test: <code>@SpringBootTest(properties = "…")</code>, <code>@TestPropertySource</code>, <code>@DynamicPropertySource</code> (lesson 46), or <code>TestPropertyValues</code>; <code>@TestConfiguration</code> adds beans for tests (a nested one is used <em>in addition to</em> the main configuration, while a nested <code>@Configuration</code> class <em>replaces</em> it).',
        ]),
        code(J`
# See how many times a context is started: enable the context cache log in src/test/resources/application.yml
logging:
  level:
    org.springframework.test.context.cache: DEBUG
`, { lang: 'yaml' }),

        h('8. Habits for durable tests'),
        ul([
          '<strong>Test observable behavior</strong> (what HTTP returns, what the DB records, which events are published), not implementation details.',
          '<strong>Clear test data:</strong> use builders/factories (<code>ItemFixtures.aBook()</code>); each test creates the data it needs; do not depend on data left behind by other tests.',
          '<strong>Deterministic:</strong> a fixed <code>Clock</code>, seeded ids/randomness, no <code>Thread.sleep</code>: use Awaitility for asynchronous code (lesson 55).',
          '<strong>Flaky tests</strong> must be fixed immediately or quarantined: they destroy trust in the whole suite. Common causes: execution order, time, asynchrony, shared data, fixed ports.',
          '<strong>Capture logs in tests</strong> with <code>OutputCaptureExtension</code> when you need to verify an important log message: <code>void test(CapturedOutput output) { … assertThat(output).contains("…"); }</code>.',
          '<strong>Coverage (JaCoCo)</strong> shows which areas are untested; <strong>mutation testing</strong> (PIT) checks whether tests really catch bugs (changing <code>&gt;</code> to <code>&gt;=</code> and the tests still pass means the tests are weak).',
          'Naming: <code>*Test</code> (unit/slice, run in the <code>test</code> phase) and <code>*IT</code> (integration, <code>verify</code> phase with Failsafe, lesson 28).',
        ]),
      ],
      summary: [
        'Choose the narrowest test that proves what you need: unit → slice (<code>@WebMvcTest</code>, <code>@DataJpaTest</code>…) → <code>@SpringBootTest</code>.',
        'Boot 4: per-technology test starters; slices in <code>org.springframework.boot.&lt;tech&gt;.test.autoconfigure</code>; <code>@SpringBootTest</code> no longer provides MockMvc/clients automatically: add <code>@AutoConfigureMockMvc</code>/<code>@AutoConfigureRestTestClient</code>.',
        '<code>MockMvcTester</code> and <code>RestTestClient</code> for web tests; <code>@MockitoBean</code>/<code>@MockitoSpyBean</code> replace <code>@MockBean</code>/<code>@SpyBean</code>.',
        'Every security rule needs a negative test; test BOLA; Problem Details; validation; never leak stack traces.',
        'Spring contexts are cached by configuration: avoid <code>@DirtiesContext</code> and scattering different mocks; keep tests deterministic, with self-contained data, and not flaky.',
      ],
      exercises: [
        { title: '@WebMvcTest for ItemController', desc: 'Write slice tests that check: 200 + JSON, 404 Problem Details, 400 with a list of <code>errors</code>, and 401 for an anonymous POST. Use <code>@MockitoBean</code> for the service and <code>@Import</code> the security configuration and the advice.', hint: 'If a bean is missing, read the "No qualifying bean" error: add <code>@MockitoBean</code> or <code>@Import</code> the right class.' },
        { title: 'End-to-end RestTestClient', desc: 'Write a <code>@SpringBootTest</code> + <code>@AutoConfigureRestTestClient</code> + Testcontainers PostgreSQL test that runs the flow: create an item → create a member → borrow → check for 409 when borrowing again → return. Use <code>FakeJwtConfig</code> for tokens.', hint: 'Clean up data between tests with <code>TRUNCATE</code>.' },
        { title: 'A security test suite', desc: 'Build a "who may do what" table from <code>SecurityConfig</code>, then write a parameterized test (<code>@ParameterizedTest</code>) for each cell: (role × path × method) → expected status. Add a BOLA test.', hint: 'Use <code>@MethodSource</code> to generate the combinations.' },
        { title: 'Counting contexts', desc: 'Enable logging for <code>org.springframework.test.context.cache</code> and count how many times a context is started in your test suite. Consolidate the <code>@MockitoBean</code> declarations to reduce the number of contexts and measure the suite time before/after.', hint: 'Look for "Storing ApplicationContext" in the log; each line is a new context.' },
      ],
      quiz: [
        { q: 'In Spring Boot 4, what replaces <code>@MockBean</code>?', options: ['<code>@SpyBean</code>', '<code>@MockitoBean</code> (and <code>@MockitoSpyBean</code>)', '<code>@Mock</code>', '<code>@InjectMocks</code>'], answer: 1, explain: '<code>@MockBean</code>/<code>@SpyBean</code> have been removed; use the Spring Framework annotations.' },
        { q: 'Why does scattering different <code>@MockitoBean</code> declarations across many test classes slow the test suite down?', options: ['Mocks are very slow', 'Every different combination creates a new Spring context (it cannot be reused from the cache)', 'Mockito runs sequentially', 'Because Docker is missing'], answer: 1, explain: 'The context cache key includes the set of overridden beans.' },
        { q: 'With <code>@SpringBootTest(webEnvironment = RANDOM_PORT)</code>, does a <code>@Transactional</code> test roll back the data the server wrote?', options: ['Yes', 'No: the client and the server run on two different threads', 'Only when readOnly', 'Only with H2'], answer: 1, explain: 'You must clean up the data manually.' },
        { q: 'Why do you need negative tests for security?', options: ['To raise coverage', 'A misconfiguration (opening something by mistake) still passes every positive test; only negative tests prove that access is blocked', 'Because Spring requires it', 'To run faster'], answer: 1, explain: 'Security is "deny by default": you must prove that what should be blocked really is blocked.' },
      ],
    },

    /* ───────────────────────── LESSON 60 ───────────────────────── */
    60: {
      time: '130 min', level: 'Advanced',
      goals: [
        'Understand why integration tests between services tend to break, and how contract testing solves it',
        'Distinguish consumer-driven from provider-driven contracts; know Pact and Spring Cloud Contract',
        'Write a contract test for IsbnLookup (consumer) and verify the provider side with Pact JUnit 5',
        'Build an integration testing strategy: Testcontainers, WireMock, integration environments, and how it compares with the test pyramid',
      ],
      blocks: [
        h('1. The problem: testing communication between services'),
        p('Library API calls isbn-service (lesson 51) and receives events from Kafka (lesson 55). You have tested your side with <em>mocks/WireMock</em> that you wrote yourself. The problem: <strong>a mock may not match the real thing</strong>. Isbn-service renames the field <code>bookTitle</code> to <code>title</code>, your tests stay green (because the mock is stale), and production breaks.'),
        table(['Testing approach', 'Pros', 'Cons'], [
          ['<strong>Hand-written mocks</strong>', 'Fast, simple', 'May drift from the real service without anyone noticing'],
          ['<strong>End-to-end tests</strong> with every real service', 'Catches the drift', 'Slow, brittle, hard to debug, requires everything to be deployed; one broken service turns everything red'],
          ['<strong>Contract testing</strong>', 'Catches contract drift, fast, each service runs independently', 'Needs discipline and tooling; checks only the <em>interface</em>, not end-to-end business behavior'],
        ]),

        h('2. Contract testing'),
        p('A <strong>contract</strong> is an agreement on how two services communicate: which request gets which response. Contract testing ensures that <em>both sides follow the same contract</em>, with each side tested <strong>independently</strong>:'),
        code(J`
 CONSUMER (Library API)                         CONTRACT                         PROVIDER (isbn-service)
 ───────────────────────                  ────────────────────                  ──────────────────────
 Test: "when I GET /books/9780132350884   pact / contract file                   Test: replay each interaction
 I expect to receive {isbn13, bookTitle}"  ───►  (JSON describing the    ───►     in the contract against the REAL provider
 runs against a MOCK SERVER generated           interactions)                     and check that the responses match
 from the contract
        ↓ green                                                                              ↓ green
   consumer conforms to the contract                                                provider conforms to the contract
        └───────────── both green ⇒ they can communicate with each other ───────────────┘
`, { lang: 'text' }),
        ul([
          '<strong>Consumer-driven:</strong> the <em>users</em> of the API describe what they <strong>actually need</strong>; the provider must make sure not to break it. This prevents the provider from accidentally removing a field someone is using.',
          '<strong>Provider-driven:</strong> the provider publishes the contract; consumers verify that they conform to it.',
          'A contract only checks the <strong>shape of the interface</strong> (paths, methods, fields, types, status), not the provider\'s business logic. Write <em>a few</em> representative contracts (success, not found), not hundreds.',
          'A contract should reflect the consumer\'s <strong>real needs</strong>: constrain only the fields the consumer uses, so the provider can still add new fields (backward compatibility, lesson 35).',
        ]),
        table(['', 'Pact', 'Spring Cloud Contract'], [
          ['Main direction', 'Consumer-driven: the consumer generates the contract from its tests', 'Provider-driven and consumer-driven: contracts written in Groovy/YAML on the provider side'],
          ['Languages', 'Many (JVM, JS, Go, .NET…): good for polyglot systems', 'The Spring/JVM ecosystem'],
          ['Sharing contracts', 'Pact files or a <strong>Pact Broker</strong> (with "can I deploy?")', 'A stub jar (Maven) containing WireMock stubs generated from the contracts'],
          ['Suits', 'Many independent teams/languages', 'Spring teams wanting deep integration with Maven/Gradle'],
        ]),
        note('<strong>Check compatibility with Spring Boot 4</strong> for the Pact JVM and Spring Cloud Contract versions you plan to use (the documentation pages I read did not state Boot 4/Spring Cloud 2025.x support clearly): see the Spring Cloud release page and the Pact release notes. The rest of this lesson uses Pact JUnit 5 because it depends only on JUnit and HTTP, and is only loosely tied to Spring versions.'),

        h('3. Pact: the consumer side (Library API)'),
        code(J`
<dependency>
  <groupId>au.com.dius.pact.consumer</groupId>
  <artifactId>junit5</artifactId>                         <!-- version: look it up on Maven Central -->
  <scope>test</scope>
</dependency>
`, { lang: 'xml' }),
        code(J`
@PactConsumerTest
@PactTestFor(providerName = "isbn-service")                       // the provider this contract targets
class IsbnLookupPactTest {

    @Pact(provider = "isbn-service", consumer = "library-api")
    V4Pact findExistingBook(PactDslWithProvider builder) {
        return builder
                .given("book 9780132350884 exists")                  // the provider "state" that must be prepared during verification
                .uponReceiving("lookup of a valid ISBN")
                    .path("/books/9780132350884").method("GET")
                .willRespondWith()
                    .status(200)
                    .headers(Map.of("Content-Type", "application/json"))
                    .body(newJsonBody(b -> {
                        b.stringType("isbn13", "9780132350884");        // the consumer constrains only the fields it USES
                        b.stringType("bookTitle", "Clean Code");
                    }).build())
                .toPact(V4Pact.class);
    }

    @Test
    void parsesBookMetadata(MockServer mockServer) {                  // mock server generated from the contract, random port
        var lookup = new IsbnLookup(RestClient.builder().baseUrl(mockServer.getUrl()));

        var metadata = lookup.find("9780132350884");

        assertThat(metadata).hasValueSatisfying(m -> assertThat(m.title()).isEqualTo("Clean Code"));
    }
}
`, { title: 'IsbnLookupPactTest.java' }),
        ul([
          'Running this test writes a <strong>pact file</strong> (JSON) to <code>target/pacts</code> (Maven; for Gradle it is <code>build/pacts</code>): that is the contract.',
          '<code>stringType(…)</code> only requires "is a string" (the sample value is only what the mock server returns), and does not force the provider to return exactly that value: this avoids brittle contracts.',
          'Use <code>given("…")</code> to describe the <em>state</em> the provider must be in (the book exists): the provider sets up that state during verification.',
          'This test verifies that <strong>your client code</strong> (<code>IsbnLookup</code>) parses the response correctly according to the contract.',
        ]),
        h3('The provider side (isbn-service)'),
        code(J`
<dependency>
  <groupId>au.com.dius.pact.provider</groupId>
  <artifactId>junit5</artifactId>
  <scope>test</scope>
</dependency>
`, { lang: 'xml' }),
        code(J`
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)      // starts the REAL provider
@Provider("isbn-service")
@PactFolder("pacts")                                                              // where the pact files live (or @PactBroker)
class IsbnServiceContractTest {

    @LocalServerPort int port;
    @Autowired BookRepository books;

    @BeforeEach
    void before(PactVerificationContext context) {
        context.setTarget(new HttpTestTarget("localhost", port));                // point at the running provider
    }

    @State("book 9780132350884 exists")                                           // prepare exactly the state the contract requires
    void bookExists() {
        books.save(new Book("9780132350884", "Clean Code", List.of("Robert C. Martin"), 464));
    }

    @TestTemplate
    @ExtendWith(PactVerificationInvocationContextProvider.class)
    void verifyPact(PactVerificationContext context) {
        context.verifyInteraction();                                              // replay each interaction in the contract
    }
}
`, { title: 'IsbnServiceContractTest.java (provider)' }),
        ul([
          'The provider <strong>replays</strong> each request in the pact file against the real service and compares the responses. If the provider renames <code>bookTitle</code> to <code>title</code>, the provider test <strong>goes red immediately</strong>, before deployment.',
          'Pact with Maven: use a recent enough Surefire and pass <code>pact.rootDir</code> through <code>systemPropertyVariables</code> (because Maven runs tests in a separate JVM); share pact files between the two repositories with a <strong>Pact Broker</strong> (or an artifact repository), setting consumer/provider versions and branch labels.',
          '<strong>"Can I deploy?"</strong> (Pact Broker): before deploying, ask the broker whether this version has been verified against every counterpart in the target environment.',
          '<strong>Kafka/RabbitMQ messages</strong> can have contracts too (Pact message pacts, Spring Cloud Contract messaging): the shape of <code>LoanEvent</code> is a contract between Library API and notification-service.',
        ]),
        h3('Spring Cloud Contract (for reference)'),
        code(J`
# Provider: the contract lives in src/test/resources/contracts/shouldReturnBook.yml  (or the Groovy DSL)
request:
  method: GET
  url: /books/9780132350884
response:
  status: 200
  headers:
    Content-Type: application/json
  body:
    isbn13: "9780132350884"
    bookTitle: "Clean Code"
`, { lang: 'yaml' }),
        ul([
          'The <code>spring-cloud-contract-maven-plugin</code> plugin (with <code>baseClassForTests</code>) <strong>generates tests for the provider</strong> from the contract; the tests are red until the provider satisfies the contract.',
          'When green, the plugin installs a <strong>stub jar</strong> (WireMock stubs). The consumer uses <code>@AutoConfigureStubRunner(ids = "com.example:isbn-service:+:stubs:6565", stubsMode = LOCAL)</code> to run the stub as a fake server that the provider has already verified.',
          'The plugin version in older examples may be outdated: use the version managed by the Spring Cloud release train that is compatible with your Boot version.',
        ]),

        h('4. An integration testing strategy for Library'),
        table(['Relationship', 'Primary testing', 'Additional'], [
          ['Library API ↔ PostgreSQL', '<code>@DataJpaTest</code> + Testcontainers (lesson 46)', 'Migration tests; constraint tests; an N+1 guard'],
          ['Library API ↔ Redis', 'Testcontainers Redis, cache behavior tests', '—'],
          ['Library API ↔ isbn-service (HTTP)', '<strong>Contract test (Pact)</strong> + WireMock for failures/timeouts/retries (lessons 51–52)', 'A few smoke tests against the real service in an integration environment'],
          ['Library API ↔ Kafka ↔ notification-service', '<strong>Contract for <code>LoanEvent</code></strong> + Testcontainers Kafka + Awaitility (lesson 55)', 'Idempotent consumer and DLT tests'],
          ['Library API ↔ Keycloak', 'Tests with a fake <code>JwtDecoder</code> (lesson 59); a few real tests through Testcontainers Keycloak', 'Testing the realm import configuration'],
          ['The whole system', 'Very few end-to-end <strong>smoke tests</strong> (docker compose) for the most important flows', 'Run after deployment in the staging environment'],
        ]),
        ul([
          '<strong>Each kind of test has its own role:</strong> contract test = <em>the interface is right</em>; WireMock = <em>behavior on failure</em>; Testcontainers = <em>real infrastructure</em>; end-to-end = <em>everything wired together works</em>. None replaces another.',
          '<strong>Keep e2e tests very few</strong> and focused on the most valuable journeys (log in → borrow → return); each e2e test carries a large maintenance cost.',
          '<strong>An integration/staging environment</strong> is always needed, but it is where you find <em>configuration/deployment</em> problems, not logic bugs: logic bugs must be caught much earlier.',
          '<strong>Data and time:</strong> each test is self-contained in its data, with a fixed <code>Clock</code>; no dependency on execution order or shared data.',
          '<strong>CI:</strong> run unit/slice tests on every commit; integration/contract tests on every PR; e2e on the main branch or after deployment (lesson 66). Report the duration of each group so you can tell when the suite is getting slower.',
        ]),
        tip('How to tell you are missing contract tests: <strong>every time another team changes their API you only find out after production breaks</strong>, or you are afraid to change your API because you do not know who uses which field. A contract turns "hoping nobody uses it" into "knowing exactly who uses what".'),
      ],
      summary: [
        'Hand-written mocks can drift from reality; end-to-end tests are slow and brittle; contract testing verifies the interface between services independently and quickly.',
        'Consumer-driven: the consumer describes what it actually uses; the provider replays the contract against the real service to verify it.',
        'Pact JUnit 5: <code>@Pact</code> + <code>@PactTestFor</code> (consumer); <code>@Provider</code> + <code>@State</code> + <code>PactVerificationContext</code> (provider); Pact Broker and "can I deploy?".',
        'Spring Cloud Contract: YAML/Groovy contracts generate tests for the provider and stubs for the consumer; check Boot 4 compatibility before using it.',
        'Strategy: each kind of test does its own job; few e2e tests; staging catches configuration/deployment issues.',
      ],
      exercises: [
        { title: 'Pact for IsbnLookup', desc: 'Write <code>IsbnLookupPactTest</code> with two interactions: the book exists (200) and does not exist (404). Run it and read the pact file generated in <code>target/pacts</code>.', hint: 'Use a separate <code>given("…")</code> for each state.' },
        { title: 'Provider verification', desc: 'In a mock isbn-service, write <code>IsbnServiceContractTest</code> that reads the pact file (copy it to <code>pacts/</code>), sets up the <code>@State</code>, and verifies. Then deliberately rename <code>bookTitle</code> to <code>title</code> in the provider and watch the test go red.', hint: 'This is exactly the benefit: the bug is caught in the provider\'s build, before deployment.' },
        { title: 'A contract for LoanEvent', desc: 'Write a contract (a Pact message or a shared JSON schema test using <code>JacksonTester</code> on both sides) that defines the shape of <code>LoanEvent</code> between Library API and notification-service. Show that adding a new field does not break it, and renaming a field does.', hint: 'The backward-compatibility rules in lesson 35 apply to messages too.' },
        { title: 'Design a test strategy', desc: 'Build a "relationship × test type" table for your own system (as in section 4), stating for each cell: which test, where it runs (dev machine/PR/main branch/staging), and how long it takes. Point out the weak spots and a plan to close them.', hint: 'Add up the CI time of each group; goal: PR feedback in under 10 minutes.' },
      ],
      quiz: [
        { q: 'What is the main benefit of contract testing compared with hand-written mocks?', options: ['It runs slower but is accurate', 'It detects when a provider changes its interface in a way that breaks a consumer, without running the whole system', 'It lets you drop unit tests', 'It replaces monitoring'], answer: 1, explain: 'Both sides verify the contract independently, so the mock can no longer drift from reality.' },
        { q: 'In a consumer-driven contract, who decides the content of the contract?', options: ['The provider entirely', 'The consumer: it describes what it actually uses', 'The Pact Broker', 'The network administrator'], answer: 1, explain: 'The provider then knows exactly which parts it must not break.' },
        { q: 'Why should you use <code>stringType</code> instead of a fixed value in a Pact contract?', options: ['Because it is faster', 'It constrains only the type/shape and does not force the provider to return one specific value: the contract is less brittle', 'Because it is mandatory', 'To encrypt the data'], answer: 1, explain: 'A contract should describe the required shape, not sample data.' },
        { q: 'Can contract tests replace end-to-end tests?', options: ['Yes, completely', 'No: they check the interface, not business behavior across the whole system; you still need a few e2e smoke tests', 'Only when using Kafka', 'Only when using REST'], answer: 1, explain: 'Each kind of test has its own job; they complement each other.' },
      ],
    },

  });
})();

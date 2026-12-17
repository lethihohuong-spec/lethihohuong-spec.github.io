(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 51 ───────────────────────── */
    51: {
      time: '140 min', level: 'Advanced',
      goals: [
        'Call other HTTP services with RestClient; handle errors, timeouts, headers, and interceptors correctly',
        'Define declarative clients with HTTP Service Clients (@HttpExchange) and register them with @ImportHttpServices',
        'Design a client class that wraps an external service (anti-corruption layer) instead of letting external DTOs leak into your code',
        'Understand the SSRF risk when calling user-supplied URLs and how to prevent it',
        'Test a client without needing the real service',
      ],
      blocks: [
        h('1. Why do we need an HTTP client, and which one should we pick?'),
        p('Almost every real system calls other services: ISBN lookups, payments, sending SMS, internal services owned by other teams. Spring Framework 7 gives you four options:'),
        table(['Tool', 'Style', 'Use when'], [
          ['<strong>RestClient</strong>', 'Synchronous (blocking), fluent API', '<strong>The default choice</strong> for Spring MVC applications; works well with virtual threads (lesson 58)'],
          ['<strong>HTTP Service Clients</strong>', 'Declared as interfaces, run on top of RestClient (or WebClient)', 'You want code as short as writing a controller; many endpoints'],
          ['<code>WebClient</code>', 'Reactive (non-blocking)', 'WebFlux applications (lesson 53)'],
          ['<code>RestTemplate</code>', 'Synchronous, legacy API', 'Only when maintaining old code: the Spring 7 docs mark it as deprecated, so prefer <code>RestClient</code>'],
        ]),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-restclient</artifactId>             <!-- Boot 4: RestClient (and RestTemplate) -->
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-restclient-test</artifactId>        <!-- companion test starter -->
  <scope>test</scope>
</dependency>
`, { lang: 'xml' }),
        note('The <code>spring-boot-starter-webmvc</code> starter usually already pulls <code>RestClient</code> onto the classpath. In Boot 4, the HTTP client auto-configuration lives in separate modules (<code>spring-boot-restclient</code>, <code>spring-boot-http-client</code>…); if <code>RestClient.Builder</code> is not injected, add the starter above.'),

        h('2. RestClient'),
        h3('Creating a client'),
        code(J`
@Service
class IsbnClient {

    private final RestClient restClient;

    IsbnClient(RestClient.Builder builder) {                        // Boot pre-configures the Builder (JSON, request factory…)
        this.restClient = builder
                .baseUrl("https://isbn.example.com/api")
                .defaultHeader("Accept", "application/json")
                .build();                                             // RestClient is thread-safe: create it once, reuse it
    }
}
`),
        ul([
          'The <code>RestClient.Builder</code> provided by Boot is a <em>prototype</em> bean that already has the JSON converter (Jackson 3, lesson 36) and a suitable request factory attached. You can call <code>builder.clone()</code> or declare a <code>RestClientCustomizer</code> to customize it application-wide.',
          'Without Boot: <code>RestClient.create()</code> or <code>RestClient.builder()…build()</code>; in that case you handle all configuration yourself.',
          'Boot picks the HTTP library in this order: Apache HttpClient, Jetty HttpClient, Reactor Netty, the JDK <code>java.net.http.HttpClient</code>, then <code>HttpURLConnection</code>.',
        ]),
        h3('Calling and reading the result'),
        code(J`
// GET, map JSON → record
IsbnInfo info = restClient.get()
        .uri("/books/{isbn}", isbn)
        .retrieve()
        .body(IsbnInfo.class);

// List (generic types need ParameterizedTypeReference)
List<IsbnInfo> list = restClient.get().uri("/books?author={a}", author)
        .retrieve()
        .body(new ParameterizedTypeReference<List<IsbnInfo>>() { });

// When you need status/headers
ResponseEntity<IsbnInfo> entity = restClient.get().uri("/books/{isbn}", isbn)
        .retrieve().toEntity(IsbnInfo.class);

// POST with a body
ResponseEntity<Void> created = restClient.post().uri("/reviews")
        .contentType(MediaType.APPLICATION_JSON)
        .body(new ReviewRequest(isbn, 5, "Really great"))
        .retrieve()
        .toBodilessEntity();
`),
        h3('Error handling'),
        p('By default, <code>retrieve()</code> throws an exception (a subclass of <code>RestClientException</code>) on 4xx/5xx. Use <code>onStatus</code> to convert it into your own exception, or to treat "not found" as a value:'),
        code(J`
Optional<IsbnInfo> find(String isbn) {
    try {
        return Optional.ofNullable(restClient.get().uri("/books/{isbn}", isbn)
                .retrieve()
                .onStatus(status -> status.value() == 404, (request, response) -> { })   // 404 is not an error: leave body = null
                .body(IsbnInfo.class));
    } catch (RestClientResponseException ex) {                                              // remaining 4xx/5xx
        throw new ExternalServiceException("ISBN service returned " + ex.getStatusCode(), ex);
    } catch (ResourceAccessException ex) {                                                  // timeout, cannot connect
        throw new ExternalServiceException("Cannot call ISBN service", ex);
    }
}
`),
        warn('<code>exchange(...)</code> gives you full control over the response but <strong>bypasses status handlers</strong>, and you must read/close the response carefully yourself. Use it only when <code>retrieve()</code> is not enough.'),

        h('3. Timeouts — a must-set'),
        warn('Many request factories have no default timeout, which means <strong>waiting forever</strong>. One hung external service will hang your thread, then exhaust the pool, then freeze the entire application (especially dangerous with chained calls). <strong>Always set a connect timeout and a read timeout.</strong>'),
        code(J`
spring:
  http:
    clients:                                  # applies to EVERY HTTP client configured by Boot
      connect-timeout: 2s
      read-timeout: 5s
      redirects: dont-follow                  # safe default: do not follow redirects automatically
`, { lang: 'yaml' }),
        code(J`
@Bean
RestClientCustomizer restClientTimeouts(ClientHttpRequestFactoryBuilder<?> factories) { … }       // or use HttpClientSettings (below)

// Build it yourself with HttpClientSettings (Boot 4)
HttpClientSettings settings = HttpClientSettings.defaults()
        .withConnectTimeout(Duration.ofSeconds(2))
        .withReadTimeout(Duration.ofSeconds(5));
ClientHttpRequestFactory factory = ClientHttpRequestFactoryBuilder.detect().build(settings);
RestClient client = builder.baseUrl("https://isbn.example.com").requestFactory(factory).build();
`),
        note('The class names and packages of the HTTP client configuration live in the <code>spring-boot-http-client</code> module and change between Boot versions: let your IDE suggest the imports and cross-check the "HTTP Clients" section of the Boot 4.2 docs. The safest approach is to use <em>properties</em> as shown above. Every HTTP Service Client group can also override its own timeouts (section 5).'),
        table(['Timeout', 'Meaning', 'Suggestion'], [
          ['Connect', 'Maximum time to establish a connection', '1–3 seconds'],
          ['Read', 'Maximum time to wait for response data', 'Follow the service\'s SLA, usually 2–10 seconds'],
          ['Total (deadline)', 'Deadline for the whole operation (including retries)', 'Smaller than your caller\'s timeout (lesson 52)'],
        ]),

        h('4. A client class that wraps the external service'),
        p('Do not scatter <code>restClient.get()…</code> all over the application. Gather it into <strong>one client class</strong> whose interface speaks <em>your</em> language; the external DTOs and errors stop there (anti-corruption layer):'),
        code(J`
// The external service's DTO: lives in the client's package, never exposed outside
record IsbnInfoDto(String isbn13, String bookTitle, List<String> writers, Integer pages) { }

// YOUR model
public record BookMetadata(String isbn, String title, List<String> authors, int pageCount) { }

@Component
public class IsbnLookup {
    private final RestClient restClient;
    IsbnLookup(RestClient.Builder builder, @Value("§{library.isbn.base-url}") String baseUrl) {
        this.restClient = builder.baseUrl(baseUrl)
                .requestInterceptor(new RequestIdPropagation())             // forward X-Request-Id (below)
                .build();
    }

    public Optional<BookMetadata> find(String isbn) {
        IsbnInfoDto dto = …;                                                // call as in section 2
        return Optional.ofNullable(dto).map(d ->
                new BookMetadata(d.isbn13(), d.bookTitle(), List.copyOf(d.writers()), d.pages() == null ? 0 : d.pages()));
    }
}

class RequestIdPropagation implements ClientHttpRequestInterceptor {
    @Override
    public ClientHttpResponse intercept(HttpRequest request, byte[] body, ClientHttpRequestExecution execution) throws IOException {
        String id = MDC.get("requestId");                                    // from the filter in lesson 37
        if (id != null) request.getHeaders().set("X-Request-Id", id);        // trace one request across multiple services
        return execution.execute(request, body);
    }
}
`, { title: 'Anti-corruption layer' }),
        ul([
          'When the external service changes its format, you fix <strong>one place</strong>.',
          'Name errors after your own business domain (<code>ExternalServiceException</code>) and map them to HTTP in <code>@RestControllerAdvice</code> (<code>502 Bad Gateway</code>/<code>503</code>/<code>504</code>, lessons 27, 34).',
          'Secrets (API keys) come from configuration/a secret store (lesson 32) and are attached with <code>defaultHeader</code> or an interceptor; <strong>never log</strong> the <code>Authorization</code> header.',
          'Data from an external service is <strong>untrusted</strong>: check for null, limit its size, and never insert it verbatim into SQL/HTML.',
        ]),

        h('5. HTTP Service Clients: declarative clients via interfaces'),
        p('Instead of repeating <code>restClient.get().uri(…).retrieve().body(…)</code>, you <em>declare</em> endpoints like an inverted controller; Spring generates the implementation:'),
        code(J`
@HttpExchange("/books")
public interface IsbnApi {

    @GetExchange("/{isbn}")
    IsbnInfoDto byIsbn(@PathVariable String isbn);

    @GetExchange
    List<IsbnInfoDto> byAuthor(@RequestParam("author") String author);

    @PostExchange("/{isbn}/reviews")
    void addReview(@PathVariable String isbn, @RequestBody ReviewRequest review);

    @GetExchange(url = "/{isbn}", version = "1.1")             // client-side API versioning (lesson 35)
    IsbnInfoDto byIsbnV11(@PathVariable String isbn);
}
`),
        p('In Boot 4 you register them with <code>@ImportHttpServices</code> by <em>group</em>, then configure the URL and timeouts through properties:'),
        code(J`
@SpringBootApplication
@ImportHttpServices(group = "isbn", basePackages = "com.example.library.isbn")        // scan @HttpExchange interfaces in the package
class LibraryApplication { … }
`),
        code(J`
spring:
  http:
    serviceclient:
      isbn:                                    # group name
        base-url: https://isbn.example.com/api
        connect-timeout: 2s                    # overrides the shared spring.http.clients.* values
        read-timeout: 4s
`, { lang: 'yaml' }),
        code(J`
// Per-group customization (e.g. add a header to every call)
@Bean
RestClientHttpServiceGroupConfigurer groupConfigurer() {
    return groups -> groups.forEachClient((group, clientBuilder) ->
            clientBuilder.defaultHeader("X-Client", "library-api/" + group.name()));
}

// Manual approach (without @ImportHttpServices), works on every Spring 6.1+ version
IsbnApi api = HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(restClient))
        .build()
        .createClient(IsbnApi.class);
`),
        note('This feature is still relatively new: the properties (<code>spring.http.serviceclient.&lt;group&gt;.*</code>), the group configurer class names, and the other options of <code>@ImportHttpServices</code> (such as listing specific interfaces) should be checked against the "HTTP Service Clients" section of the Spring Framework 7 / Boot 4.2 docs. Spring Security 7 adds <strong>OAuth2 support for HTTP Service Clients</strong> (automatically attaching access tokens, including a type-level <code>@ClientRegistrationId</code>), which is very useful for calling other services with Client Credentials (lesson 48).'),
        table(['', 'RestClient directly', 'HTTP Service Client'], [
          ['Code length', 'A lot of boilerplate', 'Very short: just declare an interface'],
          ['Fine-grained control (per-endpoint error handling, dynamic headers)', 'Full control', 'More limited; handle errors via shared configuration or by wrapping'],
          ['Best for', 'Few endpoints, special logic', 'Many conventional REST-style endpoints'],
        ]),
        tip('You can combine both: use an HTTP Service Client for the calls, then wrap it in an <code>IsbnLookup</code> class as in section 4 to map DTOs, catch errors, and apply retry (lesson 52).'),

        h('6. Beware of SSRF'),
        p('<strong>SSRF (Server-Side Request Forgery)</strong>: an attacker makes <em>your server</em> call an internal address (<code>http://localhost:8081/admin</code>, the cloud metadata endpoint <code>http://169.254.169.254/…</code>, the internal network) by supplying a URL they control. The risk appears whenever you have features like "download an image from a URL", "webhooks", or "link preview".'),
        ul([
          'Use an <strong>allow-list</strong> of destination domains/IPs instead of a deny-list.',
          'Allow only <code>https</code>; <strong>do not follow redirects automatically</strong> (<code>redirects: dont-follow</code>) because a redirect can lead into the internal network.',
          'Resolve DNS and then verify the destination IP is not in a private/loopback/link-local range; watch out for DNS rebinding.',
          'Spring Boot 4.1 adds an <strong>address filter</strong> for HTTP clients (<code>InetAddressFilter</code>, for example <code>InetAddressFilter.externalAddresses()</code> passed into <code>HttpClientSettings</code>) to block internal addresses at the client layer: see the docs to configure it.',
          'Never return the target URL\'s raw response to the user.',
        ]),

        h('7. Testing the client'),
        code(J`
@Test
void returnsEmptyWhenIsbnNotFound() {
    var builder = RestClient.builder().baseUrl("https://isbn.test");
    MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    server.expect(requestTo("https://isbn.test/books/0000"))
          .andRespond(withStatus(HttpStatus.NOT_FOUND));

    var lookup = new IsbnLookup(builder);

    assertThat(lookup.find("0000")).isEmpty();
    server.verify();
}

@Test
void mapsServerErrorToExternalServiceException() {
    …
    server.expect(requestTo("https://isbn.test/books/9780132350884"))
          .andRespond(withServerError());
    assertThatThrownBy(() -> lookup.find("9780132350884")).isInstanceOf(ExternalServiceException.class);
}
`),
        ul([
          '<code>MockRestServiceServer</code> replaces the HTTP layer in memory: fast, no port/network needed.',
          'To test <strong>real behavior</strong> (timeouts, slow responses, dropped connections, multiple retries) use <strong>WireMock</strong> or <strong>MockWebServer</strong>, which run a real HTTP server on a random port, or Testcontainers (lesson 46).',
          'Test the <em>error paths</em> too: 404, 500, timeout, malformed JSON: that is when your client is truly put to the test.',
        ]),
      ],
      summary: [
        'RestClient is the default choice (RestTemplate is deprecated); HTTP Service Clients declare endpoints as interfaces.',
        '<strong>Always set timeouts</strong> (connect + read); Boot configures them globally with <code>spring.http.clients.*</code> and per group with <code>spring.http.serviceclient.&lt;group&gt;.*</code>.',
        'Wrap the external service in a client class (anti-corruption layer): map DTOs, name errors after your business domain, forward <code>X-Request-Id</code>.',
        'SSRF: allow-list destinations, do not follow redirects, check IPs; Boot 4.1 has <code>InetAddressFilter</code>.',
        'Test with <code>MockRestServiceServer</code> and WireMock, including the error paths.',
      ],
      exercises: [
        { title: 'IsbnLookup', desc: 'Build a fake service (a small Spring Boot app or WireMock) that returns ISBN info. Write <code>IsbnLookup</code> with <code>RestClient</code>, with timeouts, turning 404 into <code>Optional.empty()</code> and other errors into <code>ExternalServiceException</code>.', hint: 'Give the fake service a slow endpoint (<code>Thread.sleep</code>) to try out the read timeout.' },
        { title: 'Try the timeout', desc: 'Run <em>without</em> setting a timeout, make the fake service hang for 60 seconds, and watch your thread get stuck. Then set <code>read-timeout: 2s</code> and confirm you get a <code>ResourceAccessException</code> after 2 seconds.', hint: 'Use <code>jcmd &lt;pid&gt; Thread.print</code> to see the thread waiting on I/O.' },
        { title: 'Switch to an HTTP Service Client', desc: 'Declare an <code>IsbnApi</code> interface with <code>@GetExchange</code> and register it with <code>@ImportHttpServices(group = "isbn", …)</code> + the <code>spring.http.serviceclient.isbn.base-url</code> property. Keep the <code>IsbnLookup</code> wrapper class.', hint: 'If a property differs from the current docs, cross-check the "HTTP Service Clients" section of Boot 4.2.' },
        { title: 'Forward the requestId', desc: 'Add an interceptor that forwards <code>X-Request-Id</code> to the external service. Confirm that the logs of both services carry the same ID for the same incoming request.', hint: 'Read <code>MDC</code> in the interceptor (lesson 37); remember that MDC is bound to the thread.' },
      ],
      quiz: [
        { q: 'Why must you always set a timeout on an HTTP client?', options: ['To run faster', 'A hung external service will hang your thread and can exhaust the pool, bringing down the whole application', 'Spring requires it', 'To enable HTTPS'], answer: 1, explain: 'Many factories have no timeout by default; one slow dependency should not break the entire system.' },
        { q: 'What is the main benefit of a wrapper class (anti-corruption layer) around an external service?', options: ['It runs faster', 'External DTOs and errors do not spread into your code; a change only needs to be fixed in one place', 'It removes the need for timeouts', 'It retries automatically'], answer: 1, explain: 'You translate into your own model at the boundary.' },
        { q: 'What is the most effective SSRF defense when letting users enter a URL?', options: ['Block a few keywords such as "localhost"', 'Allow-list destinations, do not follow redirects, check the IP after DNS resolution', 'Just use HTTPS', 'Nothing needs to be done'], answer: 1, explain: 'Deny-lists are easy to bypass; restricting the destinations is the foundation.' },
        { q: 'How does an HTTP Service Client differ from using RestClient directly?', options: ['It uses a different protocol', 'Endpoints are declared as an interface and Spring generates the implementation (running on RestClient)', 'It is for WebFlux only', 'It does not support timeouts'], answer: 1, explain: 'It cuts repetitive code; it still relies on RestClient (or WebClient) underneath.' },
      ],
    },

    /* ───────────────────────── LESSON 52 ───────────────────────── */
    52: {
      time: '120 min', level: 'Advanced',
      goals: [
        'Understand why transient failures must be designed for, and what must NOT be retried',
        'Use @Retryable, @ConcurrencyLimit, @EnableResilientMethods, and RetryTemplate from Spring Framework 7',
        'Apply backoff + jitter; recognize retry storms and retry amplification across layers',
        'Combine timeout, retry, bulkhead, circuit breaker, and fallback into a consistent strategy',
        'Test retry behavior',
      ],
      blocks: [
        h('1. Every network call can fail'),
        p('Networks drop packets, services restart, databases fail over their primary node, overloaded servers return 503. Most of these failures are <strong>transient</strong>: trying again a few hundred milliseconds later usually succeeds. <strong>Resilience</strong> means designing the system to keep working, or to degrade in a controlled way, instead of collapsing in a cascade.'),
        table(['Technique', 'Solves', 'Notes'], [
          ['<strong>Timeout</strong>', 'Not waiting forever', 'The foundation; without timeouts the other techniques are meaningless (lesson 51)'],
          ['<strong>Retry</strong> (+ backoff, jitter)', 'Transient failures', 'Only for <em>idempotent</em> operations; must be bounded'],
          ['<strong>Bulkhead / concurrency limit</strong>', 'One slow dependency swallowing all threads', '<code>@ConcurrencyLimit</code>, <code>Semaphore</code>'],
          ['<strong>Circuit breaker</strong>', 'Prolonged service failure: stop calling so it can recover', 'Not in Spring core: Resilience4j'],
          ['<strong>Fallback</strong>', 'Return a substitute value on failure', 'Stale cached data, default values, degraded features'],
          ['<strong>Rate limit</strong>', 'Protecting yourself/the dependency', 'Lessons 44, 49'],
        ]),

        h('2. Retry: when it is OK and when it is not'),
        table(['OK to retry', 'Do NOT retry'], [
          ['Timeouts, dropped connections, <code>502/503/504</code>, <code>429</code> (respect <code>Retry-After</code>)', 'Any other <code>4xx</code>: a bad request stays bad when retried (400, 401, 403, 404, 422…)'],
          ['<strong>Idempotent</strong> operations: <code>GET</code>, <code>PUT</code>, <code>DELETE</code> (lesson 27)', 'Non-idempotent <code>POST</code> (creating an order, payments) unless there is an <strong>Idempotency-Key</strong>'],
          ['Optimistic-lock conflicts on short operations (lesson 41)', 'Business errors (out of stock, limit exceeded)'],
        ]),
        warn('<strong>Retrying a non-idempotent operation is the fastest way to charge someone twice.</strong> If <code>POST /payments</code> times out, you <em>do not know</em> whether the server processed it. Only retry if the receiving side supports an <code>Idempotency-Key</code> (resending the same key returns the previous result).'),

        h('3. Spring Framework 7: resilience in the core'),
        p('Spring Framework 7 brings <code>@Retryable</code> and <code>@ConcurrencyLimit</code> into <strong>the framework itself</strong>, so the separate <em>spring-retry</em> library is no longer needed (Spring Boot 4 dropped version management for spring-retry). Enable them with <code>@EnableResilientMethods</code>:'),
        code(J`
@Configuration
@EnableResilientMethods                       // activates @Retryable and @ConcurrencyLimit processing (via proxies, lesson 22)
class ResilienceConfig { }

@Component
class IsbnLookup {

    @Retryable(includes = ExternalServiceUnavailableException.class,     // only retry this kind of error (transient)
               maxRetries = 3,                                           // 1 initial attempt + up to 3 retries = 4 calls
               delay = 200, multiplier = 2, maxDelay = 2000,             // exponential backoff: 200ms, 400ms, 800ms… capped at 2s
               jitter = 100)                                             // add random ±100ms to avoid synchronization
    public Optional<BookMetadata> find(String isbn) { … }

    @ConcurrencyLimit(10)                                                // at most 10 CONCURRENT calls into this method
    public byte[] downloadCover(String isbn) { … }
}
`),
        table(['<code>@Retryable</code> attribute', 'Meaning'], [
          ['<code>includes</code> / <code>excludes</code>', 'Exception types that may / may not be retried (default: every exception)'],
          ['<code>maxRetries</code>', 'Number of <em>re</em>tries (default 3); total calls = 1 + maxRetries'],
          ['<code>delay</code>', 'Wait between attempts (milliseconds; default 1 second)'],
          ['<code>multiplier</code>, <code>maxDelay</code>', 'Backoff multiplier and the cap on the wait time'],
          ['<code>jitter</code>', 'Random amount added/subtracted from each wait'],
          ['<code>predicate</code>', 'Custom condition based on the exception (<code>MethodRetryPredicate</code>)'],
        ]),
        ul([
          '<code>@ConcurrencyLimit(1)</code> is a simple "mutual exclusion lock"; <code>@ConcurrencyLimit(10)</code> is a bulkhead that allows 10 simultaneous calls, and the 11th call <strong>waits</strong>.',
          'For reactive return types (<code>Mono</code>/<code>Flux</code>), <code>@Retryable</code> attaches the retry to the Reactor pipeline instead of blocking a thread.',
          'Spring publishes a <code>MethodRetryEvent</code> for each exception: use it to log/count retries in metrics (check the class name and package in the Javadoc).',
          'The packages of the annotations and core classes (<code>RetryTemplate</code>, <code>RetryPolicy</code>…) can be suggested by your IDE; cross-check them against the Spring Framework 7 Javadoc.',
        ]),
        h3('Ordering between retry and other annotations'),
        table(['Combination', 'Result'], [
          ['<code>@Retryable</code> + <code>@Transactional</code>', 'Retry <strong>wraps</strong> the transaction: <em>each attempt is a new transaction</em> (exactly what lesson 41 needs for optimistic-lock conflicts)'],
          ['<code>@Retryable</code> + <code>@Cacheable</code>', 'Retry wraps the cache'],
          ['<code>@Async</code> + <code>@Retryable</code>', '<code>@Async</code> wraps: all attempts run on the same asynchronous thread'],
        ]),
        note('The order between advices can be adjusted with <code>@EnableResilientMethods(order = …)</code> (and <code>@EnableAsync(order = …)</code>). When you see odd behavior, check the proxy order; the cause is often self-invocation (lessons 22, 41): <code>this.find()</code> within the same bean bypasses <code>@Retryable</code>.'),
        h3('Programmatic instead of annotations: RetryTemplate'),
        code(J`
var policy = RetryPolicy.builder()
        .includes(ExternalServiceUnavailableException.class)
        .maxRetries(4)
        .delay(Duration.ofMillis(100))
        .multiplier(2)
        .maxDelay(Duration.ofSeconds(1))
        .jitter(Duration.ofMillis(10))
        .build();

var retryTemplate = new RetryTemplate(policy);          // new RetryTemplate() uses defaults: 3 retries, 1 second wait

BookMetadata metadata = retryTemplate.execute(() -> isbnApi.byIsbn(isbn));
// invoke(...) rethrows the original exception; execute(...) throws a RetryException containing every failure
`),
        tip('Use <code>@Retryable</code> when the rule is simple and can be attached to a method. Use <code>RetryTemplate</code> when you need to retry <em>a block</em> of code, change the policy dynamically, or retry outside a Spring-managed bean.'),

        h('4. Backoff, jitter, and retry storms'),
        code(J`
No backoff: 1000 clients fail together at t=0 → all retry together at t=1s, 2s, 3s … → the service that just recovered gets knocked down again.
Exponential backoff + jitter: retries are spread out over time, giving the service "room to breathe".
`, { lang: 'text' }),
        warn('<strong>Retry amplification across layers:</strong> if A calls B calls C, and each layer retries 3 times, one failure at C can generate 4 × 4 × 4 = 64 calls to C. Retry at <strong>only one layer</strong> (usually the one closest to the failure, or the outermost), set a total <em>budget</em>, and always have an <strong>overall deadline</strong> smaller than your caller\'s timeout.'),
        ul([
          '<strong>Respect <code>Retry-After</code></strong> when the target service sends it (429/503).',
          '<strong>Bound it tightly:</strong> 2–4 retries are enough; unlimited retries just hide incidents.',
          '<strong>Log/metric</strong> every retry: a sudden spike in the retry rate is an early signal of an incident.',
          '<strong>Coordinate timeouts:</strong> the total time of all attempts + waits must not exceed the timeout of the client calling you, otherwise the client has already left while you are still retrying (wasted resources).',
        ]),

        h('5. Circuit breaker and fallback'),
        p('A <strong>circuit breaker</strong> tracks the error rate: when it exceeds a threshold it "opens the circuit" and <em>rejects calls immediately</em> (without waiting for a timeout) for a period of time, then slowly tries again (<em>half-open</em>). It protects both sides: you do not hang threads, and the failing service gets time to recover.'),
        code(J`
CLOSED (normal) ──error rate over threshold──► OPEN (reject immediately, return error/fallback)
       ▲                                           │ wait time elapsed
       └────── success ──── HALF-OPEN (let a few trial calls through) ◄┘
                                       │ failure → back to OPEN
`, { lang: 'text' }),
        note('Spring Framework 7 core <strong>does not have</strong> a circuit breaker. A popular choice is <strong>Resilience4j</strong> (via Spring Cloud CircuitBreaker or used directly). Check their documentation against Boot 4 before using it. For small applications, timeout + bounded retry + bulkhead is often enough.'),
        code(J`
public BookMetadata metadataOrFallback(String isbn) {
    try {
        return isbnLookup.find(isbn).orElseGet(() -> BookMetadata.unknown(isbn));
    } catch (ExternalServiceException ex) {
        log.warn("ISBN service failed, using minimal data for {}", isbn, ex);
        return BookMetadata.unknown(isbn);                    // controlled degradation: the document can still be created, just without metadata
    }
}
`),
        ul([
          '<strong>A fallback must make business sense</strong>: stale cached data, a default value, a hidden feature; never silently return wrong data.',
          'Decide <strong>"what happens on failure?"</strong> for each dependency <em>before</em> writing code: it is a product decision, not a technical one.',
          'Distinguish <em>essential</em> dependencies (without them you cannot serve: fail fast) from <em>optional</em> ones (nice to have: degrade).',
        ]),

        h('6. Testing retry'),
        code(J`
@Test
void retriesTransientFailuresThenSucceeds() {
    // WireMock: the first two calls return 503, the third returns 200
    stubFor(get("/books/9780132350884").inScenario("flaky").whenScenarioStateIs(STARTED)
            .willReturn(serverError()).willSetStateTo("second"));
    stubFor(get("/books/9780132350884").inScenario("flaky").whenScenarioStateIs("second")
            .willReturn(serverError()).willSetStateTo("third"));
    stubFor(get("/books/9780132350884").inScenario("flaky").whenScenarioStateIs("third")
            .willReturn(okJson("{\"isbn13\":\"9780132350884\",\"bookTitle\":\"Clean Code\"}")));

    assertThat(isbnLookup.find("9780132350884")).isPresent();
    verify(3, getRequestedFor(urlEqualTo("/books/9780132350884")));           // exactly 3 calls
}

@Test
void doesNotRetryClientErrors() {
    stubFor(get("/books/bad").willReturn(badRequest()));
    assertThatThrownBy(() -> isbnLookup.find("bad")).isInstanceOf(ExternalServiceException.class);
    verify(1, getRequestedFor(urlEqualTo("/books/bad")));                      // 4xx: only 1 call
}
`),
        tip('Set a small <code>delay</code> in the test configuration (via a placeholder in <code>@Retryable</code> or a property) so tests run fast. Test three scenarios: a transient failure then success, a persistent failure (exactly the right number of attempts before failing), and a failure that must not be retried.'),
      ],
      summary: [
        'Timeouts are the foundation; retry only for transient failures and idempotent operations; <code>POST</code> needs an <code>Idempotency-Key</code>.',
        'Spring 7: <code>@EnableResilientMethods</code>, <code>@Retryable</code> (<code>maxRetries</code>, <code>delay</code>, <code>multiplier</code>, <code>jitter</code>, <code>includes</code>), <code>@ConcurrencyLimit</code>, <code>RetryTemplate</code>; retry wraps the transaction.',
        'Exponential backoff + jitter to avoid retry storms; retry at one layer, with an overall deadline.',
        'Circuit breakers are not in the core (use Resilience4j); a fallback must make business sense.',
        'Test the exact number of calls: success after a transient failure, failure once attempts are exhausted, no retry on 4xx.',
      ],
      exercises: [
        { title: 'Conditional retry', desc: 'Add <code>@EnableResilientMethods</code> and <code>@Retryable</code> to <code>IsbnLookup.find</code> for transient errors only (<code>ExternalServiceUnavailableException</code>). Prove it with WireMock: 503 → retried; 400 → not retried.', hint: 'Classify exceptions right in the client layer: 5xx/timeout → <code>Unavailable</code>, 4xx → a different error.' },
        { title: 'Count the calls exactly', desc: 'With <code>maxRetries = 3</code> and a service that always fails, count the requests reaching the fake service and the total time. Compare against the delay × multiplier formula.', hint: 'Total calls = 1 + 3 = 4; time ≈ 200 + 400 + 800 ms (plus/minus jitter).' },
        { title: 'Bulkhead', desc: 'Use <code>@ConcurrencyLimit(3)</code> on a slow method (500 ms). Run 20 virtual threads calling it at once, measure the total time, and explain the result (calls queue up).', hint: 'Time ≈ ⌈20/3⌉ × 500 ms. Compare with no limit.' },
        { title: 'Retry amplification', desc: 'Simulate three services A → B → C, each layer retrying 3 times, with C always failing. Count the calls reaching C. Then fix it so only one layer retries and measure again.', hint: 'Goal: see 64 calls before the fix.' },
      ],
      quiz: [
        { q: 'Why should you not automatically retry <code>POST /payments</code>?', options: ['POST is slow', 'It may have already been processed before the timeout, so retrying could charge twice unless there is an Idempotency-Key', 'POST cannot technically be retried', 'Spring forbids it'], answer: 1, explain: 'A timeout does not tell you whether the server processed the request; a non-idempotent operation needs a deduplication key.' },
        { q: 'With <code>@Retryable(maxRetries = 3)</code>, what is the maximum total number of times the method is called?', options: ['3', '4', '2', '1'], answer: 1, explain: '1 initial attempt + up to 3 retries.' },
        { q: 'What problem does jitter help avoid?', options: ['Compile errors', 'Many clients retrying at the same time (a retry storm) and knocking down a service that just recovered', 'Memory leaks', 'CORS errors'], answer: 1, explain: 'Randomness spreads the retries out over time.' },
        { q: '<code>@Retryable</code> combined with <code>@Transactional</code>: does each attempt get its own transaction?', options: ['No, they share a single transaction', 'Yes, because retry wraps the transaction so each attempt opens a new one', 'Depends on the DB configuration', 'Only when readOnly'], answer: 1, explain: 'This behavior is what retrying optimistic-lock conflicts requires.' },
      ],
    },

    /* ───────────────────────── LESSON 53 ───────────────────────── */
    53: {
      time: '120 min', level: 'Advanced',
      goals: [
        'Understand the reactive model: Reactive Streams, Mono/Flux, backpressure, and why "non-blocking" matters',
        'Write WebFlux controllers and use WebClient for parallel calls',
        'Recognize the pitfalls: blocking the event loop, losing context, hard debugging',
        'Decide whether you need WebFlux compared with Spring MVC + virtual threads',
      ],
      blocks: [
        h('1. What is reactive, and why does it exist'),
        p('The familiar model (Spring MVC): <strong>one thread per request</strong>; while waiting for the database or HTTP, that thread <em>sits idle</em>. With tens of thousands of concurrent connections, you need tens of thousands of threads. <strong>Reactive / non-blocking</strong> solves this by using <em>few threads</em> (roughly the number of CPU cores) running an <em>event loop</em>: while an I/O operation is pending, the thread is given other work and comes back when the data is ready.'),
        code(J`
MVC (blocking)                        WebFlux (non-blocking)
request ─► thread 1 ─ DB… wait …─►    request ─► thread A ─ send DB query ─► (free, picks up other work)
request ─► thread 2 ─ HTTP… wait …─►                     ◄─ result ready → thread B continues processing
(N waiting requests = N threads held) (N waiting requests = still only a few threads)
`, { lang: 'text' }),
        ul([
          '<strong>Reactive Streams</strong> is the standard for asynchronous data streams with <strong>backpressure</strong>: the receiver tells the sender how much it can handle, avoiding being "flooded".',
          'Spring\'s library is <strong>Project Reactor</strong>: <code>Mono&lt;T&gt;</code> = 0 or 1 element (a future result), <code>Flux&lt;T&gt;</code> = 0 to N elements (a stream).',
          'Reactive <strong>does not make your application faster</strong>: it lets you serve many concurrent connections with fewer threads and less memory.',
        ]),

        h('2. Mono and Flux'),
        code(J`
Mono<String> one = Mono.just("An");
Flux<Integer> many = Flux.range(1, 5);

Flux<String> names = Flux.just("an", "binh", "chi")
        .map(String::toUpperCase)                       // transform each element
        .filter(n -> n.length() > 2)
        .flatMap(this::loadProfileAsync)                // for each element, call an async operation that returns a Mono
        .timeout(Duration.ofSeconds(2))
        .onErrorResume(ex -> Flux.empty());             // on error, substitute an empty stream

Mono<Pair> both = Mono.zip(userMono, ordersMono, Pair::new);        // runs in PARALLEL, combines results when both finish
`),
        warn('<strong>Nothing happens until you subscribe.</strong> A Mono/Flux only <em>describes</em> a pipeline; it runs when someone calls <code>subscribe</code>. In WebFlux, the framework subscribes for you when you return a Mono/Flux from a controller. If you call a method that returns a <code>Mono</code> and ignore the result, it <strong>never runs</strong>.'),
        table(['Operator', 'Meaning', 'Familiar equivalent'], [
          ['<code>map</code>', 'Synchronously transform each element', '<code>Stream.map</code>'],
          ['<code>flatMap</code>', 'Each element → a Mono/Flux, merging the results (order not preserved)', '<code>CompletableFuture.thenCompose</code>'],
          ['<code>filter</code>, <code>take</code>, <code>buffer</code>', 'Filter, limit, group', 'Stream'],
          ['<code>zip</code>', 'Combine results from multiple sources running in parallel', '<code>thenCombine</code>'],
          ['<code>onErrorResume</code>, <code>onErrorReturn</code>', 'Substitute on error', '<code>exceptionally</code>'],
          ['<code>timeout</code>, <code>retryWhen</code>', 'Limit time, conditional retry', 'Lesson 52'],
        ]),

        h('3. WebFlux controllers and WebClient'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-webflux</artifactId>          <!-- non-blocking server (Reactor Netty by default) + WebClient -->
</dependency>
`, { lang: 'xml' }),
        code(J`
@RestController
@RequestMapping("/api/dashboard")
class DashboardController {

    private final WebClient isbnClient;
    private final WebClient reviewsClient;

    DashboardController(WebClient.Builder builder) {
        this.isbnClient = builder.baseUrl("https://isbn.example.com").build();
        this.reviewsClient = builder.baseUrl("https://reviews.example.com").build();
    }

    @GetMapping("/{isbn}")
    Mono<Dashboard> dashboard(@PathVariable String isbn) {
        Mono<BookInfo> book = isbnClient.get().uri("/books/{isbn}", isbn)
                .retrieve().bodyToMono(BookInfo.class)
                .timeout(Duration.ofSeconds(2));

        Mono<List<Review>> reviews = reviewsClient.get().uri("/books/{isbn}/reviews", isbn)
                .retrieve().bodyToFlux(Review.class).collectList()
                .timeout(Duration.ofSeconds(2))
                .onErrorReturn(List.of());                                  // reviews failed: still show the book info

        return Mono.zip(book, reviews, Dashboard::new);                     // the two calls run in PARALLEL
    }

    @GetMapping(value = "/ticker", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    Flux<String> ticker() {                                                 // continuous data stream (SSE, lesson 54)
        return Flux.interval(Duration.ofSeconds(1)).map(i -> "tick " + i);
    }
}
`, { title: 'Two parallel calls without managing threads' }),
        ul([
          'WebFlux controllers use the same annotations as MVC (<code>@GetMapping</code>, <code>@RequestBody</code>…), differing only in the return type (<code>Mono</code>/<code>Flux</code>). There are also lambda-style <em>functional endpoints</em> (<code>RouterFunction</code>).',
          '<code>WebClient</code> is a non-blocking client. The HTTP library is chosen automatically in this order: Reactor Netty, Jetty, Apache HttpClient, JDK. Starters: <code>spring-boot-starter-webflux</code> (already includes Reactor Netty) and <code>spring-boot-starter-webclient</code> (WebClient in a non-WebFlux application).',
          '<code>WebClient</code> also needs timeouts, like any client (lesson 51). You can use <code>WebClient</code> in a Spring MVC application and <code>.block()</code> at the boundary, but in that case consider <code>RestClient</code> instead.',
        ]),

        h('4. Reactive pitfalls'),
        table(['Pitfall', 'Consequence', 'How to handle it'], [
          ['<strong>Calling blocking APIs</strong> (JDBC, JPA, <code>Thread.sleep</code>, <code>.block()</code>) on the event loop', 'Blocks one of the very few threads: the whole application stalls', 'Use non-blocking libraries (R2DBC, WebClient); if unavoidable, offload to a dedicated pool with <code>publishOn(Schedulers.boundedElastic())</code>'],
          ['Forgetting to <code>subscribe</code> / not returning the Mono', 'The operation never runs', 'Always return the Mono/Flux to the framework'],
          ['Lost context (MDC, SecurityContext, trace id)', 'Logs lack <code>requestId</code>, the user is lost', 'Use Reactor Context and Micrometer\'s context-propagation library; ThreadLocal-based MDC does not follow along'],
          ['Meaningless stack traces', 'Hard to debug', '<code>checkpoint()</code>, <code>Hooks.onOperatorDebug()</code> (slow) when investigating'],
          ['JPA/Hibernate', 'Blocks and relies on ThreadLocal/lazy loading', 'Do not use JPA with WebFlux; use Spring Data R2DBC or reactive MongoDB'],
          ['Unbounded consumption', 'Out of memory', 'Use backpressure, <code>limitRate</code>, <code>buffer</code>'],
        ]),
        code(J`
// Wrap a BLOCKING operation so it does not clog the event loop
Mono<Report> report = Mono.fromCallable(() -> blockingReportService.generate(id))      // blocking code (JDBC…)
        .subscribeOn(Schedulers.boundedElastic());                                    // runs on the pool meant for blocking work
`),
        code(J`
// Testing with StepVerifier and WebTestClient
StepVerifier.create(service.latest(3))
        .expectNextMatches(item -> item.title().startsWith("A"))
        .expectNextCount(2)
        .verifyComplete();

webTestClient.get().uri("/api/dashboard/9780132350884").exchange()
        .expectStatus().isOk()
        .expectBody().jsonPath("$.book.title").isEqualTo("Clean Code");
`),

        h('5. WebFlux or MVC + virtual threads?'),
        p('Before Java 21, if you needed to serve a huge number of concurrent I/O connections, WebFlux was the only way. <strong>Virtual threads (lessons 19, 58) change the equation</strong>: you still write readable, easy-to-debug synchronous code that is compatible with JPA/JDBC, without being limited by the thread count.'),
        table(['', 'Spring MVC + virtual threads', 'Spring WebFlux'], [
          ['Code style', 'Sequential, familiar', 'Mono/Flux pipelines: steep learning curve'],
          ['Debugging / stack traces', 'Normal', 'Hard'],
          ['JPA, JDBC, blocking libraries', 'Use as usual', 'Must switch to R2DBC or offload to a dedicated pool'],
          ['Data streaming, true backpressure', 'Limited', '<strong>Strong</strong>: Reactive Streams end to end'],
          ['Extremely many concurrent connections with little CPU per connection (gateway, proxy, chat)', 'Good', 'Very good'],
          ['Existing ecosystem (team, libraries)', 'Most applications', 'When the whole stack is already reactive'],
        ]),
        note('Pragmatic advice: <strong>use Spring MVC + virtual threads for new projects</strong>, unless you have a genuine streaming/backpressure need or your stack is already fully reactive (for example an API gateway, or a service reading from multiple reactive sources). Spring\'s guidance on choosing between MVC and WebFlux was written before the virtual-thread era, so keep that in mind when reading it. The two models can coexist in one system (each service makes its own choice).'),
      ],
      summary: [
        'Reactive = few threads, non-blocking, with backpressure; it does not make code faster, it lets you handle many concurrent connections.',
        'Mono (0..1) and Flux (0..N); they run only when subscribed; <code>Mono.zip</code> runs in parallel.',
        'Big pitfalls: calling blocking APIs on the event loop, losing MDC/SecurityContext, hard debugging, poor fit with JPA.',
        'For new projects, prefer MVC + virtual threads; choose WebFlux when you need streaming/backpressure or the stack is already reactive.',
      ],
      exercises: [
        { title: 'Parallel dashboard', desc: 'Build a WebFlux endpoint that calls two fake services (each 500 ms slow) with <code>WebClient</code> and <code>Mono.zip</code>. Show that the total time ≈ 500 ms (not 1000 ms). Make one source fail and use <code>onErrorReturn</code> to degrade.', hint: 'Use WireMock with <code>withFixedDelay(500)</code>.' },
        { title: 'Clog the event loop', desc: 'In a WebFlux handler, add <code>Thread.sleep(2000)</code>. Send 50 concurrent requests and watch latency spike; then fix it with <code>Mono.fromCallable(...).subscribeOn(Schedulers.boundedElastic())</code>.', hint: 'This is the most classic mistake of WebFlux newcomers.' },
        { title: 'Do the same job with MVC + virtual threads', desc: 'Re-implement the dashboard from exercise 1 with Spring MVC + <code>RestClient</code> + virtual threads (two parallel calls using <code>StructuredTaskScope</code> or <code>CompletableFuture</code>). Compare code length, readability, and performance.', hint: 'Lessons 19–20 cover the parallelization tools. Write your observations in the README.' },
        { title: 'Reactive tests', desc: 'Write a <code>StepVerifier</code> for a service that returns a <code>Flux</code> and a <code>WebTestClient</code> test for the controller. Try a timeout test using <code>StepVerifier.withVirtualTime</code>.', hint: 'Virtual time lets you test timeouts without actually waiting.' },
      ],
      quiz: [
        { q: 'What happens if you call a method that returns a <code>Mono</code> and ignore the result?', options: ['It runs immediately', 'It does not run: a Mono only runs when subscribed', 'It throws an exception', 'It runs on another thread'], answer: 1, explain: 'Mono/Flux describe a pipeline and only execute when subscribed.' },
        { q: 'Why is calling <code>Thread.sleep</code> or JDBC directly in a WebFlux handler dangerous?', options: ['Because it is slightly slower', 'It blocks one of the very few event-loop threads, clogging the whole application', 'Because it does not compile', 'Because a starter is missing'], answer: 1, explain: 'You must use non-blocking libraries or offload blocking work to a dedicated pool.' },
        { q: 'When is WebFlux still a good choice even with virtual threads?', options: ['Always', 'When you need real streaming/backpressure or the entire stack is already reactive', 'When using JPA', 'When you want easier debugging'], answer: 1, explain: 'Virtual threads solve the thread-count problem; end-to-end backpressure remains a strength of reactive.' },
        { q: 'What does <code>Mono.zip(a, b, f)</code> do?', options: ['Runs a then b sequentially', 'Runs a and b in parallel and combines the results when both finish', 'Takes only a', 'Compresses data'], answer: 1, explain: 'The two independent sources are subscribed concurrently.' },
      ],
    },

  });
})();

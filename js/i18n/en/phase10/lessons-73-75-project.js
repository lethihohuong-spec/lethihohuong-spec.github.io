(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 73 ───────────────────────── */
    73: {
      time: '180 min', level: 'Expert',
      goals: [
        'Understand what microservices are, what they cost, and when NOT to use them',
        'Split services by bounded context, understand "database per service" and its consequences for cross-service queries',
        'Know what Spring Cloud for Boot 4 contains, and which parts you do not need once you have Kubernetes',
        'Build an API Gateway (WebMVC/WebFlux) with JWT authentication and rate limiting; centralized configuration; service discovery and client-side load balancing',
        'Call other services safely: HTTP service client, timeout, retry, circuit breaker, bulkhead',
      ],
      blocks: [
        h('1. Microservices: definition and cost'),
        p('According to James Lewis and Martin Fowler (2014): <strong>microservices</strong> is an approach to developing <em>a single application</em> as a suite of small services, each running in its own process, communicating through lightweight mechanisms (often an HTTP API), built around <em>business capabilities</em> and independently deployable by fully automated processes. The characteristics they list (the section titles of their article, verbatim):'),
        ul([
          'Componentization via Services · Organized around Business Capabilities · Products not Projects',
          'Smart endpoints and dumb pipes · Decentralized Governance · <strong>Decentralized Data Management</strong>',
          'Infrastructure Automation · <strong>Design for failure</strong> · Evolutionary Design',
        ]),
        table(['Benefits', 'Costs (as stated by the authors and the sources in lesson 72)'], [
          ['Deploy and scale each part <em>independently</em>', 'A network call is more expensive than a function call; APIs must be coarser-grained (avoid "chatty" ones); moving behavior across process boundaries is harder'],
          ['Fault isolation, freedom to pick technology per service', '<strong>Every service call can fail</strong> (design for failure): this is a disadvantage compared with a monolith'],
          ['A small team fully owns one service', 'Distributed transactions are "notoriously difficult": you must accept eventual consistency and compensating actions (lesson 74)'],
          ['Easy to refactor inside a service', 'Refactoring <em>across</em> services is much harder than inside a monolith; a wrong boundary is very expensive'],
        ]),
        warn('Recall lesson 72: Fowler ("Monolith First") observes that almost all successful microservice systems started out as a monolith, and that systems built as microservices from scratch often ran into serious trouble; he admits the evidence is thin and that others disagree. <strong>Move to microservices only when you have a specific reason</strong> (independent scaling, separate release cadence, fault isolation, multiple teams) <em>and</em> you already have an operational foundation: CI/CD (lesson 66), containers/Kubernetes (lessons 64–67), observability (lessons 61–62).'),

        h('2. Splitting services and data'),
        ul([
          '<strong>Split by bounded context / business capability</strong> (lesson 71), not by technical layer. The modules from lesson 72 (catalog, members, lending, notification) are candidates; not every module deserves to become its own service.',
          '<strong>Database per Service</strong> (Chris Richardson): each service\'s data is private and accessible only through its API; a service\'s transactions touch only its own database. Three levels for a relational database: <em>private tables</em>, <em>schema per service</em>, <em>database server per service</em>. The first two are the cheapest; schema per service makes ownership clearer.',
          '<strong>You must build guardrails:</strong> give each service its own database user with its own privileges; otherwise developers will be tempted to bypass the API and poke directly into another service\'s tables. (Sharing one database is the "Shared Database" anti-pattern.)',
        ]),
        table(['Consequence of Database per Service', 'Solution (per Richardson)'], [
          ['A business transaction spanning several services is no longer ACID', '<strong>Saga</strong> (lesson 74)'],
          ['A query needs data from several services (a join)', '<strong>API Composition</strong> (one service/gateway calls several services and assembles the result) or <strong>CQRS</strong> (a view updated from events, lesson 74)'],
          ['Managing several kinds of databases', 'Accept the operational complexity; diversify only when there is real benefit'],
        ]),

        h('3. Spring Cloud for Spring Boot 4: a map'),
        warn('<strong>Versions:</strong> the Spring Cloud page on spring.io lists release train <strong>2025.1.x ("Oakwood")</strong> matching Spring Boot <strong>4.0.x, 4.1.x (from 2025.1.2)</strong>; train 2025.0.x ("Northfields", Boot 3.5.x) and 2024.0.x (Boot 3.4.x) have reached end of life. The page title mentions "2026.0.0" but the table has no 2026.0 row, and the documentation of the individual projects (Gateway, Config, Netflix, Commons, Kubernetes, Circuit Breaker) lists version <strong>5.1.0</strong> (Gateway: built on Spring Framework 7, Spring Boot 4). I could <em>not</em> confirm which train contains the 5.1.x modules; the Config quickstart sample in the docs is also inconsistent. <strong>Always use the <code>spring-cloud-dependencies</code> BOM of the correct train according to the table on spring.io</strong> for your Boot version.'),
        code(J`
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.cloud</groupId>
      <artifactId>spring-cloud-dependencies</artifactId>
      <version>§{spring-cloud.version}</version>        <!-- example from the spring.io page: 2025.1.2 -->
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
`, { lang: 'xml' }),
        table(['Component', 'What it does', 'If you already have Kubernetes?'], [
          ['<strong>Spring Cloud Gateway</strong> (<code>…-server-webmvc</code> / <code>…-server-webflux</code>)', 'Single entry point: routing, filtering, authentication, rate limiting', 'Still useful (or use Ingress/Gateway API from lesson 67 if your needs are simple)'],
          ['<strong>Spring Cloud Config</strong>', 'Centralized configuration server (git), <code>{cipher}</code> encryption', 'Usually <em>replaced by</em> ConfigMap/Secret + <code>configtree</code> (lesson 67)'],
          ['<strong>Eureka</strong> (Spring Cloud Netflix)', 'Service discovery: register/look up instances', 'Usually <em>not needed</em>: Kubernetes Services + DNS already do this'],
          ['<strong>Spring Cloud LoadBalancer</strong> (Commons)', 'Client-side load balancing with <code>DiscoveryClient</code>', 'Usually not needed if you call K8s Services'],
          ['<strong>Circuit Breaker</strong> (Resilience4j)', 'Opens the circuit when the target service fails', 'Still needed at the application layer (K8s does not do it for you)'],
          ['<strong>Spring Cloud Kubernetes</strong>', 'DiscoveryClient/ConfigMap reload based on the K8s API', 'The docs say it is <em>not required</em> to run Boot on K8s'],
        ]),
        note('The Spring Cloud Kubernetes documentation states that it is "not a requirement" for deploying Spring Boot applications to Kubernetes. With Kubernetes, discovery and configuration are usually already provided by the platform; what you mostly need to add is a <strong>gateway</strong> (if needed) and <strong>fault tolerance inside the application</strong>. In the list of Spring Cloud projects I read, I did not see Ribbon, Hystrix, Zuul or Sleuth: those are older components that have been replaced (inferred from their absence, not from an official end-of-support notice I read).'),

        h('4. API Gateway'),
        p('A gateway is the <strong>single entry point</strong> for external clients: it routes to the services behind it, handles authentication/rate limiting at the edge, and hides the internal structure. There are two variants (same group <code>org.springframework.cloud</code>):'),
        table(['Variant', 'Artifact', 'Runs on', 'Disabled with'], [
          ['<strong>Server WebMVC</strong>', '<code>spring-cloud-starter-gateway-server-webmvc</code>', 'Servlet (Tomcat/Jetty), built on WebMvc.fn; <em>fits virtual threads, lesson 58</em>', '<code>spring.cloud.gateway.server.webmvc.enabled=false</code>'],
          ['<strong>Server WebFlux</strong>', '<code>spring-cloud-starter-gateway-server-webflux</code>', 'Netty, reactive; "does not run in a servlet container"', '<code>spring.cloud.gateway.enabled=false</code>'],
        ]),
        ul([
          'The docs use only the new names (<code>…-server-webmvc</code>, <code>…-server-webflux</code>). The old artifact <code>spring-cloud-starter-gateway</code> is not mentioned in the pages I read: if an older project still uses it, check the upgrade guide.',
          '<strong>Choosing a variant:</strong> if your whole system is Spring MVC + virtual threads, the WebMVC gateway keeps the model consistent; WebFlux fits when you are already reactive or need features that exist only there (for example <code>RequestRateLimiter</code> with Redis).',
        ]),
        code(J`
# Gateway WebMVC — YAML routing (the gateway should contain only routing/cross-cutting concerns, NO business logic)
spring:
  application:
    name: api-gateway
  cloud:
    gateway:
      server:
        webmvc:
          routes:
            - id: library-api
              uri: http://library-api:8080            # K8s: the Service name; or lb://library-api when using discovery
              predicates:
                - Path=/api/**
              filters:
                - name: CircuitBreaker
                  args:
                    name: libraryCb
                    fallbackUri: forward:/fallback    # only forward: is supported, per the docs
`, { lang: 'yaml' }),
        code(J`
// The same idea using the Java DSL (a route is a WebMvc.fn RouterFunction) — sample based on the docs
import static org.springframework.cloud.gateway.server.mvc.filter.BeforeFilterFunctions.uri;
import static org.springframework.cloud.gateway.server.mvc.handler.GatewayRouterFunctions.route;
import static org.springframework.cloud.gateway.server.mvc.handler.HandlerFunctions.http;

@Bean
RouterFunction<ServerResponse> libraryRoute() {
    return route("library_route")
            .GET("/api/**", http())
            .before(uri("http://library-api:8080"))        // http(String)/http(URI) deprecated since 4.1.7
            .build();
}
`),
        warn('<strong>The Gateway WebMVC property prefix is inconsistent in the docs</strong>: the pages use <code>spring.cloud.gateway.server.webmvc.routes</code>, <code>spring.cloud.gateway.routes</code> and <code>spring.cloud.gateway.mvc.routes</code> alike. I use <code>server.webmvc</code> (matching the <code>enabled</code> flag) but <em>have not confirmed it is the canonical form</em>; I also did not cross-check the <code>Path=/api/**</code> predicate syntax for WebMVC against the WebMVC predicates page (for example, the verified shorthand form is in the WebFlux version). Run it and check the documentation for the version you use.'),
        h3('Security at the edge'),
        code(J`
// The gateway is a resource server: validate the JWT from Keycloak (lessons 47–48), skip health
@Bean
SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(a -> a
            .requestMatchers("/actuator/health/**").permitAll()
            .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));
    return http.build();
}
`),
        ul([
          'Starters: <code>spring-boot-starter-security</code>, <code>spring-boot-starter-oauth2-resource-server</code> (and <code>spring-boot-starter-oauth2-client</code> if you use TokenRelay). With Security on the classpath, every request must be authenticated by default.',
          '<strong>TokenRelay</strong> (the <code>TokenRelay=</code> filter, or <code>.filter(tokenRelay())</code> in WebMVC): forwards the logged-in user\'s token to the services behind the gateway. The <code>OAuth2AuthorizedClient</code> store is in-memory by default: <em>production must provide its own store</em> (per the docs).',
          '<strong>Rate limiting:</strong> WebMVC uses Bucket4j (requires an <code>AsyncProxyManager&lt;String&gt;</code> bean, returns 429 by default); the limit key is configured through the Java DSL. WebFlux has a Redis-based <code>RequestRateLimiter</code> (<code>replenishRate</code>, <code>burstCapacity</code>, <code>requestedTokens</code>); it <em>cannot be configured with the shorthand syntax</em>, you must use <code>name:</code> + <code>args:</code>; an empty key is rejected by default.',
          '<strong>Defense in depth:</strong> the gateway authenticates, but <em>each service behind it should still check the token/permissions</em> (lesson 47): do not treat the internal network as absolutely safe.',
          'Do not put business logic in the gateway: it easily becomes a "second monolith". The gateway only does routing and cross-cutting concerns (authentication, limits, CORS, correlation id, access logs).',
        ]),
        note('<strong>BFF (Backend For Frontend):</strong> when web and mobile need different data, instead of one bloated shared gateway you can have a thin gateway/service for each type of client, performing API Composition for that client. This is a common architectural pattern, not a feature specific to Spring Cloud.'),

        h('5. Service discovery and load balancing'),
        ul([
          '<strong>On Kubernetes:</strong> each service has a <code>Service</code> with a stable DNS name (<code>http://catalog:8080</code>) and kube-proxy load-balances. The simplest approach: call the Service name, no Eureka needed.',
          '<strong>Outside Kubernetes (VMs, plain Docker):</strong> you need a registry: <strong>Eureka</strong> is the Spring Cloud Netflix choice (the pages I read contain no end-of-support notice; the project still released 5.1.0; its scope is now limited to Eureka discovery), or Consul/…',
        ]),
        code(J`
// Eureka Server (a separate application)  — spring-cloud-starter-netflix-eureka-server
@SpringBootApplication
@EnableEurekaServer
class DiscoveryServerApplication { }
`),
        code(J`
# Eureka Server — application.yml
server:
  port: 8761
eureka:
  instance:
    hostname: localhost
  client:
    registerWithEureka: false
    fetchRegistry: false
    serviceUrl:
      defaultZone: "http://§{eureka.instance.hostname}:§{server.port}/eureka/"

# Eureka Client (each service) — spring-cloud-starter-netflix-eureka-client
spring:
  application:
    name: catalog
eureka:
  client:
    serviceUrl:
      defaultZone: http://localhost:8761/eureka/      # "defaultZone" is case-sensitive, camelCase
`, { lang: 'yaml' }),
        ul([
          '<strong>Boot 4:</strong> the Eureka client\'s HTTP layer needs <code>spring-boot-restclient</code> or <code>spring-boot-webclient</code> on the classpath; Jersey is optional (<code>eureka.client.jersey.enabled=false</code>). <strong>Eureka Server does not support AOT/native image</strong> (lesson 68). If you add Spring Security to the server, disable CSRF for <code>/eureka/**</code>.',
          '<strong>The registry is a system that needs HA:</strong> run several peers; clients keep a local copy so they tolerate the registry being down for a while but may see a stale list.',
          '<code>@EnableDiscoveryClient</code> is no longer required: you only need a <code>DiscoveryClient</code> implementation on the classpath.',
        ]),
        code(J`
// Client-side load balancing: Spring Cloud LoadBalancer (spring-cloud-starter-loadbalancer)
@Configuration
class HttpClientConfig {

    @Bean
    @LoadBalanced                                   // "stores" (the service name) is resolved through DiscoveryClient, round-robin by default
    RestClient.Builder restClientBuilder() {
        return RestClient.builder();
    }
}

@Service
class CatalogGateway {
    private final RestClient rest;
    CatalogGateway(RestClient.Builder builder) { this.rest = builder.baseUrl("http://catalog").build(); }

    BookSummary find(String isbn) {
        return rest.get().uri("/api/books/{isbn}", isbn).retrieve().body(BookSummary.class);
    }
}
`),
        note('According to Commons, <code>RestTemplate</code> is no longer created automatically by auto-configuration; <code>@LoadBalanced</code> applies to <code>RestClient.Builder</code>, <code>RestTemplate</code> and <code>WebClient.Builder</code>. By default LoadBalancer caches the instance list (TTL 35 s, capacity 256 according to the docs).'),

        h('6. Centralized configuration'),
        ul([
          '<strong>Spring Cloud Config Server</strong> (<code>spring-cloud-config-server</code> + <code>@EnableConfigServer</code>, <code>spring.cloud.config.server.git.uri</code>) serves configuration from a git repository. The <strong>client</strong> (<code>spring-cloud-starter-config</code>) imports it with <code>spring.config.import=optional:configserver:http://config:8888</code>; <em>dropping <code>optional:</code> means startup fails if the server cannot be reached</em> (fail-fast). No bootstrap file is needed as before.',
          '<strong>Client retry (from 5.1):</strong> Spring Retry is no longer used; enable <code>spring.cloud.config.retry.enabled=true</code> together with <code>fail-fast=true</code>; defaults are 6 attempts, initial interval 1000 ms, multiplier 1.1.',
          '<strong>Encryption:</strong> the server decrypts values starting with <code>{cipher}</code> before sending them to the client; do not wrap them in quotes in a <code>.properties</code> file. A value that cannot be decrypted appears as <code>invalid.&lt;key&gt;</code> = <code>&lt;n/a&gt;</code>.',
          '<strong>The Config client supports AOT/native</strong> (from 4.0), but <em>refresh scope is not supported in a native image</em>: set <code>spring.cloud.refresh.enabled=false</code>.',
          '<strong>In practice:</strong> on Kubernetes, ConfigMap/Secret + <code>configtree</code> (lesson 67) + GitOps (lesson 66) usually replace Config Server with fewer moving parts to operate. Config Server makes sense when you have no K8s or need configuration from a shared git repository for many applications. I did not read the docs on encryption key management and refresh (<code>@RefreshScope</code>, <code>/actuator/refresh</code>): verify them yourself.',
        ]),

        h('7. Calling other services safely'),
        p('The classic mistake: treating a network call like a function call. Every call can be <em>slow, fail, or never answer</em>. One slow service can bring down the whole chain (thread exhaustion, pool exhaustion). The layers of defense:'),
        table(['Layer', 'Meaning', 'Tools'], [
          ['<strong>Timeout</strong> (mandatory)', 'Always set connect and read timeouts; no timeout = wait forever', 'HTTP client configuration (lessons 49, 58); set it smaller than your caller\'s timeout'],
          ['<strong>Retry</strong>', 'Retry transient failures, with <em>backoff + jitter</em>', '<code>@Retryable</code>, <code>RetryTemplate</code> (Spring Framework 7)'],
          ['<strong>Circuit breaker</strong>', 'After many failures, stop calling for a while (fail-fast) so the target can recover', 'Spring Cloud Circuit Breaker + Resilience4j'],
          ['<strong>Bulkhead</strong>', 'Limit concurrent calls to one target so one slow target cannot swallow all threads', '<code>@ConcurrencyLimit</code> (Spring Framework 7), Resilience4j bulkhead'],
          ['<strong>Fallback</strong>', 'An alternative (cache, default value, friendly message)', 'In the calling code/circuit breaker'],
        ]),
        code(J`
// Spring Framework 7: built-in fault tolerance (no Spring Cloud needed)
@Configuration
@EnableResilientMethods                              // enables @Retryable and @ConcurrencyLimit
class ResilienceConfig { }

@Service
class IsbnLookupClient {

    private final IsbnClient isbnClient;             // HTTP service client (below)
    IsbnLookupClient(IsbnClient isbnClient) { this.isbnClient = isbnClient; }

    @Retryable(includes = ResourceAccessException.class,    // retry network errors only
               maxRetries = 3, delay = 200, jitter = 50, multiplier = 2, maxDelay = 2000)
    @ConcurrencyLimit(20)                                   // at most 20 concurrent calls (bulkhead)
    IsbnInfo lookup(String isbn) {
        return isbnClient.find(isbn);
    }
}
`),
        warn('<strong>Only retry idempotent operations</strong> (GET, PUT, DELETE by design; POST only with an idempotency key, lesson 75). Retrying a non-idempotent operation ("charge money") causes a double effect. Retries can also <em>amplify</em> an incident: 3 service tiers × 3 attempts = 27 calls to the bottom. Retry at <em>one</em> tier and use a circuit breaker to stop retry storms. The attributes of <code>@Retryable</code> and <code>@ConcurrencyLimit</code> above come from a summary of the Spring Framework 7 docs (the page was truncated when I read it): check the attribute names in the Javadoc of your version. <code>RetryTemplate</code> is available in core (<code>retryTemplate.invoke(...)</code> preserves the original exception; <code>execute(...)</code> wraps it in a <code>RetryException</code>).'),
        code(J`
// Declarative HTTP service client (Spring Framework 7): interface + proxy
@HttpExchange("/api/books")
interface CatalogClient {
    @GetExchange("/{isbn}")
    BookSummary find(@PathVariable String isbn);
}

@Configuration
@ImportHttpServices(group = "catalog", types = CatalogClient.class)
class ClientsConfig { }
`),
        code(J`
# Boot configures clients per group; "base-url" is the property I confirmed (check the timeout property names yourself)
spring.http.serviceclient.catalog.base-url=http://catalog:8080
`, { lang: 'properties' }),
        ul([
          'With Spring Cloud, load balancing for the HTTP service client is configured automatically through a configurer when <code>base-url</code> is empty or uses the <code>lb</code> scheme (per a summary of the docs, [details not verified]).',
          '<strong>Circuit breaker</strong>: <code>spring-cloud-starter-circuitbreaker-resilience4j</code> (blocking) or <code>…-reactor-resilience4j</code> (reactive); the API <code>CircuitBreakerFactory.create("catalog").run(supplier, fallback)</code> lives in Commons. The Gateway MVC docs mention the reactor-resilience4j starter for the CircuitBreaker filter, which I find odd for a servlet gateway: I have not confirmed which one MVC actually needs.',
          '<strong>Context propagation:</strong> trace id (Micrometer, lesson 61: the <code>RestClient.Builder</code> configured by Boot attaches it automatically), user token or client-credentials (lessons 47–48), correlation id in logs (lesson 62).',
        ]),
        h('8. Testing and operating microservices'),
        ul([
          '<strong>Contract tests</strong> (Pact, lesson 60) keep consumer and provider from breaking each other without standing up the whole system; <strong>Testcontainers</strong> (lesson 46) for integration tests of each service.',
          '<strong>Light chaos testing:</strong> shut down a service, slow down the network, and see whether timeouts/circuit breakers/fallbacks really work (this phase\'s project has this exercise).',
          '<strong>Observability is a survival requirement</strong> (lessons 61–62): distributed tracing to follow a request across services, RED metrics for each service, logs with traceId.',
          '<strong>API versioning</strong>: do not break running consumers; add optional fields instead of changing meaning; support two versions in parallel during the transition.',
        ]),
      ],
      summary: [
        'Microservices: small, independent services built around business capabilities; the price is distribution cost (network failures, no ACID, operations). Fowler recommends monolith first; split only when there is a specific reason.',
        'Split by bounded context; database per service (with permission guardrails); cross-service queries use API Composition or CQRS; cross-service transactions use Saga.',
        'Spring Cloud for Boot 4 (train 2025.1.x per spring.io; 5.1.x modules): Gateway (WebMVC/WebFlux), Config, Eureka, LoadBalancer, Circuit Breaker; on Kubernetes you usually drop Eureka/Config Server and keep the gateway and fault tolerance.',
        'Gateway: routing + JWT + rate limit + circuit breaker; no business logic; services behind it still check permissions. WebMVC property names are inconsistent in the docs: verify.',
        'Calling services safely: mandatory timeout, retry with backoff/jitter only for idempotent operations, circuit breaker, bulkhead, fallback; HTTP service client + Spring Framework 7\'s <code>@Retryable</code>/<code>@ConcurrencyLimit</code>.',
      ],
      exercises: [
        { title: 'Extract a service', desc: 'Pick a module from lesson 72 (suggestion: notification or isbn-service) and extract it into its own Spring Boot application with its own database/schema and user. The monolith calls it through an HTTP service client with a configurable <code>base-url</code>. Run both with Compose.', hint: 'Keep the data contract stable (IDs instead of objects) to make the move easier.' },
        { title: 'Gateway', desc: 'Build a WebMVC gateway with two routes (library-api, notification), JWT from Keycloak, the <code>/actuator/health</code> route left open, and rate limiting. Verify: a call without a token returns 401; exceeding the limit returns 429.', hint: 'Check the property prefix against the docs for your version; try both the YAML and Java DSL approaches.' },
        { title: 'Timeout, retry, circuit breaker', desc: 'Make the target service slow (sleep 10 s) or fail 50% of the time. Observe the effect of having no timeout; then add a timeout, retry with backoff, a circuit breaker and a bulkhead; measure the number of occupied threads and the user-facing error rate before/after.', hint: 'Use <code>hey</code> or <code>k6</code> to generate load (lessons 63, 64).' },
        { title: 'Retry storm', desc: 'Build a chain A → B → C where each tier retries 3 times; make C fail and count the calls reaching C. Then retry at only one tier and add a circuit breaker; measure again.', hint: 'The number of calls to C multiplies with each tier.' },
        { title: 'Do you need Spring Cloud?', desc: 'For Library on Kubernetes (lesson 67), make a table: which Spring Cloud components you drop (Eureka? Config Server?), which you keep (Gateway? Circuit Breaker?), and why. Write it up as an ADR.', hint: 'Every Spring Cloud component you do not run is one less thing to operate.' },
      ],
      quiz: [
        { q: 'According to Richardson, what is the direct consequence of "Database per Service" for a query that joins across several services?', options: ['Nothing changes', 'You cannot join in the database; you must use API Composition or CQRS (a view updated from events)', 'You must share a single database', 'You must use 2PC'], answer: 1, explain: 'Data is private to each service, so cross-service queries need a different mechanism.' },
        { q: 'Why should you only retry idempotent operations?', options: ['Because it is slow', 'Retrying a non-idempotent operation (for example charging money) can cause a double effect when the earlier attempt actually succeeded', 'Because Spring forbids it', 'Because HTTPS is required'], answer: 1, explain: 'A timeout error does not tell you whether the request was processed or not.' },
        { q: 'On Kubernetes, which Spring Cloud component is usually NOT needed?', options: ['Circuit breaker', 'Eureka (Service + DNS already exist) and usually also Config Server (ConfigMap/Secret already exist)', 'Everything', 'The gateway is never needed'], answer: 1, explain: 'The platform already provides discovery/configuration; fault tolerance inside the application is still needed.' },
        { q: 'Why should services behind the gateway still check permissions even though the gateway has already validated the JWT?', options: ['To be slower', 'Defense in depth: the internal network is not absolutely safe, and the gateway can be bypassed or misconfigured', 'It is not needed', 'Because Keycloak requires it'], answer: 1, explain: 'Each layer should protect itself rather than assume the previous layer did enough.' },
      ],
    },

    /* ───────────────────────── LESSON 74 ───────────────────────── */
    74: {
      time: '200 min', level: 'Expert',
      goals: [
        'Understand why distributed transactions (2PC) are not an option and what Saga solves',
        'Design a Saga using choreography and orchestration for the book-borrowing flow, including compensating actions and "semantic lock"',
        'Implement Transactional Outbox (polling or Debezium) and Idempotent Consumer correctly',
        'Understand CQRS and event sourcing: benefits, costs, and why many systems should not use them',
        'Design events: ordering, versioning, duplicates, dead-letter queues',
      ],
      blocks: [
        h('1. The problem: updating several services without a shared transaction'),
        p('When each service has its own database (lesson 73), the "borrow a book" operation touches Lending (create the loan), Catalog (reserve a copy) and Members (check the quota). There is no shared ACID transaction. Richardson states clearly: <strong>2PC is not an option</strong> (the database or broker may not support it, and it tightly couples the service to both). Two patterns solve the two halves of the problem:'),
        table(['Problem', 'Pattern'], [
          ['A business operation spans several services, each step being a local transaction; if one step fails, the earlier steps must be undone', '<strong>Saga</strong>'],
          ['A service must <em>both update its database and publish an event</em> atomically (without 2PC)', '<strong>Transactional Outbox</strong> (or Event Sourcing)'],
          ['The broker may deliver a message several times', '<strong>Idempotent Consumer</strong>'],
          ['A query needs data from several services', '<strong>CQRS</strong> (a view updated from events) or API Composition'],
        ]),

        h('2. Saga'),
        p('A <strong>Saga</strong> is a sequence of local transactions that is coordinated reliably. The coordination mechanism (usually using asynchronous messaging) guarantees that the saga ends: either every step completes, or, when a local transaction fails because of a business rule, <strong>compensating transactions</strong> undo the steps already done.'),
        h3('Two ways to coordinate (per Richardson)'),
        table(['', 'Choreography', 'Orchestration'], [
          ['How it works', 'Each local transaction publishes a <em>domain event</em> that triggers a local transaction in another service', 'An <em>orchestrator</em> tells each service which local transaction to perform (sends commands, receives replies)'],
          ['Pros', 'Simple with few steps; no central coordination point; loosely coupled', 'The flow is explicit in one place; easy to understand, easy to add steps, easy to track state'],
          ['Cons', 'The flow is scattered across many services: hard to see the whole picture, easy to create cyclic dependencies through events', 'The orchestrator is one more component; risk of becoming a place that holds all the logic'],
          ['Fits', '2–3 steps', 'Many steps, with branches'],
        ]),
        h3('Example: borrowing a book across services (choreography)'),
        code(J`
 Lending                       Catalog                        Members
   │ POST /loans                  │                              │
   │ create Loan(PENDING) ─ outbox ┼─ LoanRequested ─────────────►│  (not used in this version)
   │      │                       │                              │
   │      └──── LoanRequested ───►│ reserve 1 copy               │
   │                              │  ├─ ok  ─► CopyReserved ────►│ check quota
   │                              │  └─ none ─► CopyUnavailable  │  ├─ ok  ─► BorrowerApproved
   │◄──────── CopyUnavailable ────┘                              │  └─ over ─► BorrowerRejected
   │◄───────────────────────────────── BorrowerApproved ─────────┘
   │ Loan → ACTIVE (BookBorrowed)
   │◄───────────────────────────────── BorrowerRejected
   │ Loan → REJECTED, publish LoanRejected ──► Catalog: RELEASE the reserved copy   ← COMPENSATING TRANSACTION
`, { lang: 'text', title: 'Saga event flow (abridged)' }),
        ul([
          '<strong>Each step is a local transaction</strong> that also writes its event using the Outbox (section 3). A <strong>compensating step</strong> is real business behavior ("release the copy"), not a technical rollback.',
          '<strong>The cost (Richardson):</strong> <em>there is no automatic rollback</em>: you must design and test every compensating transaction; and <em>there is no isolation (the I in ACID)</em>: concurrent sagas/transactions can cause data anomalies, so you often need "countermeasures" (design techniques to provide isolation). The documentation page only says to choose carefully and points to his book (Microservices Patterns, chapter 4, section 4.3).',
          '<strong>Semantic lock</strong>: the example above uses the <code>PENDING</code> state for <code>Loan</code> so that other tasks know the loan is in progress and do not treat it as completed. This is one countermeasure from that book; I recall it (together with others such as commutative updates, pessimistic view, reread value) from general knowledge, <em>not verified against a web page in this session</em>: read chapter 4 to choose correctly.',
          '<strong>Compensation is not always possible:</strong> "send an email" cannot be recalled. Order the steps: put the steps that are <em>hard or impossible to compensate</em> at the <strong>end</strong> of the saga, and the steps that are likely to be rejected at the beginning.',
        ]),
        h3('Orchestration: saga state is data'),
        code(J`
// Lending holds the orchestrator of the "borrow a book" saga as a state machine stored in the DB
public enum BorrowSagaState { STARTED, COPY_RESERVED, COMPLETED, REJECTED, COMPENSATING_RELEASE_COPY, FAILED }

@Entity
class BorrowSaga {
    @Id UUID id;                    // = loanId
    @Enumerated(EnumType.STRING) BorrowSagaState state;
    Instant updatedAt;
    int attempts;
    // Rule: each reply message (CopyReserved, BorrowerRejected, ...) moves the state and decides the next command.
}
`),
        table(['Current state', 'Receives', 'Action → new state'], [
          ['<code>STARTED</code>', '<code>CopyReserved</code>', 'Send the <code>CheckBorrower</code> command → <code>COPY_RESERVED</code>'],
          ['<code>STARTED</code>', '<code>CopyUnavailable</code>', 'Loan REJECTED → <code>REJECTED</code>'],
          ['<code>COPY_RESERVED</code>', '<code>BorrowerApproved</code>', 'Loan ACTIVE, publish <code>BookBorrowed</code> → <code>COMPLETED</code>'],
          ['<code>COPY_RESERVED</code>', '<code>BorrowerRejected</code>', 'Send the <code>ReleaseCopy</code> command (compensation) → <code>COMPENSATING_RELEASE_COPY</code>'],
          ['<code>COMPENSATING_RELEASE_COPY</code>', '<code>CopyReleased</code>', 'Loan REJECTED → <code>REJECTED</code>'],
          ['(any)', 'wait timeout', 'Resend the command (idempotent!), after N attempts → <code>FAILED</code> + manual alert'],
        ]),
        warn('<strong>Every saga command and event must be idempotent</strong> (section 4): the broker may redeliver, and the orchestrator may resend after a timeout. And <strong>you must handle stuck sagas</strong> (timeout, resend, a <code>FAILED</code> state requiring human intervention): a saga does not "disappear" on its own when a service dies.'),
        h3('How does the client get the result?'),
        p('The client calls <code>POST /loans</code> synchronously but the saga runs asynchronously. Richardson gives three approaches:'),
        ol([
          'Reply when the saga completes (on receiving <code>LoanApproved</code>/<code>LoanRejected</code>): simple but holds the connection open for a long time.',
          'Return the <code>loanId</code> immediately with <strong>202 Accepted</strong>, and the client <strong>polls</strong> <code>GET /loans/{id}</code> (seeing <code>PENDING</code> → <code>ACTIVE</code>/<code>REJECTED</code>).',
          'Return the <code>loanId</code> immediately, then <strong>push an event</strong> when done (WebSocket, SSE, webhook).',
        ]),

        h('3. Transactional Outbox'),
        p('<strong>The problem:</strong> a service must update its database <em>and</em> send a message to the broker, atomically. Richardson shows that the naive approaches all break: sending <em>in the middle of</em> the transaction means the transaction may not commit; sending <em>after</em> the commit means the service may crash before sending; and 2PC is not feasible. <strong>The solution:</strong> first store the message in the database <em>in the same transaction</em> that updates the business entity; a separate process (the <em>message relay</em>) then sends them to the broker. With a relational database, the outbox is a table.'),
        table(['Benefits', 'Costs'], [
          ['No 2PC needed', 'May <strong>send duplicates</strong>: the relay can crash after sending but before recording that it was sent, then resend after restart. The consumer must be idempotent'],
          ['A message is sent <em>if and only if</em> the transaction commits', 'Easy to get wrong if a developer forgets to write the outbox on an update (wrap it in one place, for example a single event-publishing class)'],
          ['Preserves the order in which the application produced the messages', 'One more component (the relay) to operate and monitor'],
        ]),
        code(J`
-- The outbox table (Flyway, lesson 45). Column names follow the Debezium Outbox Event Router defaults
CREATE TABLE outbox (
    id            UUID         PRIMARY KEY,
    aggregatetype VARCHAR(255) NOT NULL,        -- determines the topic: outbox.event.<aggregatetype>
    aggregateid   VARCHAR(255) NOT NULL,        -- becomes the Kafka message key: keeps order within a partition
    type          VARCHAR(255) NOT NULL,        -- for example LoanRequested
    payload       JSONB        NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
`, { lang: 'sql' }),
        code(J`
// Write the business data + outbox IN THE SAME transaction
@Service
class LoanRequestService {

    private final LoanRepository loans;
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    @Transactional
    public LoanId request(MemberId member, Isbn isbn) {
        Loan loan = Loan.pending(member, isbn);                     // PENDING state (semantic lock)
        loans.save(loan);
        jdbc.sql("""
                INSERT INTO outbox (id, aggregatetype, aggregateid, type, payload)
                VALUES (:id, 'loan', :aggregateId, 'LoanRequested', CAST(:payload AS jsonb))
                """)
            .param("id", UUID.randomUUID())
            .param("aggregateId", loan.id().value().toString())
            .param("payload", json.writeValueAsString(new LoanRequested(loan.id(), member, isbn)))
            .update();
        return loan.id();
    }
}
`),
        h3('Two ways to build the relay'),
        table(['', 'Polling Publisher', 'Transaction Log Tailing (CDC)'], [
          ['How it works', 'Periodically query the outbox table and send', 'Tail the database transaction log (MySQL binlog, Postgres WAL, DynamoDB streams) and send each newly inserted outbox row'],
          ['Pros', 'Works with any SQL database; easy to write yourself', 'Precise, no repeated queries; low latency'],
          ['Cons', 'Hard to publish in the right order (especially with multiple instances); repeated queries; some NoSQL databases do not support it', 'Database-specific solution; still relatively uncommon; duplicates are still hard to avoid'],
          ['Tools', 'Write your own, Namastack Outbox, JobRunr (Modulith 2.1+)', '<strong>Debezium</strong> (Kafka Connect)'],
        ]),
        code(J`
// A hand-written polling relay — minimal, only to UNDERSTAND the mechanism (production: use a library or Debezium)
@Component
class OutboxRelay {

    private final JdbcClient jdbc;
    private final KafkaTemplate<String, String> kafka;

    @Scheduled(fixedDelay = 500)
    @Transactional
    void relay() {
        var rows = jdbc.sql("""
                SELECT id, aggregatetype, aggregateid, type, payload::text AS payload
                FROM outbox
                ORDER BY created_at, id
                LIMIT 100
                FOR UPDATE SKIP LOCKED
                """).query(OutboxRow.class).list();

        for (OutboxRow row : rows) {
            kafka.send("outbox.event." + row.aggregatetype(), row.aggregateid(), row.payload())   // key = aggregateid
                 .join();                                                                          // wait for broker acknowledgment
            jdbc.sql("DELETE FROM outbox WHERE id = :id").param("id", row.id()).update();
        }
    }
}
`),
        ul([
          '<strong>Duplicates are possible:</strong> if <code>send</code> succeeds but the <code>DELETE</code>/commit fails, the row remains and will be sent again. This is the <em>at-least-once</em> behavior Richardson describes; that is why an idempotent consumer (section 4) is mandatory.',
          '<strong>Ordering:</strong> <code>FOR UPDATE SKIP LOCKED</code> lets several instances run together but <em>can break order</em> across batches (Richardson: ordering is the hard part of a polling publisher). Run a single relay (or partition by key) if order matters. Use <code>aggregateid</code> as the message key so events of the same aggregate go to the same partition (Debezium also stresses this key for keeping order within a partition).',
          'Calling Kafka while holding DB row locks keeps the transaction open for a long time if the broker is slow; in production set a timeout and use small batches. The hand-written approach is for illustration only.',
          '<code>FOR UPDATE SKIP LOCKED</code> is PostgreSQL syntax I wrote from general knowledge (not from the docs I read); check it against your database.',
        ]),
        h3('Debezium Outbox Event Router'),
        p('With CDC you do not write a relay: the Debezium connector reads the log, and the <strong>Outbox Event Router</strong> (an SMT) turns each row inserted into the outbox table into a Kafka message. According to the Debezium documentation:'),
        ul([
          '<strong>Topic</strong> = <code>outbox.event.&lt;aggregatetype&gt;</code> (default); <strong>message key</strong> = <code>aggregateid</code>; <strong>value</strong> = <code>payload</code>; a <strong>header</strong> contains the event <code>id</code> (which can be used for de-duplication).',
          'The default table has the columns <code>id</code> (uuid), <code>aggregatetype</code>, <code>aggregateid</code>, <code>type</code>, <code>payload</code> (jsonb if the payload is JSON). Extra columns can be added to the header/envelope/partition through <code>table.fields.additional.placement</code> (syntax <code>column:placement:alias</code>).',
          'Minimal configuration: <code>transforms=outbox</code> and <code>transforms.outbox.type=io.debezium.transforms.outbox.EventRouter</code>; <code>table.expand.json.payload=true</code> with <code>JsonConverter</code> so the payload is real JSON.',
          '<strong>The outbox is expected to be INSERT-only</strong> (like a queue): <code>DELETE</code> is filtered out automatically; <code>UPDATE</code> only logs a warning by default (<code>table.op.invalid.behavior=warn</code>). So with Debezium <em>do not mark rows as "sent" with an UPDATE</em>; delete old rows periodically.',
          'Apply the SMT selectively (a predicate or <code>route.topic.regex</code>) so it does not process heartbeat/schema-change messages; it cannot be used with the MongoDB connector (which has its own router).',
          'The docs do <em>not</em> discuss duplicates beyond saying the <code>id</code> header is used for de-duplication: <strong>idempotency is still the consumer\'s job</strong>.',
        ]),
        h3('Outbox in Spring Modulith'),
        p('Lesson 72: the default <code>@Externalized</code> (a transactional listener + the Event Publication Registry) is a pragmatic solution but, according to the docs themselves, lacks the features of a true outbox. From Modulith 2.1 you can set <code>spring.modulith.events.externalization.mode=outbox</code> together with <code>spring-modulith-starter-namastack</code> (relational databases only) or <code>spring-modulith-starter-jobrunr</code>. The same conclusion holds: <strong>it is still at-least-once, and the consumer must still be idempotent</strong>.'),
        note('<strong>Kafka transactions do not replace the Outbox.</strong> The Spring for Apache Kafka docs: with a producer-only transaction (a database transaction + a Kafka send), the database transaction commits <em>first</em>, then the Kafka transaction; if the secondary Kafka commit fails after the database has committed, an exception is thrown to the caller and the application must compensate itself. This is not an atomic commit across two resources. And Spring Kafka\'s "exactly-once" only guarantees that the <em>read–process–write chain within Kafka</em> completes exactly once (the read and process steps themselves are still at-least-once); it does not include your database.'),

        h('4. Idempotent Consumer'),
        p('Because brokers usually deliver at least once, a consumer may receive the same message several times. Richardson: the consumer must be <strong>idempotent</strong> (processing repeatedly gives the same result as processing once). An example of the bug: an <code>AccountDebited</code> consumer subtracts from the balance; receiving it twice computes the wrong balance. The solution: <strong>record the IDs of processed messages in the database and skip duplicates</strong>, using a separate <code>PROCESSED_MESSAGE</code> table or by storing the ID in the entity being updated.'),
        code(J`
-- Primary key (subscriber, message): the same message processed by two different consumers is legitimate
CREATE TABLE processed_message (
    subscriber_id VARCHAR(255) NOT NULL,
    message_id    VARCHAR(255) NOT NULL,
    processed_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    PRIMARY KEY (subscriber_id, message_id)
);
`, { lang: 'sql' }),
        code(J`
@Component
class LoanHistoryProjector {

    private static final String SUBSCRIBER = "loan-history";
    private final JdbcClient jdbc;

    @KafkaListener(topics = "outbox.event.loan", groupId = SUBSCRIBER)
    @Transactional                                              // dedup + update are in the SAME database transaction
    void on(ConsumerRecord<String, String> record) {
        String messageId = header(record, "id");                // the "id" header is attached by the Debezium Outbox Event Router

        int inserted = jdbc.sql("""
                INSERT INTO processed_message (subscriber_id, message_id) VALUES (:s, :m)
                ON CONFLICT DO NOTHING
                """).param("s", SUBSCRIBER).param("m", messageId).update();

        if (inserted == 0) {
            return;                                             // already processed: safely skip
        }
        applyToReadModel(record);                               // update the view; on failure → the dedup row rolls back too
    }
}
`),
        ul([
          'Use <code>INSERT … ON CONFLICT DO NOTHING</code> and check the row count: if you let a duplicate-key error be thrown, in PostgreSQL the current transaction is already broken. (PostgreSQL syntax, written from general knowledge.)',
          '<strong>Dedup and update must be in the same database transaction</strong>: if the update fails, the dedup row also rolls back, and the next redelivery will be processed.',
          'Alternative: make <strong>the operation itself</strong> idempotent: for example <code>UPSERT</code> by business key, set absolute state (<code>status = RETURNED</code>) instead of relative (<code>balance = balance - 10</code>), or check the version (<code>WHERE version = :v</code>).',
          'Clean up <code>processed_message</code> by age (keep it longer than the window in which the broker could redeliver).',
          'Kafka technical details (<code>enable.idempotence</code>, producer transactions, <code>isolation.level</code>) are <strong>not verified by me</strong>: the Kafka docs page on delivery semantics failed to load when I looked it up, and the Spring Kafka docs I read do not mention <code>enable.idempotence</code>/<code>isolation.level</code>. Read the Kafka documentation directly.',
        ]),

        h('5. CQRS'),
        p('<strong>CQRS</strong> (Command Query Responsibility Segregation) uses <em>different</em> models for updating and for reading. Richardson uses it for a specific microservices need: queries that need data from several services. The solution: a read-only <strong>view database</strong>, designed specifically for that query and updated by subscribing to the <em>domain events</em> of the services that own the data; often NoSQL or a denormalized table.'),
        code(J`
-- "Loan history" read model (owned by a separate service/module, updated from BookBorrowed/BookReturned)
CREATE TABLE loan_history_view (
    loan_id      UUID PRIMARY KEY,
    member_id    UUID         NOT NULL,
    isbn         VARCHAR(13)  NOT NULL,
    title        VARCHAR(500) NOT NULL,      -- DENORMALIZED: taken from Catalog events, no join at read time
    borrowed_on  DATE         NOT NULL,
    due_date     DATE         NOT NULL,
    returned_on  DATE,
    late         BOOLEAN      NOT NULL DEFAULT FALSE
);
CREATE INDEX ON loan_history_view (member_id, borrowed_on DESC);
`, { lang: 'sql' }),
        table(['Benefits (Richardson)', 'Costs'], [
          ['Many denormalized views, scalable and fast', 'Increased complexity'],
          ['Separation of concerns: simpler command and query models', 'Possible code duplication'],
          ['Mandatory in an event sourcing architecture', '<strong>Replication lag</strong>: the view is eventually consistent (a book you just borrowed does not show up in the history immediately)'],
        ]),
        warn('<strong>Fowler\'s warning:</strong> "for most systems CQRS adds risky complexity". He has seen many cases where CQRS was not a good fit, even with strong teams, and recommends it only for a <em>specific part</em> of a system (one Bounded Context), not the whole thing. He sees only two benefits: some complex domains become easier to handle, and high-performance applications need to scale reads/writes independently. <strong>A cheaper alternative</strong>: if queries are heavy but the domain is not a fit for CQRS, use a <em>ReportingDatabase</em> for the heavy queries and leave the rest as is. For Library, CQRS for "loan history" is a learning exercise; in a real project, a single SQL query (or a view/materialized view in the same database) is usually enough.'),
        ul([
          '<strong>"Read your own writes"</strong> (read-your-writes): after a write, the UI can optimistically show the result from the command\'s response instead of reading from the view right away, or the client can poll until the view version is new enough. (A general approach, not from the docs I read.)',
          '<strong>The view can be rebuilt</strong> from scratch by replaying events: a big advantage if events are retained long enough (Kafka retention/compaction or an event store).',
        ]),

        h('6. Event sourcing (a brief reminder)'),
        ul([
          '<strong>Definition (Richardson):</strong> store an entity\'s state as a <em>sequence of state-changing events</em>; each change appends an event (an atomic operation); the current state is rebuilt by replaying; snapshots are possible.',
          '<strong>Benefits:</strong> reliable event publishing whenever state changes; a "100% reliable" audit log; temporal queries; avoids most of the object–relational mismatch.',
          '<strong>Costs:</strong> an unfamiliar programming style (learning curve); the <em>event store is hard to query</em>, so CQRS is almost mandatory; you must handle eventually consistent data; evolving the event schema over time is very hard.',
          '<strong>Advice:</strong> do not use event sourcing just because you get an "outbox for free"; the Outbox lets you publish events while still storing state normally. Choose event sourcing only when the history of changes <em>is itself</em> the business value (accounting, auditing).',
        ]),

        h('7. Event design'),
        table(['Concern', 'Recommendation (general experience, [not verified against a single source])'], [
          ['<strong>Name and meaning</strong>', 'An event is something that <em>has happened</em> (<code>BookBorrowed</code>), not a command (<code>BorrowBook</code>); a command is sent to one target, an event is published to whoever cares'],
          ['<strong>Content</strong>', 'Two styles: <em>notification</em> (ID only, the consumer calls back for details: runtime coupling) vs. <em>state-carrying</em> (enough data for the consumer: self-sufficient but a large schema that leaks internals). Choose by need; do not expose entire internal entities'],
          ['<strong>Ordering</strong>', 'Guaranteed only within the same partition/key: use <code>aggregateid</code> as the key. Do not assume global ordering'],
          ['<strong>Schema versioning</strong>', 'Only add optional fields; do not change the meaning of or remove fields; add a <code>version</code> or a new event type when compatibility breaks; verify compatibility with contract tests (lesson 60) or a schema registry'],
          ['<strong>Poison messages</strong>', 'Retry a bounded number of times then move to a <em>dead-letter topic</em> (lessons 54–56); alert when the DLT has messages; have tooling to replay after fixing'],
          ['<strong>Sensitive data</strong>', 'Events are stored for a long time and read in many places: do not include passwords or unnecessary personal information (lessons 47–50)'],
        ]),
        tip('The minimum safety chain for every asynchronous integration in this system: <strong>Outbox (reliable send) → key by aggregate (ordering) → Idempotent Consumer (tolerate duplicates) → bounded retry + DLT (tolerate failure) → monitor consumer lag and outbox/DLT size (early detection)</strong>.'),
      ],
      summary: [
        'There is no 2PC between services: Saga (a chain of local transactions + compensating transactions) for cross-service business operations; choreography (events) for few steps, orchestration (a state machine) for many steps; the cost is no automatic rollback and no isolation (use a semantic lock such as the PENDING state…).',
        'Transactional Outbox: write the event to the outbox table in the same transaction, and a relay (polling or CDC/Debezium) sends it later; duplicates are possible so the consumer must be idempotent; Kafka transactions do not replace the outbox.',
        'Idempotent Consumer: a processed_message table (subscriber, message) updated in the same transaction as the effect; or make the operation itself idempotent (upsert, absolute state).',
        'CQRS: a separate view updated from events for cross-service queries; the cost is complexity and eventual consistency; Fowler warns that most systems should not use it; use event sourcing only when the history is itself the value.',
        'Event design: past-tense names, key by aggregate for ordering, add-only versioning, DLT for poison messages, never leak sensitive data.',
      ],
      exercises: [
        { title: 'Hand-written outbox', desc: 'Create the outbox table with Flyway, write <code>LoanRequested</code> in the same transaction as the <code>Loan</code>, and write a polling relay that sends to Kafka. Prove: if the transaction rolls back there is no message; if you kill the relay after <code>send</code> but before deleting the row, the message is sent again (a duplicate).', hint: 'Use Testcontainers (PostgreSQL + Kafka) for tests; simulate the failure by throwing an exception after <code>send</code>.' },
        { title: 'Idempotent consumer', desc: 'Write a consumer that updates <code>loan_history_view</code> with a <code>processed_message</code> table. Write a test that sends the same message 3 times and checks the view changes only once; add a test for the case where the update fails midway (the dedup row must roll back).', hint: 'Keep dedup and update in one transaction.' },
        { title: 'Borrow-a-book saga', desc: 'Implement the saga from section 2 across lending, catalog and members (they can be three Modulith modules or three services). Include the PENDING state, a compensating step that releases the copy, and an API that returns 202 + poll. Test the success path, out of stock, and a member exceeding the quota.', hint: 'Draw the state diagram first; each state transition is one test.' },
        { title: 'Stuck saga', desc: 'Kill catalog in the middle of a saga, and cause duplicate commands. Verify: the orchestrator resends the idempotent command after a timeout, then marks <code>FAILED</code> after N attempts with an alert; when catalog comes back, the data is consistent (no two copies reserved).', hint: 'The reserve-copy command must be idempotent by <code>loanId</code>.' },
        { title: 'Is CQRS worth it?', desc: 'Implement the loan history view as in section 5 and compare it with a direct SQL join (in the monolith). Measure query latency and describe the view update lag. Write an ADR: when you choose a separate view and when plain SQL is enough.', hint: 'Do not forget the operational cost: an extra consumer, dedup, rebuilding the view.' },
      ],
      quiz: [
        { q: 'Why does the Transactional Outbox still require an idempotent consumer?', options: ['Because Kafka fails', 'The relay can crash after sending but before recording that it was sent, then resend after restart: a message can arrive several times', 'Because the outbox is slow', 'Because JSON is required'], answer: 1, explain: 'The outbox guarantees "send if and only if committed", not "send exactly once".' },
        { q: 'In a saga, what is a "compensating transaction"?', options: ['An automatic database rollback', 'A real business action (for example releasing a reserved copy) that undoes the effect of a step that already succeeded', 'A retry', 'A second COMMIT statement'], answer: 1, explain: 'There is no automatic rollback across services; you must design the compensating step.' },
        { q: 'With the Debezium Outbox Event Router, why should you not mark a row as "sent" with an UPDATE?', options: ['UPDATE is slow', 'The outbox is expected to be INSERT-only: DELETE is filtered out, UPDATE only warns by default; delete old rows periodically instead', 'Debezium forbids all operations', 'There is no reason'], answer: 1, explain: 'Per the Debezium docs: the outbox is like an INSERT-only queue.' },
        { q: 'What does Fowler say about CQRS?', options: ['Use it for every system', 'For most systems CQRS adds risky complexity; use it only for a specific part (a Bounded Context) when the domain is complex or reads/writes must scale independently', 'Use it only with Kafka', 'Never use it'], answer: 1, explain: 'He prefers simpler alternatives such as a ReportingDatabase when you only need heavy queries.' },
      ],
    },

    /* ───────────────────────── LESSON 75 ───────────────────────── */
    75: {
      time: '180 min', level: 'Expert',
      goals: [
        'Have a method for system design: requirements, estimation, design, trade-offs, verification',
        'Make back-of-the-envelope estimates of requests, data and DB connections for Library',
        'Scale out: stateless, load balancing, read replicas, partitioning, queues, rate limiting',
        'Use caching correctly: cache-aside, TTL, invalidation, cache stampede; caching with Spring',
        'Understand consistency: strong vs eventual, CAP/PACELC, idempotency keys, optimistic locking; and availability/SLO',
      ],
      blocks: [
        note('Unlike the earlier lessons, this lesson is <strong>not based on a single official source</strong>: it synthesizes common system design principles, combined with what you have learned (caching, DB, Kafka, Kubernetes, observability). The <em>numbers</em> are illustrative examples to practice the calculations, not the specifications of your system. Always <strong>measure on the real system</strong> (lessons 61–63) before deciding.'),

        h('1. Method: from requirements to trade-offs'),
        ol([
          '<strong>Clarify the functional requirements:</strong> what does the system do, and for whom? (Library: search books, borrow/return, renew, due-date notifications.)',
          '<strong>Non-functional requirements (quantified):</strong> number of users, requests/second, target latency (for example p95 &lt; 300 ms), availability (SLO, for example 99.9%), data durability, acceptable freshness, cost budget.',
          '<strong>Estimate:</strong> peak traffic, data volume, bandwidth, number of connections. The goal: know what <em>scale</em> the problem is (is one machine enough? is partitioning needed?).',
          '<strong>Design the simplest thing that meets the requirements</strong>, then find the <em>first bottleneck</em> and fix it (do not prematurely optimize everything).',
          '<strong>State the trade-offs explicitly:</strong> what each decision gains and loses (consistency vs latency, simplicity vs scale, cost vs redundancy). Record them as an ADR.',
          '<strong>Verify:</strong> load tests, chaos testing, SLO monitoring after launch.',
        ]),
        tip('The golden rule: <strong>simple first, measure, then scale</strong>. A properly indexed PostgreSQL on a decent machine can serve traffic that makes many people think they need partitioning/microservices. Most "scaling problems" are really missing indexes, N+1 (lesson 40), a misconfigured pool (lesson 58), or a missing cache in the right place.'),

        h('2. Back-of-the-envelope estimates: the Library example'),
        table(['Assumption (example)', 'Calculation', 'Result'], [
          ['1,000,000 members, 10% active each day', '100,000 users/day', '—'],
          ['Each person makes ~20 requests/day (search, view, borrow…)', '100,000 × 20 = 2,000,000 requests/day', '≈ 23 requests/second on average (÷ 86,400 s)'],
          ['Peak ~10× the average (rush hour)', '23 × 10', '≈ 230 requests/second at peak'],
          ['Read : write ratio = 95 : 5', '230 × 5%', '≈ 12 writes/second at peak; ≈ 220 reads/second'],
          ['Books: 2,000,000 titles × ~2 KB', '2,000,000 × 2 KB', '≈ 4 GB: fits on one machine, even in memory'],
          ['Loans: 10,000/day × ~300 B × 365 days × 5 years', '≈ 18 million rows × 300 B', '≈ 5.5 GB: one indexed PostgreSQL table is fine'],
          ['Per instance: pool of 10 connections; HPA max 8 instances (lesson 67)', '8 × 10', '80 connections to the DB (compare with <code>max_connections</code>, PostgreSQL default 100)'],
        ]),
        ul([
          '<strong>Conclusion from the numbers:</strong> at this scale, <em>one PostgreSQL + 2–3 application instances + a cache for popular searches</em> is more than enough. The need for microservices or sharding does not come from load but (if at all) from team organization/release cadence (lesson 73).',
          '<strong>Little\'s Law</strong> (average number of requests in flight = arrival rate × processing time): 230 req/s × 0.1 s = 23 concurrent requests. With virtual threads (lesson 58) you do not worry about running out of threads, but <strong>the DB pool is still the bottleneck</strong>: 23 concurrent queries need a big enough pool (and enough DB cores).',
          '<strong>The peak drives the design, not the average</strong>: unusual events (exam season, promotions) can be a hundred times higher: you need rate limiting and queues (section 3).',
        ]),

        h('3. Scaling out'),
        table(['Technique', 'Use when', 'Notes'], [
          ['<strong>Stateless + replicate the application</strong> (HPA, lesson 67)', 'Application CPU/threads are the bottleneck', 'Move state outside (DB, Redis); sessions via JWT instead of local sessions (lesson 47); remember the total DB connections'],
          ['<strong>Indexes and query tuning</strong>', 'Always do this first', '<code>EXPLAIN ANALYZE</code>; indexes driven by real queries; avoid N+1 (lesson 40); <em>keyset</em> pagination instead of large <code>OFFSET</code>'],
          ['<strong>Cache</strong> (section 4)', 'Read-heavy, data can be slightly stale', 'Eventual consistency; invalidation is the hard part'],
          ['<strong>Read replica</strong>', 'Heavy reads; you need to scale reads while keeping SQL', 'Replication lag: reads may be stale; route "read right after write" queries to the primary'],
          ['<strong>Queues / asynchronous processing</strong> (Kafka/RabbitMQ, lessons 54–56)', 'Slow or spiky work (sending email, reports)', '"Queue-based load leveling": absorbs peaks; needs idempotency, DLT (lesson 74); return 202 + poll'],
          ['<strong>Rate limiting / overload protection</strong>', 'Protect against abusive clients and retry storms', 'At the gateway (lesson 73); return 429 + <code>Retry-After</code>; <em>load shedding</em>: rejecting early beats everything crashing'],
          ['<strong>Partitioning (sharding)</strong>', 'One database machine is no longer enough (writes or data)', 'Major complexity: cross-shard queries, cross-shard transactions, choosing the partition key; leave it for last'],
          ['<strong>CDN</strong>', 'Static/rarely changing content (cover images, JS)', 'Correct cache headers (<code>Cache-Control</code>, <code>ETag</code>)'],
        ]),
        code(J`
-- KEYSET pagination: stable and fast, unlike OFFSET (which slows down page by page and can repeat/skip rows when data changes)
SELECT loan_id, title, borrowed_on
FROM loan_history_view
WHERE member_id = :member
  AND (borrowed_on, loan_id) < (:lastBorrowedOn, :lastLoanId)     -- the "cursor" from the last item of the previous page
ORDER BY borrowed_on DESC, loan_id DESC
LIMIT 20;
`, { lang: 'sql' }),

        h('4. Cache'),
        p('A cache reduces latency and DB load by keeping a copy of frequently read data somewhere faster. In return: <strong>data can be stale</strong> and you must decide when the copy expires. ("There are only two hard things in computer science: cache invalidation and naming things.")'),
        table(['Strategy', 'How it works', 'Pros / cons'], [
          ['<strong>Cache-aside</strong> (lazy)', 'Read: look in the cache; on a miss read the DB and populate the cache. Write: write the DB then <em>delete</em> the cache entry', 'Common, simple, tolerates the cache dying; the first read is slow; there is a staleness window'],
          ['<strong>Write-through</strong>', 'Write through the cache, which writes the DB synchronously', 'The cache is always fresh; writes are slower; rarely used with self-managed Redis'],
          ['<strong>Write-behind</strong>', 'Write to the cache first, the DB later (asynchronously)', 'Fast writes; <em>risk of data loss</em> if the cache dies: avoid for important data'],
          ['<strong>TTL</strong>', 'An entry expires on its own after some time', 'Bounds the maximum staleness without active invalidation; you should always have one'],
        ]),
        code(J`
@Configuration
@EnableCaching
class CacheConfig { }

@Service
class BookQueryService {

    // sync = true: on a cache miss, ONLY ONE thread loads and the others wait → reduces "cache stampede"
    @Cacheable(cacheNames = "books", key = "#isbn", sync = true)
    public BookView find(String isbn) {
        return repository.findViewByIsbn(isbn).orElseThrow();
    }

    // Cache-aside on write: evict the cache entry after the DB update succeeds
    @CacheEvict(cacheNames = "books", key = "#command.isbn()")
    @Transactional
    public void update(UpdateBook command) { ... }
}
`),
        code(J`
# Redis as the cache store (lessons 43–44): always set a TTL; set a key prefix to avoid collisions
spring.cache.type=redis
spring.cache.redis.time-to-live=10m
spring.cache.redis.key-prefix=library:
spring.cache.redis.use-key-prefix=true
`, { lang: 'properties' }),
        warn('<strong>Cache pitfalls:</strong> (1) <em>Cache stampede</em>: a hot entry expires and thousands of requests hit the DB at once: use <code>sync = true</code>, a TTL with <strong>jitter</strong> (randomization), and pre-loading. (2) <em>Stale data after a write</em>: a <code>@CacheEvict</code> inside an uncommitted transaction can be followed by a read of the old value that is then loaded back into the cache; evict <em>after commit</em> or accept a short TTL. (3) <em>Caching per-user data</em> while forgetting to include the identity in the key: it leaks one person\'s data to another (a security bug!). (4) <em>Caching errors/empty values</em> for too long. (5) A cache <strong>hides</strong> slow-query problems: fix the query first. (6) Measure the <em>hit ratio</em> (the cache\'s Micrometer metrics): a low hit rate means a useless cache that still costs money. I wrote the Redis cache configuration details and the <code>spring.cache.redis.*</code> properties from general knowledge: check them against the Boot docs (lessons 43–44).'),

        h('5. Consistency'),
        h3('Strong vs eventual'),
        table(['', 'Strong consistency', 'Eventual consistency'], [
          ['Meaning', 'After a successful write, every later read sees the new value', 'If writes stop, the replicas eventually converge; in the meantime you may see an old value'],
          ['Cost', 'Higher latency, harder to scale/tolerate partitions', 'You must design to tolerate stale data, conflicts, duplicates'],
          ['Example in Library', 'A DB transaction within one aggregate (two people cannot borrow the same last copy)', 'Loan history (CQRS), statistics, notifications, cache, read replicas'],
        ]),
        ul([
          '<strong>CAP</strong> (Brewer): when there is a <em>network partition</em> between nodes, a distributed system must choose between consistency (reject/wait) and availability (answer, possibly stale). <strong>PACELC</strong> extends this: even when there is <em>no</em> partition you still trade off latency against consistency. It is a reminder that trade-offs are inherent, not a "pick 2 of 3" formula.',
          '<strong>Keep strong consistency where it truly matters</strong> (number of copies left, money) and accept eventual consistency elsewhere. Draw the aggregate boundaries to match (lesson 71).',
        ]),
        h3('Write contention: optimistic locking'),
        code(J`
@Entity
class BookCopy {
    @Id UUID id;
    @Version long version;                       // JPA: concurrent writes → ObjectOptimisticLockingFailureException (lesson 41)
    boolean available;

    void reserve() {
        if (!available) throw new IllegalStateException("The copy has already been borrowed");
        available = false;
    }
}
// Two transactions both read version=3 and both reserve: the one that commits second fails → retry or report a conflict (409).
`),
        h3('Idempotency key for write APIs'),
        p('A client with a network failure will resend <code>POST /loans</code>; without a safeguard, the member gets the book borrowed twice. <strong>Idempotency-Key</strong>: the client generates a unique key for each <em>intent</em> and sends it along; the server stores the result under the key and returns the old result when it sees that key again.'),
        code(J`
CREATE TABLE idempotency_key (
    key            VARCHAR(100) PRIMARY KEY,
    request_hash   VARCHAR(64)  NOT NULL,          -- detects the same key with different content → 422
    response_status INT,
    response_body  JSONB,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
`, { lang: 'sql' }),
        ul([
          'Flow: (1) <code>INSERT</code> the key (a duplicate → a result already exists or is in progress → return the stored result/409); (2) perform the business operation; (3) store the result; <strong>all in one transaction</strong> so the key and the effect live or die together.',
          'Set a TTL for this table (for example 24 hours). This is a common pattern in payment APIs (the Idempotency-Key header); it is not a mandatory standard, so agree on the header name in your API contract.',
        ]),

        h('6. Availability and fault tolerance'),
        ul([
          '<strong>SLI/SLO/SLA:</strong> an SLI is a measured indicator (the fraction of successful requests, p95); an SLO is an internal target (99.9%/30 days); an SLA is a commitment with consequences. An SLO gives you an <strong>error budget</strong>: 99.9% ≈ 43 minutes of downtime per 30 days. Use it to balance release speed against stability (lesson 62: alert on SLOs/symptoms).',
          '<strong>Redundancy:</strong> ≥ 2 instances in ≥ 2 availability zones (lesson 69); eliminate single points of failure (DB primary: replica + failover; broker: cluster); but every added redundancy costs money and complexity: add redundancy up to what the SLO requires.',
          '<strong>Partial-failure tolerance</strong> (lesson 73): timeouts, retry + jitter for idempotent operations only, circuit breaker, bulkhead, fallback, <em>graceful degradation</em>: when the recommendation service dies, still allow book search and just hide recommendations.',
          '<strong>Backpressure and load shedding:</strong> an overloaded system should reject early (429/503 + <code>Retry-After</code>) rather than queue without limit and then crash; an unbounded queue only hides the problem and increases latency.',
          '<strong>Backup and recovery</strong> (lesson 69): RPO/RTO, test restores regularly; <strong>safe deployment</strong> (lessons 66–67): rolling/canary + fast rollback.',
        ]),

        h('7. A sample workflow for a design problem'),
        code(J`
Prompt: "Library grows to 1,000,000 members, launches a mobile app, and needs real-time due-date notifications."

1. Requirements   functional: search, borrow/return, renew, notify. non-functional: p95 < 300 ms, 99.9%, loan data must not be lost.
2. Estimation     ~230 req/s at peak, 95% reads, DB ~10 GB, ~80 connections max (table in section 2).
3. Design v0      modularized monolith (lesson 72) + PostgreSQL + Redis cache for search + Kafka for notifications (Outbox).
4. Bottlenecks    measure: full-text search is slow → GIN index / dedicated search; bulk notifications → queue + limits.
5. Trade-offs     search cache TTL 5 minutes (accept staleness); loan history through a view (eventual consistency); borrowing = a strong transaction within one aggregate.
6. Risks          duplicate notifications (idempotent consumer), Kafka down (outbox buffers), start-of-semester peak (rate limiting + HPA).
7. Verification   k6 load test at 3× the expected peak; chaos: stop Redis/Kafka; track the SLO for 30 days; revisit ADRs after each milestone.
`, { lang: 'text', title: 'Answer template' }),
        note('The quality of a design comes from the <strong>chain of reasoning</strong> (requirements → numbers → bottlenecks → trade-offs), not from listing technologies. A simple design with numbers and a way to verify it always beats a "modern" design that cannot explain why.'),
      ],
      summary: [
        'Method: requirements (functional + quantified non-functional) → estimation → simplest design → find bottlenecks → state trade-offs (ADR) → verify by measuring.',
        'Back-of-the-envelope estimates tell you the scale of the problem: compute peak requests, data, total DB connections (Pods × pool); Little\'s Law for concurrency; the peak drives the design.',
        'Scale in order from cheap → expensive: indexes/queries → cache → stateless + replication → read replicas → queues + rate limiting → partitioning (last).',
        'Cache: cache-aside + TTL (with jitter), anti-stampede (<code>sync = true</code>), careful invalidation, per-user keys, measure the hit ratio.',
        'Consistency: strong within an aggregate, eventual between parts; optimistic locking, idempotency keys; SLO + error budget, proportionate redundancy, graceful degradation, load shedding.',
      ],
      exercises: [
        { title: 'Estimate for your own system', desc: 'Take the real numbers for Library (or make reasonable assumptions), compute average and peak requests/second, 5-year data size, and total DB connections. Write a conclusion: is one DB machine enough, and where do you need a cache?', hint: 'Use the table in section 2 as a template.' },
        { title: 'Cache and anti-stampede', desc: 'Cache <code>find(isbn)</code> with Redis and a TTL; write a load test (k6) to see the cache hit ratio. Deliberately let a hot entry expire and measure the number of DB queries with and without <code>sync = true</code>, and with and without jitter.', hint: 'Enable Micrometer\'s cache metrics and watch them on Grafana (lesson 62).' },
        { title: 'Idempotency key', desc: 'Add an <code>Idempotency-Key</code> header to <code>POST /loans</code>. Write tests: send the same key twice in parallel → only one loan; the same key with different content → error; after the TTL expires → processed again.', hint: 'Keep the key insert, the business operation and the result storage in one transaction.' },
        { title: 'Contention for the last copy', desc: 'Exactly one copy is left and 50 members try to borrow it in parallel. Implement it with optimistic locking (<code>@Version</code>) and compare with pessimistic locking (<code>SELECT … FOR UPDATE</code>): measure throughput, the number of retries, and ensure exactly one person succeeds.', hint: 'Use an <code>ExecutorService</code> with virtual threads to create contention.' },
        { title: 'Chaos testing and SLO', desc: 'Define an SLO (for example 99.5% of borrow requests succeed within 300 ms). Build a dashboard + alerts based on the error budget. Shut down Redis, a replica, and Kafka in turn; record how the system degrades and adjust the design (fallback, timeout) until the SLO holds.', hint: 'Use the scenarios in the end-of-phase project to agree on how to measure.' },
      ],
      quiz: [
        { q: 'Why should you add jitter to a cache TTL?', options: ['So the cache uses less memory', 'So entries do not all expire at once, avoiding a cache stampede (a flood of requests hitting the DB together)', 'For encryption', 'There is no reason'], answer: 1, explain: 'Identical TTLs make many entries expire at the same moment.' },
        { q: 'What problem does an Idempotency-Key solve?', options: ['Slowness', 'When a client resends a write request (because of a network error/timeout), it does not cause a double effect; the server returns the stored result', 'Security', 'Pagination'], answer: 1, explain: 'The key is tied to the client\'s intent; a resend gets the same result.' },
        { q: 'What is a reasonable "cheap → expensive" order of scaling techniques?', options: ['Sharding first, indexes later', 'Indexes/query tuning → cache → replicate the application → read replica/queue → sharding last', 'Microservices first', 'Always start with Kafka'], answer: 1, explain: 'Fix bottlenecks with the cheapest method first; sharding is the most complex.' },
        { q: 'An SLO of 99.9% over 30 days corresponds to roughly how much downtime in the error budget?', options: ['About 43 minutes', 'About 7 hours', 'About 4 minutes', 'No downtime'], answer: 0, explain: '0.1% × 30 days × 24 hours × 60 minutes ≈ 43 minutes.' },
      ],
    },

    /* ─────────────────────── PHASE 10 PROJECT ─────────────────────── */
    p10: {
      time: '30–40 hours', level: 'Capstone',
      project: true,
      goals: [
        'Restructure Library into a modular monolith following DDD + hexagonal, protected by architecture tests',
        'Extract one module into an independent service with a gateway, fault-tolerant calls and its own data',
        'Reliable asynchronous communication: Outbox, idempotent consumer, saga with compensation, read model',
        'Write a design document with numbers: estimation, trade-offs (ADR), chaos testing, SLO',
      ],
      blocks: [
        h('1. The brief'),
        p('Turn Library from a layered application into a <strong>system with a deliberate architecture</strong>: a modular monolith with verified boundaries, one deliberately extracted service, fault-tolerant asynchronous communication, and a set of architecture decision records proving that you understand <em>why</em>, not just <em>what</em>.'),

        h('2. Requirements'),
        h3('A. Domain model and boundaries (lessons 70–71)'),
        ul([
          '<code>CONTEXT-MAP.md</code>: the bounded contexts (catalog, members, lending, notification, optionally fines), ambiguous terms and their meaning in each context, upstream/downstream relationships, where an ACL is needed (for example isbn-service).',
          'The <code>lending</code> module as hexagonal: <code>domain</code> (the <code>Loan</code> aggregate, value objects as records, <code>LoanPolicy</code>), <code>application</code> (use cases, outbound ports), <code>adapter</code> (web, persistence). The domain does <strong>not</strong> import Spring/JPA.',
          'Use cases return sealed results; test the business logic with <strong>in-memory fakes</strong> (no Spring), the whole suite running in under a few hundred milliseconds.',
          '<strong>ArchUnit tests</strong>: layers (adapter → application → domain), a clean domain, no cycles. Deliberately break them to see the test go red, then fix.',
          'An ADR for the decision: pure domain or merged with JPA; which module uses full hexagonal and which stays as a simple layered design (catalog), and <em>why</em>.',
        ]),
        h3('B. Modular monolith (lesson 72)'),
        ul([
          'Split into the modules <code>catalog</code>, <code>members</code>, <code>lending</code>, <code>notification</code> using Spring Modulith; <code>package-info.java</code> with <code>allowedDependencies</code>; <code>ModularityTests.verify()</code> in CI and the diagrams generated by <code>Documenter</code> committed to <code>docs/</code>.',
          'Communication between modules is mainly through <strong>events</strong> (<code>@ApplicationModuleListener</code>); the Event Publication Registry is enabled with the table created by Flyway; a strategy for cleaning up completed records (<code>completion-mode</code>) and resubmitting failed ones.',
          'Each module has <code>@ApplicationModuleTest</code> + <code>Scenario</code>; mock beans from other modules; test that events arrive correctly.',
          'Each module has its <strong>own schema/table prefix and no cross-module foreign keys</strong>; reference other modules by ID.',
        ]),
        h3('C. Extracting a service and the entry point (lesson 73)'),
        ul([
          'Extract <code>notification</code> (or <code>catalog</code> if you want more of a challenge) into its own Spring Boot application, its own database, and its own DB user with separate privileges.',
          'The monolith calls that service (if it needs a synchronous call) through an <strong>HTTP service client</strong> with a <strong>timeout</strong>, retry with backoff + jitter for idempotent operations, a <strong>circuit breaker</strong> and a bulkhead; with a sensible fallback.',
          '<strong>API Gateway</strong> (Spring Cloud Gateway WebMVC or WebFlux; state clearly why you chose it): routing, Keycloak JWT, rate limiting, health left open, <strong>no business logic</strong> in the gateway.',
          'On Kubernetes use Service DNS, and do <strong>not</strong> run Eureka/Config Server unless you state the reason clearly in an ADR.',
          'Everything must run with Compose (lesson 65) and/or kind (lesson 67); the CI pipeline builds both applications (lesson 66).',
        ]),
        h3('D. Reliable asynchronous communication (lesson 74)'),
        ul([
          '<strong>Outbox</strong>: the <code>BookBorrowed</code>/<code>BookReturned</code> events are sent to Kafka through an outbox (pick one: Modulith outbox mode, a hand-written polling relay, or Debezium); prove it with tests: transaction rolls back → no event; kill the relay midway → the event arrives (possibly duplicated).',
          '<strong>Idempotent consumer</strong> with <code>processed_message</code> (in the same transaction as the effect); tests that send one message several times and a message that fails midway; a DLT for poison messages with an alert.',
          '<strong>Borrow-a-book saga</strong> (lending–catalog–members) with a <code>PENDING</code> state, at least one compensating step (release the copy), an API that returns 202 + poll; handle stuck sagas (resend the idempotent command, a <code>FAILED</code> state + alert). Choose choreography or orchestration and record the reason.',
          '<strong>Read model</strong> <code>loan_history_view</code> updated from events and rebuildable from scratch; an ADR comparing it with a direct SQL query (is CQRS worth it?).',
          'Versioned event contracts and a contract test (Pact, lesson 60) between producer and consumer.',
        ]),
        h3('E. System design and verification (lesson 75)'),
        ul([
          '<code>DESIGN.md</code> following the lesson 75 template: quantified requirements (SLO), estimation (peak requests/second, 5-year data, total DB connections), design, <em>measured</em> bottlenecks, trade-offs, risks.',
          '<strong>Cache</strong> for the search/book-detail queries: cache-aside + TTL with jitter + anti-stampede; hit ratio figures and the reduction in DB load.',
          '<strong>Idempotency-Key</strong> for <code>POST /loans</code> with a parallel test; <strong>optimistic locking</strong> for the last copy with a contention test.',
          '<strong>Load tests</strong> (k6/hey) at 2–3× the expected peak; <strong>chaos testing</strong>: stop Redis, the notification service, Kafka; duplicate and reorder events. Each scenario has a write-up: expectation, observation, fix.',
          'A dashboard + alerts based on the SLO (lesson 62), tracing across gateway → monolith → service → Kafka (lesson 61).',
          '<strong>ADRs</strong> for every major decision (at least 6): why hexagonal in lending; why a modulith; why extract notification; the choice of outbox/relay type; choreography vs orchestration; CQRS or not; Eureka/Config Server or not; the cache TTL.',
        ]),

        h('3. Suggested structure'),
        code(J`
library/
├── library-app/                       (modular monolith)
│   └── src/main/java/com/acme/library/
│       ├── LibraryApplication.java
│       ├── catalog/   members/   lending/ (domain, application, adapter, package-info.java)
│       └── notification/ (if NOT yet extracted; after extraction only the client/ACL remains)
├── notification-service/              (the extracted service)
├── api-gateway/
├── compose.yaml, k8s/                 (lessons 65, 67)
├── docs/
│   ├── CONTEXT-MAP.md   DESIGN.md
│   ├── adr/ 0001-hexagonal-lending.md  0002-modulith.md  0003-extract-notification.md  ...
│   ├── modules/  (PlantUML + canvas generated by Documenter)
│   └── chaos/    (write-up of each scenario)
└── benchmarks/  (k6, cache/load results)
`, { lang: 'text' }),

        h('4. Implementation roadmap'),
        table(['Stage', 'Tasks', 'Suggested time'], [
          ['1', 'Context map, hexagonal + DDD for lending, fake-based tests, ArchUnit', '7 hours'],
          ['2', 'Spring Modulith: split modules, verify, events, registry, module tests, Documenter', '6 hours'],
          ['3', 'Extract notification, gateway, fault-tolerant HTTP client, Compose/kind, CI', '7 hours'],
          ['4', 'Outbox + Kafka, idempotent consumer, DLT, contract tests', '6 hours'],
          ['5', 'Borrow-a-book saga + read model + stuck-saga handling', '6 hours'],
          ['6', 'Cache, idempotency key, locking, load tests, chaos testing, SLO, DESIGN.md and ADRs', '6 hours'],
        ]),

        h('5. Self-assessment criteria'),
        ul([
          'Deliberately breaking a rule (importing Spring into the domain, accessing <code>lending.internal</code> from another module, creating a cycle) makes the <strong>architecture test go red</strong> in CI.',
          'The lending business tests run without Spring and fast; swapping the persistence adapter for a fake requires no change to the use cases.',
          'With the notification service stopped: borrowing a book still succeeds (eventual consistency); when it is started again, the notification arrives with exactly one effective result even if the message is delivered several times.',
          'Kill the relay/consumer midway and send duplicate messages: no wrong data, no orphan records in the view.',
          'Saga: the success path, out of stock, quota exceeded, and a stuck saga are all tested; two copies are never reserved for one loan.',
          'There are before/after numbers for the cache and for improvements from load testing; the SLO has a dashboard and alerts; each chaos scenario has a write-up.',
          'Each ADR states the <em>context, alternatives, reasoning, consequences</em>; at least one ADR says "we do NOT use X because…" (for example no Eureka, no event sourcing).',
          'No business logic in the gateway; no database shared between the monolith and the extracted service.',
        ]),
        h3('Extensions'),
        ul([
          'Extract <code>catalog</code> too, as a service with its own search read model (OpenSearch/Elasticsearch or PostgreSQL full-text) updated through events.',
          'Try Debezium + Outbox Event Router for one flow and compare it with the hand-written relay (latency, operations, ordering).',
          'Try event sourcing for exactly one aggregate (for example <code>Fine</code>) and record the real cost.',
          'Deploy a canary with Argo Rollouts and automatic rollback driven by the SLO (lessons 66, 67).',
          'Write the API contract in OpenAPI + backward-compatibility checks in CI.',
        ]),
      ],
      summary: [
        'Library now has a deliberate architecture: boundaries are checked automatically, the domain is separated from technology, asynchronous communication is reliable, and every major decision has a reason and numbers.',
        'The most important thing you take away: knowing when NOT to use something (hexagonal for CRUD, early microservices, CQRS/event sourcing by default) matters as much as knowing how to use it.',
        'Phase 11 (AI & modern, optional): integrate language models into Java applications with Spring AI.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

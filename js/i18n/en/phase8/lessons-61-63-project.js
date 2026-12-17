(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 61 ───────────────────────── */
    61: {
      time: '150 min', level: 'Advanced',
      goals: [
        'Distinguish logs, metrics and traces, and understand which question each one answers',
        'Configure Micrometer and Actuator in Spring Boot 4; create custom metrics and observations',
        'Enable distributed tracing with OpenTelemetry (OTLP); sampling; correlate logs with traces (traceId)',
        'Understand cardinality, sampling cost, and context propagation across async threads and HTTP/Kafka',
      ],
      blocks: [
        h('1. Observability: the three pillars'),
        p('<strong>Observability</strong> is the ability to understand what is happening <em>inside</em> a system purely from the data it emits, especially for failures you never predicted. There are three kinds of signals:'),
        table(['Signal', 'What it is', 'Question it answers', 'Example'], [
          ['<strong>Metric</strong>', 'Aggregated measurements over time (cheap, small)', '"<em>Is there</em> a problem? How bad is it? What is the trend?"', 'Requests/second, error rate, p95, pool size, heap'],
          ['<strong>Log</strong>', 'Discrete events with context', '"<em>What happened</em> at this moment?"', '"Could not send mail for loan L1"'],
          ['<strong>Trace</strong>', 'The journey of ONE request across multiple services, split into timed spans', '"<em>Where is it slow/broken</em> along the way?"', 'API → isbn-service (180 ms) → DB (12 ms) → Kafka'],
        ]),
        code(J`
Alert (metric): "5xx error rate > 5%"  ──►  open the trace of a failed request: "isbn-service span took 5 s then timed out"
                                        ──►  open the log with the same traceId: "ISBN service failed, using reduced data"
`, { lang: 'text', title: 'Typical investigation flow: metric → trace → log' }),
        tip('Unlike tests (lessons 59–60), which prove the system is correct <em>before</em> deployment, observability shows you how the system actually behaves <em>after</em> deployment. You need both.'),

        h('2. Actuator, Micrometer: the metrics foundation'),
        p('<strong>Micrometer</strong> is the "SLF4J of metrics": a common API for recording measurements, with many <em>registries</em> that export to different systems (Prometheus, OTLP, Datadog…). Spring Boot Actuator auto-configures Micrometer and attaches a large number of metrics out of the box.'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-actuator</artifactId>
</dependency>
<dependency>
  <groupId>io.micrometer</groupId>
  <artifactId>micrometer-registry-prometheus</artifactId>             <!-- required for the /actuator/prometheus endpoint to exist -->
</dependency>
`, { lang: 'xml' }),
        code(J`
management:
  endpoints:
    web:
      exposure:
        include: health,info,metrics,prometheus          # by default only "health" is exposed over HTTP
  metrics:
    distribution:
      percentiles-histogram:
        http.server.requests: true                       # export a histogram so Prometheus can compute p95/p99 (lesson 62)
`, { lang: 'yaml' }),
        note('In Boot 4 there is a <code>spring-boot-starter-micrometer-metrics</code> starter (for Micrometer Metrics) and a <code>spring-boot-starter-opentelemetry</code> starter (for OpenTelemetry); the documentation does not state clearly which libraries they pull in, so check with <code>./mvnw dependency:tree</code>. One registry on the classpath is enough for Boot to configure it. Property names such as <code>percentiles-histogram</code> should be checked against the "Common Application Properties" appendix of Boot 4.2.'),
        code(J`
curl http://localhost:8080/actuator/metrics                                     # list of metric names
curl "http://localhost:8080/actuator/metrics/http.server.requests?tag=status:200"
curl http://localhost:8080/actuator/prometheus                                  # text format for Prometheus
`, { lang: 'bash' }),
        table(['Built-in metrics (group)', 'What it tells you'], [
          ['<code>http.server.requests</code>, <code>http.client.requests</code>', 'Count and duration of incoming/outgoing requests, by <code>uri</code>, <code>method</code>, <code>status</code>, <code>outcome</code>'],
          ['<code>jvm.*</code>', 'Memory, GC, threads (including virtual threads), loaded classes'],
          ['<code>system.*</code>, <code>process.*</code>, <code>disk.*</code>', 'CPU, uptime, disk'],
          ['<code>jdbc.connections.*</code> (and pool metrics)', 'Number of active/idle/max connections: check the real names at <code>/actuator/metrics</code> because they depend on the version'],
          ['<code>hibernate.*</code>', 'Hibernate statistics: <strong>requires</strong> <code>hibernate.generate_statistics=true</code>'],
          ['<code>cache.*</code>', 'Cache hits/misses (<code>cache.gets</code> with the <code>result</code> tag, lesson 44)'],
          ['<code>logback.events</code>', 'Number of log lines per level: a sudden spike in ERROR is an early signal'],
          ['<code>application.started.time</code>, <code>application.ready.time</code>', 'Startup time'],
          ['Kafka, RabbitMQ, executor, Tomcat (<code>tomcat.*</code> requires <code>server.tomcat.mbeanregistry.enabled=true</code>)', 'Per-component metrics when enabled'],
        ]),
        warn('<strong>Protect the endpoints</strong> (lessons 37, 47): <code>/actuator/prometheus</code> exposes a lot of operational information. Expose it on a separate management port (<code>management.server.port</code>) or allow it only from the Prometheus network; never make it public on the Internet. If you have Spring Security and do not define your own <code>SecurityFilterChain</code>, all actuator endpoints except <code>/health</code> are already locked down.'),

        h('3. Custom metrics'),
        p('Technical metrics (CPU, heap) tell you whether the machine is healthy; <strong>business metrics</strong> tell you whether the <em>product</em> is healthy: "how many loans per minute?", "how many loans are overdue?".'),
        code(J`
@Component
class LoanMetrics {

    private final Counter created;
    private final Timer borrowTimer;
    private final AtomicLong overdue = new AtomicLong();

    LoanMetrics(MeterRegistry registry) {
        this.created = Counter.builder("library.loans.created")
                .description("Number of loans created")
                .register(registry);
        this.borrowTimer = Timer.builder("library.loans.borrow.duration")
                .description("Time taken to process a borrow operation")
                .publishPercentileHistogram()
                .register(registry);
        Gauge.builder("library.loans.overdue", overdue, AtomicLong::get)      // gauge = instantaneous value, can go up and down
                .description("Number of loans currently overdue")
                .register(registry);
    }

    void loanCreated() { created.increment(); }
    <T> T timeBorrow(Supplier<T> action) { return borrowTimer.record(action); }
    void setOverdue(long value) { overdue.set(value); }
}
`),
        table(['Type', 'Used for', 'Example'], [
          ['<strong>Counter</strong>', 'A value that only increases (counting events)', 'Number of loans, number of errors'],
          ['<strong>Gauge</strong>', 'An instantaneous value that goes up and down', 'Queue size, number of overdue loans'],
          ['<strong>Timer</strong>', 'Duration + count; has percentiles/histogram', 'Borrow processing time'],
          ['<strong>DistributionSummary</strong>', 'Distribution of a quantity that is not time', 'Response size, number of items per order'],
        ]),
        warn('<strong>A gauge that queries the DB on every scrape</strong> (for example <code>() -> loans.countOverdue()</code>) will hit the database 4 times/minute per instance forever, and if it is slow it can make the scrape time out. <em>Update the value on a schedule</em> (<code>@Scheduled</code>, lesson 57) into an <code>AtomicLong</code> as above and let the gauge only read that variable.'),
        h3('Cardinality: the most expensive pitfall of metrics'),
        p('Every combination of tag values creates <strong>its own time series</strong>. A tag that accepts unbounded values makes the memory and cost of the metrics system explode.'),
        table(['Good tags (low cardinality, a few values)', 'Bad tags (high cardinality, unbounded)'], [
          ['<code>method</code>, <code>status</code>, <code>outcome</code>, <code>region</code>, <code>itemType</code>', '<code>userId</code>, <code>loanId</code>, <code>email</code>, full URLs containing ids, error messages'],
          ['<code>uri</code> as a <em>template</em>: <code>/api/items/{id}</code>', '<code>uri</code> as the real path: <code>/api/items/3f2a-…</code> (one series per id!)'],
        ]),
        note('Micrometer has two kinds of keys: <strong>low cardinality</strong> (goes into both metrics and traces) and <strong>high cardinality</strong> (goes into traces only). Per-request information such as <code>userId</code> belongs only in the high-cardinality kind (section 4) and must never be a metric tag. Also do not put personal data (PII) into tags or trace attributes.'),

        h('4. Observation API: record once, get both metrics and traces'),
        p('Instead of calling a timer and creating a span separately, you describe <strong>one observation</strong>; handlers turn it into metrics, spans and logs depending on configuration:'),
        code(J`
@Service
class LoanService {
    private final ObservationRegistry observations;
    LoanService(ObservationRegistry observations) { this.observations = observations; }

    LoanResponse borrow(UUID memberId, UUID itemId) {
        return Observation.createNotStarted("library.borrow", observations)
                .lowCardinalityKeyValue("channel", "api")                        // → metric AND trace
                .highCardinalityKeyValue("memberId", memberId.toString())         // → trace ONLY
                .observe(() -> doBorrow(memberId, itemId));
    }
}
`),
        code(J`
// Declaring it with an annotation
management:
  observations:
    annotations:
      enabled: true                       # also requires AspectJ: spring-boot-starter-aspectj

@Observed(name = "library.report", contextualName = "overdue-report")
public List<OverdueRow> overdueReport() { … }
`),
        ul([
          'Boot automatically registers <code>ObservationPredicate</code>, <code>GlobalObservationConvention</code>, <code>ObservationFilter</code> and <code>ObservationHandler</code> beans; there is an <code>ObservationRegistryCustomizer</code> for customization.',
          '<code>@Observed</code> works through AOP (proxies: the self-invocation trap from lesson 22 applies). <strong>Do not put it on methods that are already measured automatically</strong> (controllers, built-in <code>@Scheduled</code>…) or they will be measured twice.',
          'Common tags for every observation: <code>management.observations.key-values.region=asia-southeast</code>; disable by prefix: <code>management.observations.enable.spring.security=false</code>.',
        ]),

        h('5. Tracing with OpenTelemetry'),
        p('A request travels through multiple services. A <strong>trace</strong> attaches one <code>traceId</code> to the whole journey; each step is a <strong>span</strong> (with a duration, attributes, and parent–child relationships). A service passes the <code>traceId</code> to the next service through a header (the W3C <code>traceparent</code> standard).'),
        code(J`
GET /api/items (traceId=4bf9…)                            ← root span (Library API)       320 ms
 ├─ SELECT items … (JDBC)                                     ← child span                    12 ms
 ├─ GET isbn-service /books/…  (RestClient)                  ← child span                   180 ms
 │    └─ [isbn-service] GET /books/{isbn}                    ← span in another service, SAME traceId
 └─ kafka send loan-events                                    ← child span                     4 ms
`, { lang: 'text' }),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-opentelemetry</artifactId>        <!-- OTel tracing + export via OTLP -->
</dependency>
`, { lang: 'xml' }),
        code(J`
management:
  tracing:
    sampling:
      probability: 1.0                                  # BY DEFAULT ONLY 10% OF REQUESTS ARE SAMPLED; for learning/dev use 1.0 (100%)
  opentelemetry:
    tracing:
      export:
        otlp:
          endpoint: http://localhost:4318/v1/traces     # where to send (OpenTelemetry Collector, Tempo, Jaeger…)
    resource-attributes:
      service.name: library-api                         # service name shown in the tracing tool
`, { lang: 'yaml' }),
        ul([
          '<strong>Sampling:</strong> by default Boot records only <strong>10%</strong> of requests (<code>management.tracing.sampling.probability</code>). Use 100% for learning/dev; production typically uses 1–10% (or "tail" sampling at the Collector: keep every failed/slow trace). Full tracing of every request at high traffic is very expensive.',
          '<strong>OTLP</strong> (OpenTelemetry Protocol) is the standard protocol for sending traces/metrics/logs to an <em>OpenTelemetry Collector</em> or directly to a backend (Grafana Tempo, Jaeger, Zipkin…). Use <code>management.opentelemetry.otlp.endpoint</code> for all three signals and override it per type; the standard <code>OTEL_*</code> environment variables are also mapped to properties (for example <code>OTEL_TRACES_SAMPLER</code>, <code>OTEL_EXPORTER_OTLP_ENDPOINT</code>): see the OpenTelemetry section of the Boot 4.2 documentation.',
          '<strong>Zipkin/Brave:</strong> there is a separate <code>spring-boot-starter-zipkin</code> starter if you use Zipkin.',
          'Boot 4 renamed some tracing properties (for example <code>management.tracing.enabled</code> → <code>management.tracing.export.enabled</code>): use <code>spring-boot-properties-migrator</code> when upgrading (lesson 31).',
        ]),
        warn('<strong>Tracing data is sensitive:</strong> span attributes can contain parameters, URLs and table names. Do not put passwords, tokens or PII into attributes/baggage; control who can view traces; set a retention period.'),
        h3('Correlating logs with traces'),
        p('When Micrometer Tracing is present, Boot automatically adds <code>traceId</code> and <code>spanId</code> to the MDC and to the log line:'),
        code(J`
2026-12-04T09:30:01.123+07:00  INFO 4120 --- [library] [nio-8080-exec-3] [803B448A0489F84084905D3093480352-3425F23BB2432450] c.e.library.loan.LoanService : Loan created id=…
`, { lang: 'text', title: 'A log line with a correlation id' }),
        code(J`
# Custom correlation format (note the trailing space, intentional)
logging.pattern.correlation=[§{spring.application.name:},%X{traceId:-},%X{spanId:-}]
logging.include-application-name=false
`, { lang: 'properties' }),
        ul([
          'From a trace you spot a slow span → copy the <code>traceId</code> → find exactly the log lines of that request (lesson 62 does this in Grafana). From an error log line → jump to the trace.',
          '<strong>You no longer need a hand-written <code>RequestIdFilter</code></strong> (lesson 37) once tracing is in place: the <code>traceId</code> takes over the role of the <code>requestId</code> and automatically flows across services. You can return the <code>traceId</code> in a response header/<code>ProblemDetail</code> so users can report errors.',
        ]),

        h('6. Context propagation: where traces often break'),
        table(['Where', 'Problem', 'How to handle it'], [
          ['<strong>HTTP client</strong>', 'A hand-created client does not propagate trace headers', 'Build the client from the Boot-configured <code>RestClient.Builder</code>/<code>WebClient.Builder</code> (lesson 51)'],
          ['<strong><code>@Async</code> / executor</strong>', 'ThreadLocals (MDC, trace) do not carry over to the new thread', '<code>spring.task.execution.propagate-context=true</code> for the auto-configured executor; or a <code>ContextPropagatingTaskDecorator</code> bean for a hand-created executor'],
          ['<strong>Reactive</strong> (lesson 53)', 'Context lives in the Reactor Context', '<code>spring.reactor.context-propagation=auto</code>'],
          ['<strong>Kafka/RabbitMQ</strong>', 'The trace must travel in message headers', 'Enable observation on the template/listener (properties such as <code>spring.kafka.template.observation-enabled</code>, <code>spring.kafka.listener.observation-enabled</code>: check the names in the Boot 4.2 docs) so the trace links producer ↔ consumer'],
          ['<strong>JDBC</strong>', 'No built-in span for each SQL statement', 'Use the <em>datasource-micrometer</em> project (it has a Spring Boot starter) to add spans/metrics for queries'],
          ['<strong>Virtual threads</strong> (lesson 58)', 'MDC/ThreadLocal still follow the thread but switching is much cheaper', 'Still use the context propagation mechanisms above when handing off between threads'],
        ]),

        h('7. Running the whole stack locally'),
        code(J`
# An "all-in-one" container for learning: OTLP receiver + Prometheus + Loki + Tempo + Grafana
docker run -p 3000:3000 -p 4317:4317 -p 4318:4318 --rm -ti grafana/otel-lgtm
# Grafana: http://localhost:3000   (the default login is listed on the image's page; for learning machines only)
# OTLP HTTP: http://localhost:4318      OTLP gRPC: http://localhost:4317
`, { lang: 'bash' }),
        note('The <code>grafana/otel-lgtm</code> image bundles the OpenTelemetry Collector, Prometheus, Loki, Tempo and Grafana, which is very convenient for trying out traces on a personal machine. For specific ports and behavior, see the image README, and do not use it in a real environment. Lesson 62 sets up each component separately so you understand each part.'),
        h3('Testing metrics'),
        code(J`
@Test
void borrowIncrementsCounter() {
    var registry = new SimpleMeterRegistry();                         // in-memory registry, no Spring needed
    var metrics = new LoanMetrics(registry);

    metrics.loanCreated();
    metrics.loanCreated();

    assertThat(registry.get("library.loans.created").counter().count()).isEqualTo(2.0);
}
`),
        tip('Test <em>what is being measured</em> (the counter increments at the right time), not Micrometer itself. For tracing, the <code>spring-boot-micrometer-tracing-test</code> test module provides test tooling; check it against the Boot 4.2 documentation.'),
      ],
      summary: [
        'Metrics (is there a problem?), traces (where?), logs (what happened?): use them together, linked by <code>traceId</code>.',
        'Micrometer + Actuator: <code>/actuator/prometheus</code> needs <code>micrometer-registry-prometheus</code> and the exposure must be enabled; business metrics with Counter/Gauge/Timer; a gauge must not call the DB on every scrape.',
        'Cardinality: tags must have few values; <code>userId</code>/<code>loanId</code> belong only in the trace high-cardinality keys.',
        'The Observation API records once and produces both metrics and traces; <code>@Observed</code> needs <code>management.observations.annotations.enabled=true</code> + AspectJ.',
        'OpenTelemetry (<code>spring-boot-starter-opentelemetry</code>, OTLP); default sampling is 10%; logs automatically get <code>traceId</code>/<code>spanId</code>; watch out for broken traces in async code, hand-created clients and messaging.',
      ],
      exercises: [
        { title: 'Business metrics', desc: 'Add <code>library.loans.created</code> (Counter), <code>library.loans.borrow.duration</code> (Timer with histogram) and <code>library.loans.overdue</code> (Gauge updated on a schedule). Open <code>/actuator/prometheus</code> and find them; create a few loans and watch the counts.', hint: 'Dotted Micrometer metric names become underscores in Prometheus (<code>library_loans_created_total</code>).' },
        { title: 'Hunt high-cardinality tags', desc: 'Deliberately use <code>loanId</code> as a metric tag, create 5,000 loans and count the time series in <code>/actuator/prometheus</code>. Then switch to the observation high-cardinality key and count again.', hint: 'Count lines: <code>curl -s …/actuator/prometheus | grep -c library_loans</code>.' },
        { title: 'End-to-end trace', desc: 'Run <code>grafana/otel-lgtm</code>, enable 100% tracing, and call <code>GET /api/items/{id}</code> which looks up isbn-service. Find the trace in Grafana (Tempo) and confirm there is an outgoing HTTP span and a span in isbn-service with the same <code>traceId</code>. Match the <code>traceId</code> against the log line.', hint: 'Both services need the same OTLP configuration; the HTTP client must be built from the Boot builder.' },
        { title: 'Broken trace in @Async', desc: 'Call an <code>@Async</code> method and observe the trace/log losing the <code>traceId</code>. Enable <code>spring.task.execution.propagate-context=true</code> and confirm the trace is connected again.', hint: 'For a hand-created executor, use a <code>ContextPropagatingTaskDecorator</code> bean.' },
      ],
      quiz: [
        { q: 'Which question does a metric answer best?', options: ['Which line of code caused the error?', 'What is the current 5xx error rate and its trend?', 'What is the value of variable X in a specific request?', 'Who authored the commit?'], answer: 1, explain: 'A metric is an aggregated measurement over time; per-request details live in traces/logs.' },
        { q: 'Why must <code>loanId</code> not be used as a metric tag?', options: ['It is too long', 'Each value creates a new time series: cardinality explodes and overloads the metrics system', 'Micrometer does not allow strings', 'Prometheus cannot read UUIDs'], answer: 1, explain: 'Put per-request values only in the high-cardinality keys of the trace.' },
        { q: 'What percentage of requests does Spring Boot sample for tracing by default?', options: ['100%', '10%', '1%', '0%'], answer: 1, explain: 'Adjust it with <code>management.tracing.sampling.probability</code>; dev usually sets 1.0.' },
        { q: 'Why is a gauge that runs a DB query directly every time it is read a bad idea?', options: ['Gauges do not support lambdas', 'Every Prometheus scrape queries the DB again: constant extra load, and it can make the scrape slow or time out', 'Gauges only accept integers', 'It causes a memory leak'], answer: 1, explain: 'Update an AtomicLong on a schedule and let the gauge read that variable.' },
      ],
    },

    /* ───────────────────────── LESSON 62 ───────────────────────── */
    62: {
      time: '140 min', level: 'Advanced',
      goals: [
        'Set up Prometheus + Grafana + Loki with Docker Compose and connect them to a Spring Boot application',
        'Write basic PromQL for RED (Rate, Errors, Duration) and JVM/pool indicators',
        'Design dashboards and alerts based on symptoms users actually experience',
        'Collect centralized logs with Loki: labels, LogQL, linking with traces',
      ],
      blocks: [
        h('1. The big picture'),
        code(J`
 ┌──────────────┐  /actuator/prometheus   ┌──────────────┐          ┌──────────────┐
 │ Library API  │◄──── scrape (pull) ─────│  Prometheus  │◄─query───│   Grafana    │ charts, dashboards
 │ (Spring Boot)│                         │(metric store)│          │              │◄── logs ── Loki
 │              │──── OTLP traces ───────►  Collector/Tempo ────────►              │◄── traces ─ Tempo
 │              │──── logs (JSON, stdout) ──► Alloy/appender ──► Loki (log store)
 └──────────────┘                         └──────┬───────┘
                                                 └─ alert rules ──► Alertmanager ──► Slack / email / PagerDuty
`, { lang: 'text' }),
        table(['Component', 'Role', 'Common port'], [
          ['<strong>Prometheus</strong>', 'Periodically <em>pulls</em> (scrapes) metrics from endpoints; stores time series; PromQL query language; evaluates alert rules', '9090'],
          ['<strong>Grafana</strong>', 'Visualization: dashboards, exploration, alerts; connects multiple data sources', '3000'],
          ['<strong>Loki</strong>', 'A lightweight log store that indexes only <em>labels</em> (no full-text indexing)', '3100'],
          ['<strong>Alertmanager</strong>', 'Groups, deduplicates and routes alerts to receiving channels', '9093'],
        ]),

        h('2. Docker Compose for the observability environment'),
        code(J`
services:
  prometheus:
    image: prom/prometheus:latest                     # production: pin a specific version
    ports: ["9090:9090"]
    volumes:
      - ./observability/prometheus.yml:/etc/prometheus/prometheus.yml
      - ./observability/alerts.yml:/etc/prometheus/alerts.yml
    extra_hosts:
      - "host.docker.internal:host-gateway"           # so the container can reach the app running on the host machine (Linux; Docker Desktop already has it)

  loki:
    image: grafana/loki:3.7.0                         # version per the Loki docs at the time of writing; use the newest one you have verified
    ports: ["3100:3100"]

  grafana:
    image: grafana/grafana:latest
    ports: ["3000:3000"]
    volumes:
      - ./observability/grafana/provisioning:/etc/grafana/provisioning     # pre-provisioned data sources & dashboards
    depends_on: [prometheus, loki]
`, { lang: 'yaml', title: 'compose.observability.yaml' }),
        code(J`
# observability/prometheus.yml
global:
  scrape_interval: 15s                                # default is 1 minute

rule_files:
  - /etc/prometheus/alerts.yml

scrape_configs:
  - job_name: library-api
    metrics_path: /actuator/prometheus                # the default is /metrics so you MUST override it
    static_configs:
      - targets: ["host.docker.internal:8080"]        # the app runs on the host machine
        labels:
          env: dev
`, { lang: 'yaml', title: 'prometheus.yml' }),
        code(J`
# observability/grafana/provisioning/datasources/datasources.yml
apiVersion: 1
datasources:
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090                       # inside the Docker network: use the SERVICE NAME, not localhost
    isDefault: true
  - name: Loki
    type: loki
    access: proxy
    url: http://loki:3100
`, { lang: 'yaml', title: 'Pre-provisioned data sources for Grafana' }),
        ul([
          '<strong>Prometheus pulls; the application does not push.</strong> This means Prometheus must be able to <em>reach</em> the application endpoint; in Kubernetes use service discovery instead of <code>static_configs</code> (lesson 67).',
          'In a Docker network containers call each other by <strong>service name</strong> (<code>http://loki:3100</code>), not <code>localhost</code>; an application running outside Docker uses <code>host.docker.internal</code>.',
          '<strong>Provisioning</strong> (setting configuration through files) lets Grafana be rebuilt from scratch repeatably: data sources, dashboards and alerts live in Git instead of being clicked together.',
          'The ports and images here are for development. Production needs durable storage (volumes), secured access, and configured retention.',
        ]),
        warn('Check that Prometheus is <strong>scraping successfully</strong>: open <code>http://localhost:9090/targets</code> and look for the <code>UP</code> state. If it is <code>DOWN</code>, the usual causes are: <code>prometheus</code> is not listed in <code>management.endpoints.web.exposure.include</code>, a wrong port/path, or the container cannot reach the host machine.'),

        h('3. PromQL: querying metrics'),
        p('The <strong>RED</strong> method for request-serving services: <strong>R</strong>ate, <strong>E</strong>rrors, <strong>D</strong>uration. The <strong>USE</strong> method for resources (pool, CPU, memory): <strong>U</strong>tilization, <strong>S</strong>aturation, <strong>E</strong>rrors.'),
        code(J`
# Rate: requests per second, per endpoint (uri as a template)
sum by (uri) (rate(http_server_requests_seconds_count[5m]))

# Errors: ratio of 5xx responses
sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m]))
  / sum(rate(http_server_requests_seconds_count[5m]))

# Duration: p95 (requires percentiles-histogram enabled for http.server.requests, lesson 61)
histogram_quantile(0.95, sum by (le) (rate(http_server_requests_seconds_bucket[5m])))

# Average duration
rate(http_server_requests_seconds_sum[5m]) / rate(http_server_requests_seconds_count[5m])

# Business metric (lesson 61): loans per minute
rate(library_loans_created_total[5m]) * 60
`, { lang: 'text', title: 'PromQL for RED' }),
        ul([
          '<code>rate(x[5m])</code> computes the per-second rate of increase of a counter over a 5-minute window; <strong>always use <code>rate</code> with counters</strong>, never plot the raw value (it only goes up).',
          '<code>sum by (uri)</code> aggregates series by label; <code>histogram_quantile</code> computes percentiles from histogram buckets.',
          '<strong>Do not use averages to talk about user experience</strong>: the 1% of very slow requests is hidden by the average. Look at p95/p99.',
          'The real metric names are in <code>/actuator/prometheus</code>: dotted Micrometer names (<code>http.server.requests</code>) become underscores with suffixes added (<code>_seconds_count</code>, <code>_bucket</code>…). For JVM/pool/cache, read the real names there instead of guessing (for example, connection pool metrics differ between versions).',
        ]),
        code(J`
# A few resource queries (check the real names in your own /actuator/prometheus)
jvm_memory_used_bytes{area="heap"} / jvm_memory_max_bytes{area="heap"}       # heap fullness
rate(jvm_gc_pause_seconds_sum[5m])                                           # GC time per second
jvm_threads_live_threads                                                     # number of threads
`, { lang: 'text' }),

        h('4. Dashboards and alerts'),
        h3('Dashboards: tell a story'),
        ul([
          '<strong>Top row: overall health</strong> (RED): requests/second, error rate, p95, with SLO thresholds.',
          '<strong>Middle row: dependencies</strong>: isbn-service call time, Kafka lag, DB, cache hit ratio.',
          '<strong>Bottom row: resources</strong>: heap, GC, threads, connection pool, CPU.',
          '<strong>Business</strong>: loans per minute, overdue count: a business anomaly is often the earliest signal.',
          'Manage dashboards <strong>as code</strong> (provisioned JSON files) and review them like code.',
        ]),
        h3('Alerts: based on symptoms, not causes'),
        code(J`
# observability/alerts.yml
groups:
  - name: library-api
    rules:
      - alert: HighErrorRate
        expr: |
          sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m]))
            / sum(rate(http_server_requests_seconds_count[5m])) > 0.05
        for: 5m                                          # must persist for 5 minutes before firing: avoids alerting on transient noise
        labels: { severity: page }
        annotations:
          summary: "5xx error rate above 5% for 5 minutes"
          runbook: "https://wiki.example.com/runbooks/library-high-error-rate"

      - alert: SlowRequests
        expr: histogram_quantile(0.95, sum by (le) (rate(http_server_requests_seconds_bucket[5m]))) > 0.5
        for: 10m
        labels: { severity: ticket }
        annotations:
          summary: "p95 above 500 ms for 10 minutes"

      - alert: InstanceDown
        expr: up{job="library-api"} == 0
        for: 2m
        labels: { severity: page }
        annotations:
          summary: "Cannot scrape the instance (crashed or lost network)"
`, { lang: 'yaml' }),
        table(['Do alert on', 'Do not'], [
          ['<strong>Symptoms users experience</strong>: rising errors, slowness, unavailability, SLO about to run out', 'Potential causes: "CPU 80%", "heap 70%" (which may be perfectly normal)'],
          ['A <strong>runbook</strong> attached: what to do when you see this alert', 'Alerts nobody knows how to handle'],
          ['A <code>for</code> condition to avoid noise', 'Alerts that flap constantly: people learn to ignore them ("alert fatigue")'],
          ['Severity levels: <strong>page</strong> (wakes someone up) only for things needing immediate action; the rest are <strong>tickets</strong>', 'Everything is a "page"'],
        ]),
        note('<strong>SLI/SLO</strong>: an SLI is a quality indicator (ratio of successful requests, p95); an SLO is the target (99.5% of requests succeed over 30 days). The remainder that is allowed to fail is the <strong>error budget</strong>: alerting when the budget is burned too fast is the most meaningful way to alert. Alertmanager (port 9093) groups, deduplicates and routes alerts to Slack/email/PagerDuty.'),

        h('5. Centralized logs with Loki'),
        p('With many instances and many services, a dying container takes its logs with it if you only write local files. Logs must be <strong>collected in one searchable place</strong>. The 12-factor principle (lessons 32, 37): the application writes logs to <strong>stdout</strong>, and the infrastructure collects them.'),
        code(J`
logging:
  structured:
    format:
      console: ecs                              # structured JSON logs (lesson 37): easy to filter by field in Loki
`, { lang: 'yaml' }),
        table(['Ways to get logs into Loki', 'Notes'], [
          ['<strong>Grafana Alloy</strong> reads container/file logs and pushes them to Loki', 'The approach used in the current Loki documentation Docker examples; (promtail is an older tool, check its support status)'],
          ['A <strong>Logback appender</strong> (for example <code>loki-logback-appender</code>) pushes directly to <code>http://loki:3100/loki/api/v1/push</code>', 'Simple for small projects; the app depends on Loki being alive (needs buffering/retry)'],
          ['<strong>The platform</strong> (Kubernetes + a collection agent as a DaemonSet)', 'Common in production (lesson 67)'],
        ]),
        warn('<strong>Loki labels must have few values</strong> (<code>app</code>, <code>env</code>, <code>level</code>, <code>job</code>). <strong>Do not use <code>traceId</code>, <code>requestId</code> or <code>userId</code> as labels</strong>: they have unbounded values and wreck Loki performance (the same cardinality lesson as with metrics). Those belong in the <em>content</em> of the log line, found with filters.'),
        code(J`
# LogQL
{app="library-api", env="dev"}                                   # select the log stream by labels
{app="library-api"} |= "ERROR"                                   # contains the string ERROR
{app="library-api"} | json | level="ERROR"                       # parse JSON then filter by field
{app="library-api"} | json | traceId="803B448A0489F84084905D3093480352"     # FIND by traceId (in the content, not a label)
sum(count_over_time({app="library-api"} |= "ERROR" [5m]))        # number of error lines in 5 minutes (for charting)
`, { lang: 'text' }),
        ul([
          '<strong>Linking log ↔ trace in Grafana:</strong> configure a <em>derived field</em> on the Loki data source to turn the <code>traceId</code> in a log line into a link that opens the trace directly in Tempo (and vice versa).',
          '<strong>Do not log sensitive data</strong> (lesson 37): centralized logs are viewed by many people and kept for a long time; set retention and access control.',
          '<strong>Measure the cost:</strong> log volume grows with traffic; DEBUG-level logging in production is a common reason bills spike.',
        ]),
        tip('Investigation flow: the dashboard shows p95 rising at 09:30 → click that time range into Loki and filter <code>level=ERROR</code> → grab the <code>traceId</code> → open the trace in Tempo and see the slow <code>isbn-service</code> span → find the cause in minutes instead of hours.'),
      ],
      summary: [
        'Prometheus pulls metrics from <code>/actuator/prometheus</code>; Grafana visualizes; Loki stores logs; Alertmanager routes alerts. Provisioning turns configuration into files.',
        'PromQL: <code>rate</code> for counters, <code>sum by</code>, <code>histogram_quantile</code> for p95; RED for services, USE for resources.',
        'Dashboards tell a story (RED → dependencies → resources → business); alerts are symptom-based, with <code>for</code>, a runbook, and page/ticket severity levels.',
        'Logs: JSON to stdout, collected into Loki; labels with few values, traceId in the content; link log ↔ trace.',
      ],
      exercises: [
        { title: 'Build the observability stack', desc: 'Write <code>compose.observability.yaml</code>, <code>prometheus.yml</code> and the datasource provisioning. Start it, check that <code>/targets</code> reports <code>UP</code>, and chart requests/second in Grafana (Explore).', hint: 'If <code>DOWN</code>: check the <code>prometheus</code> exposure and the <code>host.docker.internal</code> address.' },
        { title: 'RED dashboard', desc: 'Create a dashboard with three panels: requests/second by <code>uri</code>, 5xx error rate and p95. Use a load tool (<code>hey</code>) to generate traffic and deliberately create errors (an endpoint that throws 500) to see the error rate rise.', hint: 'Enable <code>percentiles-histogram</code> for <code>http.server.requests</code> before charting p95.' },
        { title: 'Meaningful alerts', desc: 'Add the <code>HighErrorRate</code> and <code>InstanceDown</code> rules; cause errors and shut the application down to watch the alerts move to <code>Pending</code> and then <code>Firing</code> in the Prometheus UI. Write a short runbook (5–8 lines) for each alert.', hint: 'The UI is at <code>http://localhost:9090/alerts</code>.' },
        { title: 'Logs into Loki and jump to the trace', desc: 'Ship the application JSON logs into Loki (Alloy or an appender). Write a LogQL query that finds error lines and filters by <code>traceId</code>; then open the matching trace (lesson 61).', hint: 'Put <code>traceId</code> in the log content, not as a label.' },
      ],
      quiz: [
        { q: 'Why use <code>rate()</code> with counters in PromQL?', options: ['To round numbers', 'A counter only increases; <code>rate</code> gives the per-second rate of change — the meaningful thing to monitor', 'To disable alerts', 'It is required by the syntax'], answer: 1, explain: 'The raw value of a counter only keeps growing and does not tell you whether it is currently fast or slow.' },
        { q: 'What should alerts be based on?', options: ['Every metric above 70%', 'Symptoms users experience (errors, slowness, unavailability), with a runbook and a time condition', 'Lines of code', 'Randomly'], answer: 1, explain: 'Alerting on potential causes is noisy and leads to alert fatigue.' },
        { q: 'Why should <code>traceId</code> not be a Loki label?', options: ['Too long', 'Unbounded values hurt Loki indexing performance/cost; filter in the log line content instead', 'Loki does not support strings', 'Prometheus forbids it'], answer: 1, explain: 'Labels must have low cardinality.' },
        { q: 'In Docker Compose, which address should Grafana use to reach Prometheus?', options: ['<code>http://localhost:9090</code>', '<code>http://prometheus:9090</code> (the service name in the Docker network)', '<code>http://127.0.0.1</code>', 'A public IP address'], answer: 1, explain: 'Inside a container, <code>localhost</code> is the container itself.' },
      ],
    },

    /* ───────────────────────── LESSON 63 ───────────────────────── */
    63: {
      time: '150 min', level: 'Advanced',
      goals: [
        'Have a method for investigating performance incidents: observe → hypothesize → measure → conclude',
        'Record and analyze Java Flight Recorder (JFR); know the new JFR features in JDK 25',
        'Take and read thread dumps (including virtual threads) and heap dumps; find deadlocks, memory leaks and pool exhaustion',
        'Use jcmd, jstat and NMT safely in real environments and containers',
      ],
      blocks: [
        h('1. A method, not guesswork'),
        p('When a system is slow or broken, the most harmful reflex is to <em>guess and fix</em>. The right process:'),
        ol([
          '<strong>Observe the symptoms</strong> with metrics (lessons 61–62): CPU? heap? p99? error rate? pool? Since when, and after which change?',
          '<strong>Classify</strong> into a category (table below) to know which tool to use.',
          '<strong>Form a hypothesis</strong> that is specific and testable.',
          '<strong>Collect evidence</strong> with the right tool (thread dump, JFR, heap dump, trace).',
          '<strong>Confirm</strong> the cause (reproducibly) before fixing; <strong>measure again</strong> after the fix.',
        ]),
        table(['Symptom', 'Common hypotheses', 'First tool'], [
          ['<strong>High CPU</strong>', 'A hot loop, heavy regex/JSON, too much GC, serialization', 'JFR (method profiling), several thread dumps'],
          ['<strong>High latency, low CPU</strong>', 'It is <em>waiting</em>: slow DB, external API, locks, connection pool exhausted, out of threads', 'Traces (lesson 61), thread dump (where are the threads waiting?), pool metrics'],
          ['<strong>Memory growing over time</strong>', 'A leak: static map, listeners, ThreadLocal, unbounded cache (lesson 21)', 'Class histogram (<code>GC.class_histogram</code>), heap dump'],
          ['<strong><code>OutOfMemoryError</code></strong>', 'A leak, heap too small, query result too large, direct memory', 'Automatic heap dump on OOM, GC log'],
          ['<strong>Application hung, not responding</strong>', 'Deadlock, all threads blocked, pool exhausted', 'Thread dump'],
          ['<strong>Periodic pauses</strong>', 'Long GC pauses', 'GC log (<code>-Xlog:gc</code>), JFR (GC events)'],
          ['<strong>Slow startup</strong>', 'Class scanning, bean initialization, DB migrations', 'Startup log, <code>application.started.time</code>, JFR'],
        ]),
        warn('<strong>Measure in a production-like environment.</strong> Performance on your machine with 100 rows of data says nothing about production. Also, every diagnostic tool has a <em>cost</em> and a <em>risk</em> (especially heap dumps): read section 6 carefully before running anything on a real system.'),

        h('2. The foundation tool: jcmd'),
        p('<code>jcmd</code> is a versatile command-line tool shipped with the JDK for sending diagnostic commands to a running JVM. The JDK documentation recommends <strong>jcmd</strong> instead of <code>jmap</code>, <code>jstack</code> and <code>jinfo</code> (which are considered experimental). It must run on the <strong>same machine and as the same user</strong> as the target JVM.'),
        code(J`
jcmd                                         # list Java processes and their pids
jcmd <pid> help                              # list the commands available for that process
jcmd <pid> VM.flags                          # JVM flags in use
jcmd <pid> VM.info
jcmd <pid> GC.heap_info                      # heap status
jcmd <pid> GC.class_histogram | head -30     # count objects by class: which class takes the most?
jstat -gcutil <pid> 1000                     # GC statistics every second (column O = % old gen full; FGC = number of full GCs)
`, { lang: 'bash' }),

        h('3. Thread dumps: a snapshot of every thread'),
        code(J`
jcmd <pid> Thread.print              # print a thread dump to the screen (add -l to see java.util.concurrent locks)
jcmd <pid> Thread.print -l > t1.txt  # TAKE 3 DUMPS 5–10 seconds apart and compare them: one dump is not enough

# Virtual threads (lessons 19, 58): a regular thread dump does NOT list them; use the write-to-file form (check the syntax in the jcmd docs for your JDK)
jcmd <pid> Thread.dump_to_file -format=json threads.json

# Linux: a signal also prints a thread dump to the process stdout:   kill -QUIT <pid>
# Windows: Ctrl+Break in the window running the application
curl http://localhost:8080/actuator/threaddump        # if the threaddump endpoint is exposed (SENSITIVE, lesson 37)
`, { lang: 'bash' }),
        code(J`
"http-nio-8080-exec-12" #52 prio=5 tid=0x… nid=0x… waiting on condition
   java.lang.Thread.State: WAITING (parking)
        at jdk.internal.misc.Unsafe.park(Native Method)
        - parking to wait for  <0x0000000712a3b4c0> (a java.util.concurrent.locks.AbstractQueuedSynchronizer$ConditionObject)
        at com.zaxxer.hikari.util.ConcurrentBag.borrow(ConcurrentBag.java:151)
        at com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:180)
        at org.hibernate.engine.jdbc.connections.internal.DatasourceConnectionProviderImpl.getConnection(…)
        at com.example.library.loan.LoanService.borrow(LoanService.java:44)
`, { lang: 'text', title: 'A thread waiting to get a DB connection' }),
        table(['Thread state', 'Meaning', 'What to look for'], [
          ['<code>RUNNABLE</code>', 'Running (or reading a socket: may actually be waiting on I/O)', 'Many RUNNABLE threads in the same function = a CPU hotspot'],
          ['<code>BLOCKED</code>', 'Waiting to enter a <code>synchronized</code> block', 'Find the thread <em>holding</em> the lock ("locked &lt;0x…&gt;") and what it is doing'],
          ['<code>WAITING</code> / <code>TIMED_WAITING</code>', 'Waiting (park, sleep, wait, I/O with a timeout)', 'Many threads waiting in the same place (HikariPool.getConnection, one lock, one HTTP call) = a bottleneck'],
        ]),
        ul([
          '<strong>Deadlock</strong>: the JVM detects it itself and prints it at the end of the dump: <em>"Found one Java-level deadlock"</em> with the two threads and the locks they hold/wait for (lesson 18).',
          '<strong>Connection pool exhaustion</strong>: dozens of <code>http-nio-*-exec</code> threads all <code>WAITING</code> at <code>HikariPool.getConnection</code> (as in the example), while a few threads hold connections and work slowly (or <em>forgot to close</em> them, or call an external API inside a transaction, lesson 41).',
          '<strong>Take several dumps a few seconds apart</strong>: a thread that "stands still" in the same place across dumps is the culprit; threads that change are just working normally.',
          'Dumps are usually very long; search by your package name (<code>com.example</code>) and by functions that repeat many times.',
        ]),

        h('4. Java Flight Recorder (JFR)'),
        p('<strong>JFR</strong> is an event recorder built into the JVM with very low overhead, low enough to enable <em>even in production</em>. It records: stack samples (method profiling), memory allocation, GC, locks, I/O, threads, JIT… and also Spring/application events if you add them.'),
        table(['Template', 'Cost', 'Use when'], [
          ['<code>default</code>', 'Low, safe to run continuously', 'Continuous recording so you have data when an incident happens'],
          ['<code>profile</code>', 'Higher, more data', 'Deliberate performance investigation for a short period'],
        ]),
        code(J`
# 1) Enable at startup: record for 2 minutes then stop, profile template
java -XX:StartFlightRecording:duration=120s,filename=app.jfr,settings=profile -jar app.jar

# 2) Record CONTINUOUSLY (keep the last few hours on disk), dump when needed
java -XX:StartFlightRecording:disk=true,maxage=6h,settings=default -jar app.jar

# 3) Enable on a running process
jcmd <pid> JFR.start name=incident settings=profile duration=2m filename=/tmp/incident.jfr
jcmd <pid> JFR.check
jcmd <pid> JFR.dump name=incident filename=/tmp/incident.jfr        # save what has been recorded so far
jcmd <pid> JFR.stop name=incident
`, { lang: 'bash' }),
        note('The JDK documentation prints some <code>-XX:StartFlightRecording</code> examples with a dot before the parameters; the correct syntax is usually a <strong>colon</strong> as shown above. When you need other options (<code>maxsize</code>, <code>dumponexit</code>…), check the "java" and "jfr" pages in the Tool Specifications for the exact JDK version you use.'),
        h3('Reading a recording'),
        code(J`
jfr summary app.jfr                                  # overview: number of events by type
jfr print --events jdk.GarbageCollection app.jfr      # print one event type
jfr view hot-methods app.jfr                          # (JDK 21+) the "hottest methods" table
`, { lang: 'bash' }),
        ul([
          '<strong>JDK Mission Control (JMC)</strong> is a graphical tool for opening <code>.jfr</code> files (downloaded separately, not part of the JDK). The <em>Automated Analysis Results</em> page lists findings for you; there are pages for Method Profiling, Memory, Threads, Lock Instances, JVM Internals (GC), and Environment.',
          '<strong>Method profiling:</strong> find the "hot methods" and the call tree to see where CPU time goes. Combine it with traces (lesson 61) to know which request caused it.',
          '<strong>Allocation:</strong> the classes/locations that allocate the most explain GC pressure (lesson 21).',
          '<strong>Locks and threads:</strong> monitor wait times, blocked threads.',
          '<strong>Virtual threads:</strong> JFR has events for the virtual thread lifecycle and <code>jdk.VirtualThreadPinned</code> (pinned to the carrier, lessons 19, 58); with Java 24+, pinning caused by <code>synchronized</code> has been greatly reduced. (The old flag <code>-Djdk.tracePinnedThreads</code> is replaced by JFR events in newer releases: check your JDK release notes.)',
        ]),
        h3('JDK 25: what is new for JFR'),
        ul([
          '<strong>Cooperative sampling (JEP 518):</strong> a more stable stack-sampling approach that scales better than the old one.',
          '<strong>Method timing &amp; tracing (JEP 520):</strong> besides statistical sampling, you can now measure the <em>exact</em> time and call count of methods you choose (events <code>jdk.MethodTiming</code>, <code>jdk.MethodTrace</code>) and view them with <code>jfr view</code>.',
          'Note: I could not read the JEP text while writing this lesson (the page was blocked), so take the <strong>method filter syntax</strong> from JEP 520 and the JDK 25 <code>jfr</code> documentation rather than from this lesson.',
        ]),
        tip('A practical workflow: <strong>keep JFR on continuously at the <code>default</code> level</strong> in production. When an incident happens, <code>JFR.dump</code> to get the data from the hours <em>before</em> the incident, which you can never have if you only start recording after it has happened.'),

        h('5. Heap dumps: finding memory leaks'),
        code(J`
# Take a heap dump from a running process (MAY PAUSE the application; the file is about as big as the heap in use)
jcmd <pid> GC.heap_dump /tmp/heap.hprof

# Take one automatically when memory runs out: you should ALWAYS enable this for production services
java -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps -jar app.jar

# The old way: jmap -dump:format=b,file=heap.hprof <pid>   (jcmd is recommended)
`, { lang: 'bash' }),
        ul([
          '<strong>Analysis tools:</strong> Eclipse MAT (Memory Analyzer), VisualVM, JDK Mission Control with a heap analysis plug-in. What to do: open the dump → <em>Leak Suspects</em> → <strong>dominator tree</strong> (which objects hold the most memory) → <strong>path to GC roots</strong> (who is keeping it alive).',
          '<strong>How to read it:</strong> a huge <code>HashMap</code> in a static field, millions of <code>Session</code> objects, a listener list that never shrinks: the path to the GC root tells you <em>which line of code</em> holds it.',
          '<strong>Quick diagnosis without a dump:</strong> run <code>GC.class_histogram</code> twice a few minutes apart; classes whose counts keep growing are the suspects.',
          '<strong>Off-heap memory:</strong> when the heap is normal but the process still bloats (metaspace, direct memory, threads, native), enable <strong>Native Memory Tracking</strong>: <code>-XX:NativeMemoryTracking=summary</code> then <code>jcmd &lt;pid&gt; VM.native_memory summary</code> (and <code>baseline</code> + <code>summary.diff</code> to compare over time).',
        ]),
        warn('<strong>A heap dump contains everything in memory</strong>: passwords, tokens, customer personal data. Treat it as confidential data: store it somewhere with restricted access, <strong>do not attach it to tickets/emails</strong>, delete it when done. The Actuator <code>/heapdump</code> endpoint (lesson 37) must <strong>never</strong> be exposed externally. Taking a heap dump can also pause the application for a few seconds up to tens of seconds: it is best taken from an instance that has been removed from the load balancer.'),

        h('6. Working safely in production and containers'),
        table(['Risk', 'Principle'], [
          ['Tools affecting performance', 'JFR (<code>default</code>) and <code>jcmd Thread.print</code> are nearly harmless; heap dumps and long <code>profile</code> recordings are not: remove the instance from the load balancer, or work on a replica under real load'],
          ['Exposing sensitive data', 'Heap dumps/thread dumps/JFR may contain real data: control storage and access'],
          ['Containers: no tools in the image', 'Production images usually have only a minimal JRE: use a diagnostic container (<em>ephemeral container</em>, <code>kubectl debug</code>) that shares the process namespace, or prepare the tools in an internal image; jcmd must run as the same user as the JVM'],
          ['Containers: files are lost when the pod dies', 'Write <code>HeapDumpPath</code>/JFR to a <strong>persistent volume</strong> or ship them to storage before the pod is deleted'],
          ['Container memory', 'Use <code>-XX:MaxRAMPercentage</code> (lesson 21): leave room for metaspace, threads and direct memory; a heap dump needs disk space about the size of the heap'],
        ]),
        code(J`
# Kubernetes (lesson 67): attach a diagnostic container to a running pod, sharing the process namespace so jcmd can see the JVM
kubectl debug -it <pod> --image=eclipse-temurin:25-jdk --target=<container-name> -- bash
`, { lang: 'bash' }),

        h('7. Investigation example: "the API gets slower, then hangs"'),
        ol([
          '<strong>Dashboard (lesson 62):</strong> p95 rises from 09:10, the 5xx error rate starts at 09:25; CPU is low; heap is normal. → Not CPU, not memory: suspect <em>waiting</em>.',
          '<strong>Trace (lesson 61):</strong> the slow requests have a "get connection" span lasting several seconds, even before reaching the SQL statement.',
          '<strong>Pool metrics:</strong> the number of connections pending &gt; 0 continuously; active connections = maximum.',
          '<strong>Thread dump ×3:</strong> 180 threads <code>WAITING</code> at <code>HikariPool.getConnection</code>; the 10 threads holding connections are all in <code>RestClient…</code> (calling isbn-service) <strong>inside</strong> a <code>@Transactional</code>.',
          '<strong>Conclusion:</strong> isbn-service is slow + an HTTP call inside a transaction holds the connection → pool exhausted → every other request queues up. (Lesson 41 warned about exactly this.)',
          '<strong>Fix:</strong> move the HTTP call outside the transaction; add a timeout/bulkhead (lessons 51–52); tune the pool; add an alert for "connections pending".',
          '<strong>Confirm:</strong> reproduce with a slow WireMock + load test; measure p95 again; add a regression test.',
        ]),
        tip('Every incident is an opportunity: write a <strong>blameless postmortem</strong> recording the symptoms, evidence, root cause, fix, and the <em>new alert/test</em> so it is detected earlier next time. A short "investigation runbook" like section 7 is an asset for the whole team.'),
      ],
      summary: [
        'Methodical investigation: symptoms (metrics) → classify → hypothesis → evidence (dump/JFR/trace) → confirm → fix → measure again.',
        '<code>jcmd</code> is the main tool; take several thread dumps (including virtual threads in file form); read the <code>BLOCKED</code>/<code>WAITING</code> states and find the common waiting point (deadlock, pool exhaustion).',
        'JFR: low overhead, keep it on continuously (<code>default</code>), dump when an incident occurs; JMC for analysis; JDK 25 adds cooperative sampling (JEP 518) and method timing/tracing (JEP 520).',
        'Heap dumps find leaks (dominator tree, path to GC roots) but are sensitive and can pause the application; <code>GC.class_histogram</code> and NMT are lighter-weight diagnostics.',
        'Work safely: remove the instance from rotation, protect dumps, prepare tools for containers, write to persistent volumes.',
      ],
      exercises: [
        { title: 'Reproduce and read a pool-exhaustion thread dump', desc: 'Set the Hikari pool = 3, make a <code>@Transactional</code> method call a fake service that takes 10 seconds, and run 20 concurrent requests. Take 3 thread dumps with <code>jcmd Thread.print -l</code> and point out: the threads <code>WAITING</code> at <code>HikariPool.getConnection</code>, and the threads holding connections.', hint: 'Cross-check with the pool metrics in <code>/actuator/metrics</code>.' },
        { title: 'Record and read JFR', desc: 'Run the application with JFR <code>profile</code> for 2 minutes under load (<code>hey</code>). Use <code>jfr summary</code> and <code>jfr view hot-methods</code> (or JMC) to find the 3 hottest methods. Add a deliberately CPU-heavy piece of code and confirm it stands out.', hint: 'Compare the data from <code>default</code> and <code>profile</code>.' },
        { title: 'Hunt a memory leak', desc: 'Use the leak example (static map) from lesson 21 with <code>-Xmx128m -XX:+HeapDumpOnOutOfMemoryError</code>. When it hits OOM, open the heap dump in Eclipse MAT, find the Leak Suspects and the path to the GC root; fix it with a bounded cache.', hint: 'Before the OOM, try <code>GC.class_histogram</code> twice to see which class grows.' },
        { title: 'Incident runbook', desc: 'Pick one of the three incidents (pool exhaustion, memory leak, deadlock) and write a 1-page runbook: symptoms on the dashboard, diagnostic commands, how to read the output, quick mitigation, typical root cause, alerts to add.', hint: 'Use section 7 as a template.' },
      ],
      quiz: [
        { q: 'Why take several thread dumps a few seconds apart instead of just one?', options: ['To increase coverage', 'A thread that "stands still" in the same place across multiple dumps is the culprit; one dump is only an instantaneous snapshot', 'The JVM requires it', 'To avoid a heap dump'], answer: 1, explain: 'Compare the dumps to tell threads working normally from threads that are stuck.' },
        { q: 'High latency but low CPU, with many threads <code>WAITING</code> at <code>HikariPool.getConnection</code>. Diagnosis?', options: ['A hot loop', 'Connection pool exhaustion: connections are held for a long time (for example calling an external API inside a transaction) while other requests queue up', 'A memory leak', 'A GC pause'], answer: 1, explain: 'Fix it by moving the slow work out of the transaction, adding a timeout/bulkhead, and tuning the pool.' },
        { q: 'Why is keeping JFR on continuously at the <code>default</code> level in production a good habit?', options: ['JFR is faster than every other tool', 'It has low overhead and when an incident happens you already have data from the period before it', 'To reduce the heap', 'To enable virtual threads'], answer: 1, explain: 'You cannot record the past after the incident has already happened.' },
        { q: 'What is the biggest risk of a heap dump?', options: ['The file is small', 'It contains passwords, tokens and customer data and can pause the application', 'It cannot be read', 'It permanently raises CPU usage'], answer: 1, explain: 'Treat it as confidential data; take it from an instance removed from the load balancer.' },
      ],
    },

    /* ─────────────────────── PHASE 8 PROJECT ─────────────────────── */
    p8: {
      time: '16–22 hours', level: 'Capstone',
      project: true,
      goals: [
        'Have a multi-layer test suite (unit, slice, Testcontainers integration, contract) reliable enough to upgrade and refactor with confidence',
        'Fully observe the Library API: metrics, traces, logs linked by traceId, dashboards and alerts',
        'Practice methodical incident diagnosis with thread dumps, JFR and heap dumps on deliberately injected faults',
      ],
      blocks: [
        h('1. The brief'),
        p('Turn the <strong>Library API</strong> (together with isbn-service and notification-service from Phase 7) from "it runs" into "trustworthy and operable": you can <em>prove</em> it is correct and <em>see</em> what it is doing at runtime.'),

        h('2. Requirements'),
        h3('A. Strategy and test suite'),
        ul([
          '<strong>Unit tests</strong> for services/domain (JUnit 5 + AssertJ + Mockito/fakes, <code>Clock.fixed</code>): target ≥ 80% line coverage for the business layer (JaCoCo) — but use it as a guide, not a goal.',
          '<strong>Slice tests</strong>: <code>@WebMvcTest</code> (every controller: 200/201/400/401/403/404/409, Problem Details, versioning), <code>@DataJpaTest</code> + Testcontainers (lesson 46), <code>@JsonTest</code> for annotated DTOs, <code>@RestClientTest</code> or WireMock for <code>IsbnLookup</code>.',
          '<strong>Integration tests</strong> with <code>@SpringBootTest</code> + <code>RestTestClient</code> + Testcontainers (PostgreSQL, Redis, Kafka): the create item → borrow → return flow; concurrent borrowing; idempotent consumer; DLT.',
          '<strong>A parameterized security test suite</strong> (role × path × method) along with BOLA tests and a test that newly added paths are <code>denyAll</code>; use a fake <code>JwtDecoder</code>.',
          '<strong>An N+1 guard</strong> using Hibernate Statistics for the main lists.',
          '<code>*Test</code> runs in <code>test</code>, <code>*IT</code> in <code>verify</code> (Failsafe); the <strong>number of Spring contexts started</strong> is measured and kept to a minimum (share <code>TestcontainersConfig</code>, consolidate <code>@MockitoBean</code>); no unnecessary <code>@DirtiesContext</code>; no <code>Thread.sleep</code> (use Awaitility).',
        ]),
        h3('B. Contract testing'),
        ul([
          '<strong>Pact</strong> contracts (or Spring Cloud Contract if it is compatible with your Boot 4) between the Library API (consumer) and isbn-service (provider) for: book exists (200), does not exist (404).',
          'Provider verification runs in the isbn-service build; prove it by renaming a field in the provider and making the test go red.',
          'A contract (a pact message or a shared JSON schema test) for <code>LoanEvent</code> between the Library API and notification-service; prove that adding a new field does not break it and renaming a field does.',
        ]),
        h3('C. Observability'),
        ul([
          'Actuator + Micrometer + Prometheus registry; <code>percentiles-histogram</code> for <code>http.server.requests</code>; endpoints exposed only on the management port (or protected with Security).',
          '<strong>Business metrics</strong>: <code>library.loans.created</code> (Counter), <code>library.loans.borrow.duration</code> (Timer), <code>library.loans.overdue</code> (Gauge updated on a schedule), <code>library.isbn.fallbacks</code> (Counter for the number of degradations); no high-cardinality tags.',
          'OpenTelemetry <strong>tracing</strong> (OTLP) for the Library API, isbn-service and notification-service: a create-item request shows one continuous trace across HTTP; a borrow event shows a trace linked from the API through Kafka to notification-service. 100% sampling in dev, 10% in the prod profile.',
          'JSON <strong>logs</strong> to stdout with <code>traceId</code>/<code>spanId</code>; shipped into Loki; you can find logs by <code>traceId</code> starting from a trace.',
          '<code>compose.observability.yaml</code> sets up Prometheus, Grafana, Loki (and a Collector/Tempo or <code>grafana/otel-lgtm</code> for traces) with data sources and dashboards <strong>provisioned from files</strong>.',
          'A "Library API" <strong>dashboard</strong>: a RED row (requests/second by uri, 5xx rate, p95/p99), a dependencies row (isbn-service call time, retries/fallbacks, Kafka lag), a resources row (heap, GC, threads, connection pool), a business row (loans/minute, overdue).',
          '<strong>Alerts</strong> (Prometheus rules): 5xx rate, high p95, instance down, connection pool waiting for too long, messages in the DLT; each alert has <code>for</code>, a severity (page/ticket) and a runbook link.',
        ]),
        h3('D. Deliberate incident diagnosis'),
        p('Add configuration flags (a <code>chaos</code> profile, <strong>never enabled in production</strong>) for three faults, and for each one write an <strong>investigation report</strong> following the template of lesson 63 (symptoms on the dashboard → evidence → cause → fix → regression test):'),
        table(['Injected fault', 'Evidence to collect', 'Expected fix'], [
          ['<strong>Connection pool exhaustion</strong>: a slow isbn-service call inside <code>@Transactional</code> with a small pool', 'Dashboard (p95↑, low CPU), trace (long connection-acquisition span), thread dump ×3 (threads waiting at <code>HikariPool.getConnection</code>)', 'Move the HTTP call outside the transaction; timeout/bulkhead; regression test'],
          ['<strong>Memory leak</strong>: an unbounded static cache keyed by <code>memberId</code>', 'A rising heap chart, <code>GC.class_histogram</code> ×2, a heap dump opened in MAT (dominator tree, path to GC roots)', 'A bounded cache/TTL; a heap alert; a test'],
          ['<strong>CPU hotspot</strong>: an O(n²) algorithm in the overdue report', 'JFR <code>profile</code> (hot methods) and the trace of the report endpoint', 'Change the algorithm/SQL query; measure again; benchmark/performance test'],
        ]),
        ul([
          'Generate load with <code>hey</code>/<code>k6</code> to reproduce each fault; record the measurements before and after the fix.',
          'All dump/JFR files from the exercises <strong>must not be committed to Git</strong> (they may contain real data); commit only the reports and screenshots with sensitive information removed.',
        ]),
        h3('E. Operations documentation'),
        ul([
          '<code>OPERATIONS.md</code>: how to start the observability stack, the dashboards, the list of alerts and runbooks, how to take thread dumps/JFR/heap dumps safely in a container environment.',
          '<code>TESTING.md</code>: a test map (relationship × test type × where it runs × duration), how to run each group, and naming and test-data conventions.',
        ]),

        h('3. Suggested structure'),
        code(J`
library/
├── compose.yaml                             postgres, redis, kafka, keycloak, isbn-service…
├── compose.observability.yaml               prometheus, loki, grafana (+ otel-lgtm or collector/tempo)
├── observability/
│   ├── prometheus.yml, alerts.yml
│   └── grafana/provisioning/{datasources,dashboards}/…
├── OPERATIONS.md, TESTING.md
├── src/main/java/com/example/library/
│   ├── observability/  LoanMetrics, ObservabilityConfig …
│   └── chaos/          ChaosConfig (chaos profile: 3 injected faults)
└── src/test/java/…
    ├── unit/   slice/   integration/   contract/   security/
    └── TestcontainersConfig.java, FakeJwtConfig.java, fixtures/
`, { lang: 'text' }),

        h('4. Implementation roadmap'),
        table(['Stage', 'What to do', 'Suggested time'], [
          ['1', 'Review and complete unit/slice tests; the parameterized security suite; the N+1 guard; measure the number of contexts', '4 hours'],
          ['2', '<code>RestTestClient</code> + Testcontainers integration tests; idempotent Kafka/DLT tests; JaCoCo', '4 hours'],
          ['3', 'Pact contract tests for isbn-service and <code>LoanEvent</code>; provider verification', '3 hours'],
          ['4', 'Business metrics, OTLP tracing, logs with traceId; observability compose; provisioning', '4 hours'],
          ['5', 'RED + dependencies + resources dashboard; alert rules + runbooks', '3 hours'],
          ['6', 'Three diagnosis scenarios (pool, leak, CPU) with reports; <code>OPERATIONS.md</code>, <code>TESTING.md</code>', '4 hours'],
        ]),

        h('5. Self-assessment criteria'),
        ul([
          'Rename a field in the isbn-service response: the provider test goes red <em>before</em> running any integration environment.',
          'Delete an authorization rule or forget <code>@EnableMethodSecurity</code>: at least one test goes red.',
          'The number of Spring contexts started across the whole test suite is recorded with a justification for each context; the whole suite (excluding contract/e2e) runs in a reasonable time and is stable across 5 consecutive runs (not flaky).',
          'From a <code>HighErrorRate</code> alert you can trace: dashboard panel → the trace of a failed request → the log lines with the same <code>traceId</code> in a few steps.',
          'A create-loan trace shows everything: HTTP in → DB → HTTP out to isbn-service → Kafka publish → consumer in notification-service (same <code>traceId</code>).',
          'No metric tag contains a per-record id; <code>/actuator/prometheus</code> is not publicly exposed.',
          'The three investigation reports have complete evidence (dashboard screenshots, thread dump excerpts, JFR/MAT screenshots) and regression tests; no dump is committed.',
        ]),
        h3('Extensions'),
        ul([
          'Mutation testing (PIT) for <code>LoanService</code>, improving the tests until the mutation score is acceptable.',
          'An SLO of "99.5% of requests succeed over 30 days" and multi-window error budget burn-rate alerts.',
          'Derived fields in Grafana to click from a log line to a trace and back; exemplars linking metrics to traces.',
          'Automated performance tests (k6) running in CI with a p95 threshold; compare before/after enabling virtual threads (lesson 58).',
          'Spring Cloud Contract on the isbn-service side if it is compatible with your Boot 4, and compare it with Pact.',
        ]),
      ],
      summary: [
        'You now have confidence (multi-layer tests, contracts) and visibility (metrics, traces, linked logs, dashboards, alerts) for the Library API.',
        'You have practiced a methodical diagnosis workflow with real data instead of guesswork.',
        'Phase 9 will package and automate the deployment (Docker, CI/CD, Kubernetes, native image) of this very system.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

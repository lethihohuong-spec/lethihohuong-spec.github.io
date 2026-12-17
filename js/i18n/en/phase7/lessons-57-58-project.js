(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 57 ───────────────────────── */
    57: {
      time: '120 min', level: 'Advanced',
      goals: [
        'Run periodic tasks with @Scheduled (fixedRate, fixedDelay, cron, time zones) and understand their limitations',
        'Run asynchronous tasks with @Async using the right executor; handle errors and context',
        'Solve the "multiple instances run the same job" problem with a distributed lock',
        'Know when Spring Batch is needed and its core concepts; write safe batch processing yourself when Batch is not yet necessary',
      ],
      blocks: [
        h('1. @Scheduled — periodic tasks'),
        code(J`
@Configuration
@EnableScheduling
@EnableAsync
class SchedulingConfig { }

@Component
class OverdueReminderJob {

    private static final Logger log = LoggerFactory.getLogger(OverdueReminderJob.class);

    @Scheduled(cron = "0 0 8 * * *", zone = "Asia/Ho_Chi_Minh")        // 08:00 every day, Vietnam time
    void sendDailyReminders() {
        log.info("Starting overdue-book reminders");
        …
    }

    @Scheduled(fixedDelay = 30, timeUnit = TimeUnit.SECONDS)           // 30s AFTER the previous run FINISHES
    void cleanExpiredTokens() { … }

    @Scheduled(fixedRate = 5, timeUnit = TimeUnit.MINUTES, initialDelay = 1)   // every 5 minutes (counted from when the previous run STARTED)
    void refreshCache() { … }
}
`),
        table(['Attribute', 'Meaning', 'Notes'], [
          ['<code>fixedDelay</code>', 'Wait N after the previous run <strong>finishes</strong>', 'Never overlaps; choose it as the default'],
          ['<code>fixedRate</code>', 'Start every N, counted from when the previous run <strong>started</strong>', 'If a run takes longer than N, later runs pile up/are delayed (or overlap on a multi-threaded scheduler)'],
          ['<code>cron</code>', '6-field expression: second minute hour day month weekday', 'Always set <code>zone</code> explicitly; the default is the JVM time zone'],
          ['<code>initialDelay</code>', 'Wait before the first run', 'Avoids running while the application is still starting up'],
        ]),
        ul([
          '<strong>The default scheduler has only 1 thread</strong> (<code>ThreadPoolTaskScheduler</code>): one long-running job makes the others wait. Increase it with <code>spring.task.scheduling.pool.size=…</code>, or use virtual threads (lesson 58). When virtual threads are enabled, Boot configures the scheduler to use a virtual thread for each run.',
          '<strong>A <code>@Scheduled</code> method takes no parameters and returns no meaningful value</strong>; a thrown error is logged and the next run still happens (but catch errors so you handle them deliberately).',
          '<strong>Virtual threads are daemon threads</strong>: if the application only has periodic jobs running on virtual threads, the JVM may exit. Set <code>spring.main.keep-alive=true</code> if the application has no web server.',
          '<code>@Scheduled</code> works through <code>@EnableScheduling</code> and a bean post-processor, <em>not</em> through a proxy: it does not fall into the self-invocation trap, but it also does not "inherit" <code>@Transactional</code> unless the method is called through a proxy: move the logic into a service with <code>@Transactional</code> and call it from the job.',
        ]),
        warn('<strong>Being woken up by time does not mean running exactly once.</strong> If you run 3 instances of the application, each instance has its own scheduler and the job runs <strong>3 times</strong> (3 reminder emails for every member!). See section 3.'),

        h('2. @Async — running in the background'),
        code(J`
@Service
class WelcomeService {

    @Async                                                       // runs on an executor, the caller does not wait
    public void sendWelcomeMail(String to) { mailer.send(to, "Welcome to the library"); }

    @Async
    public CompletableFuture<Report> buildReportAsync(YearMonth month) {
        return CompletableFuture.completedFuture(reports.build(month));       // with a result: return a CompletableFuture
    }
}
`),
        ul([
          'Boot auto-configures an <code>AsyncTaskExecutor</code> named <code>applicationTaskExecutor</code> when there is no other <code>Executor</code>. With virtual threads enabled, it is a <code>SimpleAsyncTaskExecutor</code> using virtual threads; otherwise it is a <code>ThreadPoolTaskExecutor</code> (tune it with <code>spring.task.execution.pool.*</code>).',
          'Specify a dedicated executor: <code>@Async("emailExecutor")</code>.',
          '<strong>Works through a proxy</strong> (lesson 22): calling <code>this.sendWelcomeMail()</code> within the same bean does not run asynchronously; the method must be <code>public</code> and called from another bean.',
          '<strong>Errors in a <code>void @Async</code> method are swallowed</strong> (the caller has moved on): install an <code>AsyncUncaughtExceptionHandler</code> or catch and log inside; with <code>CompletableFuture</code>, handle errors in the result chain.',
          '<strong>Lost context:</strong> <code>SecurityContext</code>, MDC (<code>requestId</code>), and transactions do <em>not</em> carry over to the new thread automatically: use a <code>TaskDecorator</code> to copy the MDC, and do not expect <code>@Async</code> to run in the same transaction as the caller.',
          '<strong>Run after commit:</strong> background work that depends on data just written should be invoked after the commit (<code>@TransactionalEventListener(AFTER_COMMIT)</code> + <code>@Async</code>, lesson 41); otherwise the background thread may see uncommitted data.',
          'Important background work must be <strong>durable</strong>: <code>@Async</code> work is lost when the application crashes. For operations that must not be lost, use a queue/outbox (lessons 55, 74).',
        ]),

        h('3. Multiple instances running the same job'),
        p('Duplicating the application to handle load means duplicating every scheduler. You must ensure that <strong>only one instance</strong> performs the job at any given time:'),
        table(['Approach', 'Idea', 'Notes'], [
          ['<strong>Database lock</strong>', '<code>pg_try_advisory_xact_lock</code>, or a lock table', 'No new infrastructure needed if you already have PostgreSQL'],
          ['<strong>ShedLock</strong> (library)', 'Distributed lock via JDBC/Redis, <code>@SchedulerLock</code> annotation', 'Popular and mature; check Boot 4 support'],
          ['<strong>A dedicated job instance</strong>', 'Split out a separate "worker" application (profile)', 'Simple; but adds one more deployment unit'],
          ['<strong>External scheduler</strong>', 'A Kubernetes CronJob runs a container on a schedule', 'Fully separate from the API (lesson 67)'],
        ]),
        code(J`
@Component
class OverdueReminderJob {

    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final ReminderService reminders;

    @Scheduled(cron = "0 0 8 * * *", zone = "Asia/Ho_Chi_Minh")
    void sendDailyReminders() {
        tx.executeWithoutResult(status -> {
            // PostgreSQL advisory lock tied to the transaction: released automatically when the transaction ends (even on error/crash)
            Boolean acquired = jdbc.sql("SELECT pg_try_advisory_xact_lock(:key)")
                    .param("key", 20261204L)                                 // constant identifying this job
                    .query(Boolean.class).single();
            if (!Boolean.TRUE.equals(acquired)) {
                return;                                                      // another instance is running: skip
            }
            reminders.sendAllDue();
        });
    }
}
`, { title: 'Only one instance runs the job thanks to an advisory lock' }),
        ul([
          '<strong>The job must be idempotent</strong> even with a lock: the lock reduces duplicates but is not an absolute guarantee (an instance dying midway, clock skew). Record "already reminded today" in the database (lesson 55: the <code>processed_events</code> table or a <code>last_reminded_on</code> column).',
          '<strong>Clock:</strong> cron-based jobs depend on the machine clock; use an injected <code>Clock</code> (lesson 23) for the logic so it can be tested.',
          '<strong>Observability:</strong> log start/end/duration/number of records processed, and alert when the job does not run (heartbeat/metric, lesson 61).',
        ]),
        h3('Testing a job'),
        code(J`
@Test
void sendsReminderOnlyForLoansDueTomorrow() {
    var clock = Clock.fixed(Instant.parse("2026-12-04T01:00:00Z"), ZoneOffset.UTC);
    var job = new OverdueReminderService(loans, notifier, clock);

    job.sendAllDue();                                    // call the logic DIRECTLY, do not wait for cron

    verify(notifier).remind(loanDueOn("2026-12-05"));
    verifyNoMoreInteractions(notifier);
}
`),
        tip('Separate <strong>"when to run"</strong> (a thin <code>@Scheduled</code>) from <strong>"what to run"</strong> (a service you can call directly, test, or trigger manually through an admin endpoint). Do not test cron by actually waiting.'),

        h('4. Spring Batch'),
        p('<strong>Spring Batch</strong> is a framework for <em>batch, high-volume, possibly long-running, restartable</em> processing: importing 5 million CSV rows, month-end settlement, data migration. It provides what is hard to write correctly yourself: progress tracking, <strong>restarting from the point of failure</strong>, skipping/retrying bad records, and splitting work into transactional chunks.'),
        code(J`
Job ──consists of──► Step 1 ──► Step 2 ──► Step 3
              │
              └─ "Chunk-oriented" step:  loop { read N records → process each record → write the whole chunk in ONE transaction }
                     ItemReader<I>  →  ItemProcessor<I,O>  →  ItemWriter<O>

JobRepository: stores metadata (which jobs ran, parameters, status, read position) → enables restart
`, { lang: 'text' }),
        table(['Concept', 'Meaning'], [
          ['<strong>Job</strong> / <strong>JobInstance</strong> / <strong>JobExecution</strong>', 'A process; one run with a specific set of parameters; one execution attempt (several if restarted)'],
          ['<strong>Step</strong>', 'One stage. Two kinds: <em>tasklet</em> (a single task) and <em>chunk-oriented</em> (read/process/write in chunks)'],
          ['<strong>Chunk</strong>', 'The number of records processed in one transaction (for example 500); a failure in a chunk rolls back only that chunk'],
          ['<strong>JobParameters</strong>', 'Parameters that identify a run (for example <code>month=2026-11</code>); same parameters = same JobInstance'],
          ['<strong>Skip / Retry</strong>', 'Skip up to N bad records; retry transient errors'],
        ]),
        code(J`
// The three-component contract of chunk-oriented processing
public interface ItemReader<T>      { T read() throws Exception; }                    // returns null when data runs out
public interface ItemProcessor<I,O> { O process(I item) throws Exception; }           // returns null = drop this record
public interface ItemWriter<T>      { void write(Chunk<? extends T> chunk) throws Exception; }   // writes the WHOLE CHUNK (receives a Chunk)
`),
        ul([
          'Boot launches the job as soon as the application starts if there is exactly one <code>Job</code> bean (<code>JobLauncherApplicationRunner</code>). Turn this off with <code>spring.batch.job.enabled=false</code> when you want to trigger it yourself (via <code>@Scheduled</code>, an endpoint, a Kubernetes CronJob); pick a job with <code>spring.batch.job.name</code> if there are several.',
          'Job parameters passed on the command line have <strong>no <code>--</code></strong>: <code>java -jar app.jar month=2026-11</code>; restarting a failed job requires passing the <em>full</em> parameters again.',
          '<strong>Metadata storage:</strong> Boot supports in-memory, JDBC, or MongoDB storage. Production <strong>must use a durable store</strong> (the <code>spring-boot-starter-batch-jdbc</code> starter), otherwise you lose the ability to restart; properties such as <code>spring.batch.jdbc.table-prefix</code> adjust Batch tables (manage the schema with Flyway, lesson 42).',
          'Adding <code>@EnableBatchProcessing</code> or extending <code>DefaultBatchConfiguration</code> makes Boot auto-configuration <strong>back off</strong> (including schema initialization): do it only when you need full control.',
          '<code>@BatchDataSource</code>, <code>@BatchTransactionManager</code>, <code>@BatchTaskExecutor</code> select dedicated infrastructure for Batch when the application has several beans of the same type.',
        ]),
        note('Spring Batch 6 significantly changes the chunk-processing engine (a new chunk-oriented step <code>ChunkOrientedStep</code>; <code>SimpleChunkProcessor</code> is deprecated since 6.0), and 6.1 adds <code>@JobParameter</code> (injecting job parameters into <code>@StepScope</code> beans in place of <code>@Value("#{jobParameters[…]}")</code>) along with <code>PageableItemReader</code>. Because the builder syntax (<code>JobBuilder</code>/<code>StepBuilder</code>…) differs between Batch 5 and 6, this lesson does not show job-building code: follow the "Configuring a Step" section of the Spring Batch 6.x documentation matching your Boot version.'),
        table(['', 'Just @Scheduled + your own service', 'Use Spring Batch'], [
          ['Volume', 'A few thousand records, running seconds to minutes', 'Millions of records, running for hours'],
          ['Restart from the point of failure', 'Write it yourself', 'Built in'],
          ['Skip/retry bad records', 'Write it yourself', 'Configuration'],
          ['Tracking run history', 'Write your own log table', 'Built in (JobRepository)'],
          ['Added complexity', 'Low', 'Higher (concepts, metadata tables, configuration)'],
        ]),
        h3('When Batch is not yet needed: safe hand-written batch processing'),
        code(J`
@Service
class DueReminderService {

    private static final int BATCH = 500;

    void sendAllDue() {
        UUID lastId = new UUID(0, 0);
        while (true) {
            // Keyset pagination: stable and fast with large data (lesson 39), no OFFSET
            List<DueLoan> batch = jdbc.sql("""
                    SELECT l.id, m.email, i.title FROM loans l
                      JOIN members m ON m.id = l.member_id
                      JOIN items i   ON i.id = l.item_id
                     WHERE l.returned_on IS NULL AND l.due_on = :due AND l.reminded_on IS NULL AND l.id > :last
                     ORDER BY l.id LIMIT :limit
                    """)
                    .param("due", tomorrow()).param("last", lastId).param("limit", BATCH)
                    .query(DueLoan.class).list();
            if (batch.isEmpty()) return;

            batch.forEach(this::remindAndMark);                              // per record: send + mark (idempotent)
            lastId = batch.getLast().id();                                   // SequencedCollection.getLast() (lesson 13)
        }
    }

    @Transactional
    void remindAndMark(DueLoan loan) {
        notifier.remind(loan);
        jdbc.sql("UPDATE loans SET reminded_on = :d WHERE id = :id").param("d", today()).param("id", loan.id()).update();
    }
}
`),
        ul([
          '<strong>Short transactions</strong>: per record or per small batch, not one for a whole hour (lesson 41).',
          '<strong>Safe to re-run</strong>: the <code>reminded_on</code> column means a re-run does not send duplicates; if a job fails midway, the next run continues with the remaining work.',
          '<strong>Do not load everything into memory</strong>: process page by page with keyset; use a fixed batch size.',
        ]),
      ],
      summary: [
        '<code>@Scheduled</code>: <code>fixedDelay</code> is the safe default; always set <code>zone</code> for cron; the default scheduler has 1 thread.',
        '<code>@Async</code>: works through a proxy, <code>void</code> errors are swallowed, context is lost (MDC, security, transaction); important work needs a durable queue.',
        'Multiple instances → the job runs multiple times: use a lock (advisory lock, ShedLock), split out a worker or CronJob, and always make the job idempotent.',
        'Spring Batch is for large volumes that need restart/skip/retry (durable metadata store); when not needed, write keyset batches with progress marking.',
      ],
      exercises: [
        { title: 'Reminder job', desc: 'Implement <code>OverdueReminderService</code> with an injected <code>Clock</code> and a thin <code>@Scheduled(cron…, zone…)</code> that calls it. Write a test with <code>Clock.fixed</code> that calls the service directly without waiting for cron.', hint: 'Add the <code>reminded_on</code> column with a Flyway migration to avoid sending duplicates.' },
        { title: 'Two instances, one job', desc: 'Run two instances and see the job run twice. Add <code>pg_try_advisory_xact_lock</code> and prove that only one instance performs it. Explain what happens if the instance holding the lock dies midway.', hint: 'The lock is tied to the transaction, so it is released automatically when the connection closes.' },
        { title: '@Async and context', desc: 'Call an <code>@Async</code> method and log the <code>requestId</code> (MDC) inside it: observe that it is lost. Add a <code>TaskDecorator</code> that copies the MDC and confirm it works. Try calling <code>this.method()</code> to see that <code>@Async</code> has no effect.', hint: 'Boot attaches a <code>TaskDecorator</code> bean to the auto-configured executor.' },
        { title: 'Hand-written batch processing', desc: 'Generate 200,000 loans due tomorrow. Process them with <code>sendAllDue</code> using keyset (batches of 500), interrupt the application midway by throwing a fake error, then run again and prove that no record is reminded twice.', hint: 'Measure time and memory; compare with loading everything into a <code>List</code>.' },
      ],
      quiz: [
        { q: 'What is the difference between <code>fixedRate</code> and <code>fixedDelay</code>?', options: ['No difference', '<code>fixedRate</code> counts from when the previous run started; <code>fixedDelay</code> counts from when the previous run finished', 'fixedDelay is only used with cron', 'fixedRate blocks the thread'], answer: 1, explain: '<code>fixedDelay</code> never overlaps runs.' },
        { q: 'With 3 instances running, how many times does a <code>@Scheduled</code> job run per cycle (without a lock)?', options: ['1', '3', '0', 'Depends on cron'], answer: 1, explain: 'Each instance has its own scheduler. You need a distributed lock or a separate worker.' },
        { q: 'Why are errors in a <code>void @Async</code> method easy to miss?', options: ['Because Java forbids it', 'The caller has moved on so there is nowhere for the exception to go; you need a handler or to catch and log inside', 'Because @Async retries automatically', 'Because errors are encrypted'], answer: 1, explain: 'Install an <code>AsyncUncaughtExceptionHandler</code> or handle errors inside the method.' },
        { q: 'When is Spring Batch a more reasonable choice than writing it yourself?', options: ['A job that runs 2 seconds over 100 records', 'Processing millions of records over a long time, needing restart from the point of failure, skip/retry, and run history', 'Only when using Kafka', 'Never'], answer: 1, explain: 'Batch provides restart, skip/retry, and tracking out of the box; for small volumes it is overkill.' },
      ],
    },

    /* ───────────────────────── LESSON 58 ───────────────────────── */
    58: {
      time: '110 min', level: 'Advanced',
      goals: [
        'Enable virtual threads in Spring Boot and know exactly which components are moved onto virtual threads',
        'Identify the new bottlenecks that appear after removing the thread limit: connection pool, downstream services, memory',
        'Measure performance before/after with a controlled load experiment and read the results correctly',
        'Recognize and handle pinning, ThreadLocal/MDC, and caveats about thread pool configuration',
        'Decide whether to enable virtual threads for each application',
      ],
      blocks: [
        h('1. Recap: the problem virtual threads solve'),
        p('In lesson 19 you saw that the "one thread per request" model is simple and easy to debug, but when most of the time is spent just <em>waiting</em> (DB, HTTP), platform threads become the bottleneck. <strong>Virtual threads</strong> let you keep synchronous code while still serving tens of thousands of waiting tasks. This lesson puts them into <strong>a real Spring Boot application</strong>, and more importantly: <em>measures whether they help</em>.'),

        h('2. Enabling it in Spring Boot'),
        code(J`
spring:
  threads:
    virtual:
      enabled: true
`, { lang: 'yaml', title: 'application.yml' }),
        ul([
          '<strong>Requirement:</strong> Java 21 or later; the Spring Boot documentation recommends <strong>Java 24 or later</strong> to avoid most pinning issues (lesson 19). The course uses Java 25.',
          '<strong>Embedded web server</strong> (Tomcat, Jetty): each request is handled by a virtual thread.',
          '<strong><code>applicationTaskExecutor</code></strong> becomes a <code>SimpleAsyncTaskExecutor</code> using virtual threads: this affects <code>@Async</code>, Spring MVC async handling, the GraphQL executor (Callable), WebSocket message channels, background bean initialization, and JPA bootstrap.',
          '<strong>Scheduler</strong> (<code>@Scheduled</code>): Boot configures a <code>SimpleAsyncTaskScheduler</code> using virtual threads (lesson 57).',
          'The <strong>JDK-based HTTP client</strong> (<code>java.net.http.HttpClient</code>) configured by Boot also uses virtual threads when this property is enabled.',
          'Thread pool configuration properties (<code>spring.task.execution.pool.*</code>, <code>server.tomcat.threads.*</code>) <strong>no longer limit anything</strong>: virtual threads run on a JVM-wide carrier pool. Concurrency limiting must now be done with a <strong>Semaphore / <code>@ConcurrencyLimit</code></strong> (lessons 19, 52).',
          'Kafka/RabbitMQ listeners <strong>may not switch automatically</strong> to virtual threads: check each library\'s documentation (Spring Kafka lets you set an <code>AsyncTaskExecutor</code> for the listener container).',
        ]),
        note('The exact details of which components are switched can change between Boot versions; the "Task Execution and Scheduling" page and the "Virtual threads" section of <code>SpringApplication</code> in the Boot 4.2 documentation are the most reliable sources. Every performance claim must be <strong>measured</strong>, not guessed.'),

        h('3. New bottlenecks: things that are still limited'),
        p('Virtual threads remove the limit on the <em>number of threads</em>, not the limits of <em>other things</em>. When you remove the first bottleneck, the next one shows up, often a heavier one:'),
        table(['Resource', 'Why it becomes a bottleneck', 'How to handle it'], [
          ['<strong>DB connection pool</strong> (HikariCP, default 10)', '10,000 requests all want a connection: 9,990 wait to get one (and hit the <code>connectionTimeout</code>)', 'Size the pool to the DB capacity (not to the number of requests); set a timeout; check whether the DB can cope'],
          ['<strong>Database / downstream services</strong>', 'Tens of thousands of concurrent calls can overload them', 'Bulkhead (<code>@ConcurrencyLimit</code>, <code>Semaphore</code>); rate limit; backpressure'],
          ['<strong>Memory</strong>', 'Each waiting request holds a stack, objects, buffers', 'Measure the heap; limit request/response size; GC (lesson 21)'],
          ['<strong>CPU</strong>', 'CPU-heavy tasks do not benefit', 'Keep a pool sized to the core count for computation (lesson 19)'],
          ['<strong>External API quotas</strong>', 'Calling more than allowed → 429', 'Limit concurrency per partner (lesson 52)'],
        ]),
        warn('A common mistake: enabling virtual threads, <em>throwing</em> 5,000 concurrent requests at an application with a 10-connection DB pool, and seeing <strong>response times get worse than before</strong> (because now everything competes for connections instead of queueing at the web layer). Increasing the number of threads is not the goal: <strong>overall latency and throughput</strong> are the goal.'),

        h('4. Measure before you believe: a load experiment'),
        code(J`
// Test endpoint: simulates I/O waiting (a slow DB/HTTP call of 200 ms) then returns a result
@RestController
class LoadTestController {

    @GetMapping("/lab/slow")
    Map<String, Object> slow() throws InterruptedException {
        Thread.sleep(Duration.ofMillis(200));                               // blocks: a platform thread holds the thread, a virtual thread releases the carrier
        return Map.of("thread", Thread.currentThread().toString(), "virtual", Thread.currentThread().isVirtual());
    }
}
`, { title: 'Experiment endpoint (for learning only, remove before deployment)' }),
        code(J`
# Configuration A: virtual threads OFF, Tomcat max 200 threads
java -jar app.jar --spring.threads.virtual.enabled=false --server.tomcat.threads.max=200

# Configuration B: virtual threads ON
java -jar app.jar --spring.threads.virtual.enabled=true

# Load tool: hey (or wrk, k6, JMeter): 2000 requests, 1000 concurrent
hey -n 2000 -c 1000 http://localhost:8080/lab/slow
`, { lang: 'bash' }),
        table(['Metric to record', 'Meaning'], [
          ['Throughput (req/s)', 'Higher is better (for the same load)'],
          ['Latency p50 / p95 / p99', 'More important than the average; the tail (p99) reveals queueing problems'],
          ['OS thread count (<code>jcmd Thread.print</code>, <code>jstat</code>)', 'Virtual threads do not increase the number of OS threads'],
          ['Heap/GC (<code>-Xlog:gc</code>)', 'Memory cost changes'],
          ['Error rate / timeouts', 'How the system behaves under overload'],
        ]),
        p('Theoretical result for the endpoint above: with 1000 concurrent requests and 200 threads, each "wave" handles 200 requests × 200 ms, so 2000 requests take about <strong>2 seconds</strong> and p99 latency is high due to queueing; with virtual threads all 1000 wait in parallel, so it takes about <strong>0.4 seconds</strong>. Measure it yourself to get numbers for <em>your machine</em>. Then replace <code>Thread.sleep</code> with a real database query to see the connection pool bottleneck effect from section 3.'),
        tip('The experiment must be <strong>fair</strong>: same machine, same JVM, warm up first, run multiple times, record the configuration. A single number measured once on a machine busy with other work tells you nothing.'),

        h('5. Pitfalls and how to avoid them'),
        table(['Issue', 'Description', 'Handling'], [
          ['<strong>Pinning</strong>', 'A virtual thread is pinned to its carrier while running a native/foreign function (with Java 24+, <code>synchronized</code> almost never causes pinning anymore)', 'Use JFR, the <code>jdk.VirtualThreadPinned</code> event (lesson 63); keep pinned regions short; update libraries/JDBC drivers'],
          ['<strong>Heavy ThreadLocal / MDC</strong>', 'Each virtual thread has its own copy; thousands of copies cost memory; they do not propagate to other threads automatically', 'Keep ThreadLocals small; consider <code>ScopedValue</code> (lesson 20); copy the MDC when switching threads'],
          ['<strong>Self-created thread pools</strong>', 'Old code creates <code>Executors.newFixedThreadPool</code> to "limit" threads', 'Replace with virtual-thread-per-task + Semaphore when the goal is to limit resources'],
          ['<strong>Applications without a web server</strong>', 'Virtual threads are daemon threads: the JVM may exit early', '<code>spring.main.keep-alive=true</code>'],
          ['<strong>Old monitoring tools</strong>', 'Thread dumps/profilers assume few threads', 'Use JFR, <code>jcmd Thread.dump_to_file -format=json</code> (lesson 63); update APM tools'],
          ['<strong>CPU-bound code</strong>', 'Not faster', 'Move it to a separate pool sized to the core count'],
        ]),
        code(J`
// Explicit resource limiting instead of "limiting by having few threads"
@Service
class ExternalReportClient {

    @ConcurrencyLimit(20)                                // at most 20 concurrent calls to the report service (lesson 52)
    public Report fetch(String id) { return restClient.get().uri("/reports/{id}", id).retrieve().body(Report.class); }
}
`),
        warn('<strong>Do not pool virtual threads</strong> and do not rely on thread pool size to "protect" a resource: it stops working once you switch to virtual threads. Protect the resource directly (a connection pool of reasonable size, <code>Semaphore</code>, rate limit).'),

        h('6. Should you enable it? A decision checklist'),
        table(['Situation', 'Recommendation'], [
          ['Spring MVC API calling DB/HTTP, many concurrent requests, Java 21+', '<strong>Try enabling it</strong>: usually beneficial, low risk; <em>measure</em> before/after and tune the connection pool'],
          ['CPU-bound application (image processing, encryption)', 'No benefit; keep a pool sized to the core count'],
          ['Already running WebFlux stably', 'No need to change yet (lesson 53)'],
          ['Still on Java 17/21 with many libraries using <code>synchronized</code> + I/O', 'Beware of pinning; prefer upgrading to Java 24+/25'],
          ['Small application, low load', 'Not needed; enabling it does no harm, but do not expect a change'],
        ]),
        note('Enabling virtual threads is <strong>a single line of configuration</strong>, so it is very cheap to try but also easy to over-hype. A good process: set a measurable goal (for example p95 &lt; 300 ms at 500 requests/second), measure the current configuration, enable it, measure again, tune the new bottlenecks, and only then decide. Lessons 61–63 provide the observability and diagnostic tools for this.'),
      ],
      summary: [
        '<code>spring.threads.virtual.enabled=true</code> (Java 21+, 24+ recommended): the web server, <code>applicationTaskExecutor</code>, scheduler, and JDK HTTP client use virtual threads.',
        'Thread pool size settings stop having any effect; concurrency limits must be done with Semaphore/<code>@ConcurrencyLimit</code>.',
        'New bottlenecks: the DB connection pool, downstream services, memory, CPU: virtual threads do not remove them.',
        'Always measure before/after with a fair load experiment (p50/p95/p99, OS threads, GC, errors).',
        'Pitfalls: pinning (native), ThreadLocal/MDC, self-created pools, applications without a web server (keep-alive), old monitoring tools.',
      ],
      exercises: [
        { title: 'A/B experiment', desc: 'Add the <code>/lab/slow</code> endpoint (200 ms). Run with virtual threads off (Tomcat 200 threads) and on; use <code>hey -n 2000 -c 1000</code>. Build a table of throughput, p50/p95/p99, OS thread count (<code>jcmd</code>) and draw a conclusion.', hint: 'Warm up first with a small load run; run each configuration at least 3 times.' },
        { title: 'Connection pool bottleneck', desc: 'Replace <code>sleep</code> with a <code>SELECT pg_sleep(0.2)</code> query through <code>JdbcClient</code> with a Hikari pool of 10. Enable virtual threads and observe connection-acquisition errors/timeouts under heavy load. Adjust <code>maximum-pool-size</code> and <code>connection-timeout</code>, then measure again.', hint: 'The <code>hikaricp.connections.pending</code> metric (lesson 61) shows the connection-acquisition queue.' },
        { title: 'Bulkhead instead of pool size', desc: 'Add <code>@ConcurrencyLimit(20)</code> to a method that calls a slow external service. Run 500 concurrent requests and prove that the external service never receives more than 20 simultaneous calls (count with an <code>AtomicInteger</code> on the fake service side).', hint: 'This is how you keep the limit once the thread pool no longer does that job.' },
        { title: 'Hunting pinning', desc: 'Record JFR (<code>-XX:StartFlightRecording</code>) while running load with virtual threads and look for the <code>jdk.VirtualThreadPinned</code> event. Explain the result (or the absence of any event) on Java 25.', hint: 'Open the <code>.jfr</code> file with <code>jfr print --events jdk.VirtualThreadPinned</code> or JDK Mission Control.' },
      ],
      quiz: [
        { q: 'After enabling virtual threads, does the <code>server.tomcat.threads.max=200</code> property still limit concurrency?', options: ['Yes, it still limits to 200', 'No: virtual threads run on a shared carrier pool; you must limit resources another way (Semaphore, DB pool…)', 'Only when using Jetty', 'Only with @Async'], answer: 1, explain: 'Thread pool configuration is no longer a protection mechanism; limit the resource directly.' },
        { q: 'One reason latency can get worse after enabling virtual threads?', options: ['Virtual threads are always slower', 'Many requests compete for a small DB connection pool, creating a new bottleneck', 'Because Java 25 does not support it', 'Because JSON configuration is lost'], answer: 1, explain: 'Removing the thread bottleneck exposes the connection pool/downstream service bottleneck.' },
        { q: 'Which kind of task do virtual threads NOT help with?', options: ['Waiting on I/O (DB, HTTP)', 'CPU-heavy computation', 'Calling many services in parallel', 'Thread-per-request servers'], answer: 1, explain: 'The limit is the number of CPU cores; keep a pool sized to the core count for computation.' },
        { q: 'What is the right process to decide on enabling virtual threads?', options: ['Enable them because they are "modern"', 'Set a measurable goal, measure first, enable, measure after, tune the new bottlenecks, then decide', 'Never enable them', 'Just read the marketing'], answer: 1, explain: 'Performance must be proven with numbers from your own system.' },
      ],
    },

    /* ─────────────────────── PHASE 7 PROJECT ─────────────────────── */
    p7: {
      time: '18–24 hours', level: 'Capstone',
      project: true,
      goals: [
        'Extend the Library API into a multi-component system communicating over HTTP, messaging, push events, and background tasks',
        'Apply resilience (timeout, retry, bulkhead), messaging with idempotency, SSE, scheduled jobs that are safe across multiple instances, and virtual threads',
        'Prove it with tests and load experiments; deliberately choose one advanced interface (GraphQL or gRPC)',
      ],
      blocks: [
        h('1. Problem statement'),
        p('Extend the <strong>Library API</strong> (Phase 6) according to the integration requirements below. This project does not add much new business logic; it verifies that you can <em>connect systems together in a fault-tolerant way</em>.'),

        h('2. Requirements'),
        h3('A. Fault-tolerant calls to an external service (lessons 51–52)'),
        ul([
          'A fake <strong>isbn-service</strong> (a small separate Spring Boot application, or WireMock) provides <code>GET /books/{isbn}</code>; it can be configured to be slow or fail randomly.',
          '<code>IsbnLookup</code> wraps an <strong>HTTP Service Client</strong> (or <code>RestClient</code>) with connect/read timeouts, maps the external DTO to your own <code>BookMetadata</code>, and forwards <code>X-Request-Id</code>.',
          '<code>@EnableResilientMethods</code>: <code>@Retryable</code> only for transient errors (503/timeout), exponential backoff + jitter, <strong>no retry on 4xx</strong>; <code>@ConcurrencyLimit</code> caps concurrency to isbn-service.',
          'When creating an item, <strong>look up the ISBN metadata</strong>; if the service is down, <em>degrade gracefully</em> (still create the item with reduced data and mark it <code>metadata_pending</code>), with a background job to fill it in later.',
          'Test with WireMock: a transient failure then success (exactly 3 calls), a 400 error (1 call), a timeout, and the service being completely down.',
        ]),
        h3('B. Events via Kafka (lesson 55)'),
        ul([
          'When a loan is created/returned, publish a <code>LoanEvent</code> (with a UUID <code>eventId</code>) to the <code>loan-events</code> topic, key = <code>memberId</code>, <strong>after the transaction commits</strong> (<code>@TransactionalEventListener(AFTER_COMMIT)</code>).',
          'A second service, <strong>notification-service</strong> (a separate Spring Boot application, or a module), receives the event and writes a "notification" to its own table; the <strong>consumer is idempotent</strong> using a <code>processed_events</code> table.',
          'Processing failures: <code>DefaultErrorHandler</code> + <code>DeadLetterPublishingRecoverer</code> with bounded backoff; bad messages go to <code>loan-events-dlt</code>; JSON via the Jackson 3 serializer, trusting only your own package.',
          '<strong>Design note (write it in the README):</strong> what happens if the application dies right after the commit but before sending to Kafka? Propose a fix (hint: the outbox pattern, lesson 74) and state clearly that this is the remaining weakness of the current version.',
        ]),
        h3('C. Live data push (lesson 54)'),
        ul([
          '<code>GET /api/events</code> (SSE, <code>LIBRARIAN</code> only) emits <code>loan-created</code>, <code>loan-returned</code>; with heartbeat, emitter cleanup, and event <code>id</code>.',
          'A static HTML page uses streaming <code>fetch</code> (because <code>EventSource</code> cannot send an <code>Authorization</code> header) to display events live; correct CORS (lesson 49).',
          'When running 2 instances, a librarian connected to instance B still sees events that happen on instance A (via Kafka or Redis Pub/Sub).',
        ]),
        h3('D. Background tasks (lesson 57)'),
        ul([
          'A daily <code>@Scheduled</code> job at 08:00 Vietnam time: remind members of due dates; <strong>only one instance runs it</strong> (advisory lock) and it is <strong>idempotent</strong> (<code>reminded_on</code>); the logic lives in a service testable with <code>Clock.fixed</code>.',
          'A keyset batch job (500 per batch) to fill in ISBN metadata for <code>metadata_pending</code> items; safe to re-run.',
          'Optional extension: Spring Batch importing 100,000 items from CSV (check the Batch 6.x documentation for job/step syntax).',
        ]),
        h3('E. One advanced interface: choose one of two (lesson 56)'),
        ul([
          '<strong>GraphQL:</strong> <code>Item</code>/<code>Author</code>/<code>Loan</code> schema, an <code>items</code> query with Connection pagination, <code>@BatchMapping</code> for authors, <code>@PreAuthorize</code> authorization at the service level, a query-counting test proving there is no N+1, GraphiQL only in the dev profile.',
          '<strong>OR gRPC:</strong> <code>library.proto</code> with <code>GetItem</code> and <code>StreamOverdue</code>, <code>@GrpcService</code>, correct gRPC status codes, a client with deadlines, tried out with <code>grpcurl</code>; protected with an interceptor/JWT.',
          'Write 5–8 lines in the README explaining <em>why</em> you chose this one and when REST is still enough.',
        ]),
        h3('F. Virtual threads and measurement (lesson 58)'),
        ul([
          'Enable <code>spring.threads.virtual.enabled=true</code> in a separate profile; run an A/B experiment with <code>hey</code>/<code>k6</code> on one endpoint that calls the slow isbn-service and one endpoint that hits the DB.',
          'Record a results table (throughput, p50/p95/p99, OS thread count, errors) for both configurations, and <strong>tune the connection pool size</strong> then measure again; write observations about the new bottleneck that appears.',
          'Use <code>@ConcurrencyLimit</code> to limit calls to isbn-service and prove the limit is effective.',
        ]),
        h3('G. Testing and operations'),
        ul([
          'Testcontainers: PostgreSQL, Redis, Kafka (<code>@ServiceConnection</code>); Awaitility for asynchronous tests; WireMock for the external service.',
          'Tests that prove: retry happens the correct number of times; the consumer processes exactly once even with duplicate messages; bad messages go to the DLT; the job does not run twice when triggered twice concurrently.',
          '<code>compose.yaml</code> brings up PostgreSQL, Redis, Kafka, and Keycloak; the README explains how to run the whole system and the failure scenarios to try (stop isbn-service, stop Kafka, kill an instance).',
        ]),

        h('3. Suggested architecture'),
        code(J`
                        ┌──────────────┐  HTTP (RestClient, timeout, retry)   ┌──────────────┐
 Client ──REST/GraphQL─►│ Library API  │──────────────────────────────────────►│ isbn-service │
   ▲ SSE                │ (2 instances)│                                       └──────────────┘
   │                    └──────┬───────┘
   │                           │ AFTER_COMMIT: LoanEvent                ┌─────────────────────┐
   │                           ▼                                        │ notification-service │
   │                    [Kafka: loan-events]──────idempotent consumer──►│  + processed_events  │
   │                           │ └─► loan-events-dlt (bad messages)       └─────────────────────┘
   └──── SSE received from any instance (via Kafka / Redis Pub/Sub)
 PostgreSQL (data + advisory lock)  ·  Redis (cache, rate limit)  ·  Keycloak (identity)
`, { lang: 'text' }),

        h('4. Implementation roadmap'),
        table(['Stage', 'Work to do', 'Suggested time'], [
          ['1', 'Fake isbn-service, <code>IsbnLookup</code> with timeout, DTO mapping, WireMock tests', '3 hours'],
          ['2', 'Resilience: <code>@Retryable</code>, <code>@ConcurrencyLimit</code>, graceful degradation, call-counting tests', '3 hours'],
          ['3', 'Kafka: publish events after commit, idempotent notification-service, DLT, Testcontainers', '5 hours'],
          ['4', 'SSE + HTML page; reminder job with lock; batch job to fill in metadata', '4 hours'],
          ['5', 'GraphQL or gRPC; N+1 test / grpcurl; security', '4 hours'],
          ['6', 'Virtual threads: A/B experiment, pool tuning, report; README and failure scenarios', '3 hours'],
        ]),

        h('5. Self-assessment criteria'),
        ul([
          'With isbn-service down: creating an item still succeeds (degraded), does not hang beyond the timeout, and logs the reason clearly; when it is back up, the metadata-filling job runs.',
          'isbn-service returns 503 twice then 200: exactly 3 calls; returns 400: exactly 1 call (proven by tests).',
          'Sending the same <code>LoanEvent</code> twice: the notification is created only once; the bad message sits in the DLT and the main flow keeps running.',
          'Running 2 instances of the Library API: the reminder job runs on only one instance each time; SSE on this instance receives events produced by the other instance.',
          'Every network call has a timeout; every consumer is idempotent; every job can be safely re-run.',
          'The load experiment table has real numbers with an analysis of the connection pool bottleneck; no gut-feeling conclusions.',
          'The README accurately describes the remaining weakness (the gap between commit and sending to Kafka) and how to fix it.',
        ]),
        h3('Extensions'),
        ul([
          'Implement a real <strong>outbox pattern</strong> (an <code>outbox</code> table in the same transaction + a publisher process) and compare reliability (preparation for lesson 74).',
          'Add a circuit breaker (Resilience4j) for isbn-service and compare it with retry + timeout.',
          'Use RabbitMQ for a "to-do" queue (sending email) alongside Kafka for events; present your choices.',
          'Spring Batch importing a 100,000-item CSV with skip/retry and restart after killing the process.',
          'Observe with Micrometer/OpenTelemetry (preparation for lesson 61): a trace that travels across HTTP and Kafka.',
        ]),
      ],
      summary: [
        'You now have a multi-component system that communicates fault-tolerantly: HTTP with timeout/retry/bulkhead, Kafka with idempotent consumers and a DLT, SSE, background jobs safe across multiple instances, a GraphQL/gRPC interface, and virtual threads backed by measured numbers.',
        'The through-line lesson: <strong>networks fail, messages duplicate, instances multiply</strong>: design for it, then prove it with tests.',
        'Phase 8 will equip you with tools for <strong>deep testing and observability</strong> (metrics, tracing, centralized logging, profiling) so you can see and operate this system.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 18 ───────────────────────── */
    18: {
      time: '120 min', level: 'Advanced',
      goals: [
        'Distinguish concurrency from parallelism; understand why multithreaded programs are so error-prone',
        'Create and control Threads; recognize race conditions and fix them with synchronized, Atomic, and Lock',
        'Use the java.util.concurrent utilities: ConcurrentHashMap, BlockingQueue, CountDownLatch, Semaphore',
        'Manage threads with ExecutorService and choose a sensible pool size',
        'Build asynchronous pipelines with CompletableFuture: composition, error handling, timeouts',
      ],
      blocks: [
        h('1. Why multithreading?'),
        p('<strong>Concurrency</strong> is a way of structuring a program so that several tasks make progress in an interleaved fashion. <strong>Parallelism</strong> means several tasks really run at the same time on multiple CPU cores. A web server needs concurrency because it must serve thousands of requests at once, and each request often has to wait on a database or the network.'),
        table(['Task type', 'Bottleneck', 'How to speed up'], [
          ['CPU-bound (compression, encryption, computation)', 'Number of CPU cores', 'Parallelize; threads ≈ number of cores'],
          ['I/O-bound (DB, HTTP, files)', 'Waiting time', 'Many concurrent tasks; virtual threads fit very well (lesson 19)'],
        ]),
        note('Multithreading does not make a program faster by itself. It adds complexity, hard-to-reproduce bugs, and synchronization overhead. Measure before you optimize.'),

        h('2. Creating and controlling Threads'),
        code(J`
Thread t = new Thread(() ->
    System.out.println("Running in " + Thread.currentThread().getName()));
t.start();     // creates a new thread that executes the lambda
t.join();      // the calling thread waits for t to finish
// t.run();    // WRONG: just a normal method call on the current thread
`),
        p('Interruption is a <strong>cooperative</strong> mechanism: <code>interrupt()</code> only sets a flag and wakes up blocking calls (<code>sleep</code>, <code>wait</code>, <code>take</code>…) by throwing <code>InterruptedException</code>. The thread itself must check the flag and stop.'),
        code(J`
Runnable worker = () -> {
    try {
        while (!Thread.currentThread().isInterrupted()) {
            doSomeWork();
            Thread.sleep(100);                    // throws InterruptedException when interrupted
        }
    } catch (InterruptedException e) {
        Thread.currentThread().interrupt();       // restore the interrupt flag, then exit
    }
};
`),
        warn('Do not swallow <code>InterruptedException</code> with <code>catch (…) {}</code>. Either let it propagate, or call <code>Thread.currentThread().interrupt()</code> again so the upper layers still know the thread was asked to stop.'),

        h('3. Race condition — the classic bug'),
        code(J`
class Counter {
    int n;
    void inc() { n++; }          // n++ = read, add, write: NOT atomic
}

var c = new Counter();
Runnable r = () -> { for (int i = 0; i < 100_000; i++) c.inc(); };
var t1 = new Thread(r);
var t2 = new Thread(r);
t1.start(); t2.start();
t1.join();  t2.join();
System.out.println(c.n);         // usually LESS than 200000, and different on every run
`, { out: '137482   (the result changes on every run)' }),
        p('Three fixes, from simplest to most flexible:'),
        code(J`
// 1) synchronized: only one thread may enter at a time
class SafeCounter {
    private int n;
    synchronized void inc() { n++; }
    synchronized int get() { return n; }
}

// 2) Atomic: lock-free, uses the CPU compare-and-swap instruction
AtomicInteger counter = new AtomicInteger();
counter.incrementAndGet();

// 3) Explicit Lock: adds tryLock, timeouts, interruptibility
ReentrantLock lock = new ReentrantLock();
lock.lock();
try {
    shared++;
} finally {
    lock.unlock();               // always unlock in finally
}
`),
        tip('Need a counter that many threads write to very heavily (statistics, metrics)? Use <code>LongAdder</code>: it is faster than <code>AtomicLong</code> under high contention.'),
        p('<strong>Visibility:</strong> without synchronization, one thread may not see the value another thread just wrote. <code>volatile</code> guarantees that writes and reads see each other but does <em>not</em> make <code>n++</code> atomic.'),
        code(J`
class Task {
    private volatile boolean running = true;     // without volatile, the loop may run forever
    void stop() { running = false; }
    void loop() { while (running) { /* … */ } }
}
`),

        h('4. Utilities in java.util.concurrent'),
        table(['Class', 'Use when'], [
          ['<code>ConcurrentHashMap</code>', 'A map shared by many threads; offers atomic <code>merge</code> and <code>computeIfAbsent</code>'],
          ['<code>CopyOnWriteArrayList</code>', 'Very many reads, very few writes (listener lists)'],
          ['<code>BlockingQueue</code>', 'Producer-consumer: <code>put</code> waits when full, <code>take</code> waits when empty'],
          ['<code>CountDownLatch</code>', 'Wait for N events to complete before continuing'],
          ['<code>Semaphore</code>', 'Limit how many threads can access a resource at once'],
          ['<code>ReadWriteLock</code>', 'Many concurrent readers, one exclusive writer'],
        ]),
        code(J`
BlockingQueue<Integer> queue = new ArrayBlockingQueue<>(10);

Thread producer = new Thread(() -> {
    try {
        for (int i = 1; i <= 5; i++) queue.put(i);     // waits if the queue is full
        queue.put(-1);                                  // end-of-stream signal
    } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
});

Thread consumer = new Thread(() -> {
    try {
        for (int v; (v = queue.take()) != -1; ) {       // waits if the queue is empty
            System.out.println("received " + v);
        }
    } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
});

producer.start();
consumer.start();
`, { title: 'Producer – Consumer' }),

        h('5. Deadlock'),
        p('A deadlock happens when threads hold locks and wait for each other\'s locks. Example: thread A locks <code>x</code> and then requests <code>y</code>; thread B locks <code>y</code> and then requests <code>x</code>.'),
        code(J`
// Thread A                             // Thread B
synchronized (x) {                      synchronized (y) {
    synchronized (y) { … }                  synchronized (x) { … }
}                                       }
// A holds x and waits for y; B holds y and waits for x → stuck forever
`, { lang: 'text' }),
        ul([
          '<strong>Always acquire locks in the same order</strong> everywhere.',
          'Hold locks as briefly as possible; do not call foreign code (callbacks) while holding a lock.',
          'Use <code>tryLock(timeout)</code> to give up instead of waiting forever.',
          'When in doubt, run <code>jcmd &lt;pid&gt; Thread.print</code>: the JVM will report "Found one Java-level deadlock".',
        ]),

        h('6. ExecutorService — don\'t new Thread yourself'),
        p('Creating threads by hand is expensive and hard to control. <code>ExecutorService</code> separates <em>what needs to be done</em> from <em>how it runs</em>.'),
        code(J`
void main() throws Exception {
    try (var pool = Executors.newFixedThreadPool(4)) {      // Java 19+: automatically close() and waits for completion
        List<Future<Integer>> futures = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            int n = i;
            futures.add(pool.submit(() -> n * n));           // a Callable that returns a value
        }
        for (Future<Integer> f : futures) {
            System.out.println(f.get());                     // get() blocks; errors are wrapped in ExecutionException
        }
    }
}
`, { out: '1\n4\n9\n16\n25' }),
        table(['Pool type', 'Characteristics'], [
          ['<code>newFixedThreadPool(n)</code>', 'n fixed threads; unbounded queue'],
          ['<code>newCachedThreadPool()</code>', 'Creates threads on demand, unbounded (beware of explosion)'],
          ['<code>newScheduledThreadPool(n)</code>', 'Delayed / periodic execution'],
          ['<code>newVirtualThreadPerTaskExecutor()</code>', 'One virtual thread per task (lesson 19)'],
        ]),
        warn('<strong>Pool size:</strong> for CPU-bound tasks use ≈ the number of cores (<code>Runtime.getRuntime().availableProcessors()</code>). I/O-bound tasks need more (or use virtual threads). A pool with an unbounded queue can accumulate millions of tasks and exhaust memory.'),

        h('7. CompletableFuture — composing asynchronous steps'),
        p('<code>Future</code> only lets you "wait, then get". <code>CompletableFuture</code> lets you <strong>chain</strong> steps, combine several results, and handle errors without blocking.'),
        code(J`
CompletableFuture<User> user = CompletableFuture.supplyAsync(() -> userService.find(id));
CompletableFuture<List<Order>> orders = CompletableFuture.supplyAsync(() -> orderService.findBy(id));

CompletableFuture<String> page = user
    .thenCombine(orders, (u, o) -> render(u, o))            // wait for both, then combine
    .orTimeout(2, TimeUnit.SECONDS)                         // after 2 seconds → TimeoutException
    .exceptionally(ex -> "Page temporarily unavailable: " + ex.getMessage());   // fallback value

String html = page.join();                                  // block only at the outermost boundary
`),
        table(['Method', 'Meaning'], [
          ['<code>thenApply(fn)</code>', 'Transforms the result (synchronously), like <code>map</code>'],
          ['<code>thenCompose(fn)</code>', 'fn returns another CompletableFuture, like <code>flatMap</code>'],
          ['<code>thenCombine(other, fn)</code>', 'Combines the results of two independent futures'],
          ['<code>thenAccept(consumer)</code>', 'Consumes the result, returns nothing'],
          ['<code>allOf(...)</code> / <code>anyOf(...)</code>', 'Wait for all / wait for the first one to finish'],
          ['<code>exceptionally</code> / <code>handle</code>', 'Catch errors / handle both success and failure'],
          ['<code>orTimeout</code> / <code>completeOnTimeout</code>', 'Fail on timeout / use a default value'],
        ]),
        code(J`
List<CompletableFuture<Integer>> tasks = urls.stream()
    .map(u -> CompletableFuture.supplyAsync(() -> fetchLength(u), executor))
    .toList();

CompletableFuture.allOf(tasks.toArray(CompletableFuture[]::new)).join();
int total = tasks.stream().mapToInt(CompletableFuture::join).sum();
`),
        warn('<code>supplyAsync</code> without an executor uses <code>ForkJoinPool.commonPool()</code>, which is shared across the whole JVM and has few threads. Blocking I/O tasks should pass their own executor. Errors in the chain are "swallowed" if you never <code>join/get</code> or attach <code>exceptionally</code>.'),
        note('Spring connection: each web request runs on a Tomcat thread; <code>@Async</code> hands work to a <code>TaskExecutor</code>; <code>@Scheduled</code> runs on a scheduling pool. In phase 7 you will see virtual threads remove much of the need to write this kind of asynchronous code.'),
      ],
      summary: [
        'A race condition occurs when several threads write shared data; fix it with <code>synchronized</code>, Atomic, Lock, or immutable structures.',
        'Use <code>ExecutorService</code> instead of <code>new Thread</code>; the pool must have a sensible size.',
        'Always handle <code>InterruptedException</code> properly.',
        '<code>CompletableFuture</code> composes asynchronous tasks; always attach error handling and a timeout.',
      ],
      exercises: [
        { title: 'Prove the race condition', desc: 'Run the <code>Counter</code> example 10 times and record the results. Then fix it three ways (<code>synchronized</code>, <code>AtomicInteger</code>, <code>LongAdder</code>) and compare timings with 8 threads, each doing 1 million increments.', hint: 'Use <code>System.nanoTime()</code>; remember to <code>join()</code> all threads before printing the result.' },
        { title: 'Multi-threaded Producer – Consumer', desc: 'Extend the example to 2 producers and 3 consumers. Use a "poison pill" or <code>CountDownLatch</code> to shut down cleanly, and print the total number of items processed.', hint: 'With several consumers, each consumer needs to receive its own poison pill.' },
        { title: 'Create a deadlock, then fix it', desc: 'Deliberately write a two-lock deadlock, confirm it with <code>jcmd Thread.print</code>, then fix it with a consistent lock order.', hint: 'Use <code>Thread.sleep(50)</code> between the two lock acquisitions to make the deadlock easier to trigger.' },
        { title: 'Aggregate a page from 3 sources', desc: 'Simulate 3 slow services (<code>Thread.sleep</code> 300–800 ms). Use <code>CompletableFuture</code> to call them in parallel, combine the results, with a 1-second timeout and a default value when a source fails.', hint: '<code>completeOnTimeout</code> for each source, <code>thenCombine</code> twice or <code>allOf</code>.' },
      ],
      quiz: [
        { q: 'Why is <code>count++</code> on a shared <code>int</code> variable not safe?', options: ['Because int is too small', 'Because it consists of three steps (read, add, write) and other threads can interleave in between', 'Because Java does not support ++', 'Because it must be declared static'], answer: 1, explain: 'Two threads read the same old value, both add 1, and both write it back, so one increment is lost.' },
        { q: 'What does <code>volatile</code> guarantee?', options: ['That <code>n++</code> is atomic', 'That other threads see the most recently written value', 'That only one thread can access the variable', 'That the variable is stored on disk'], answer: 1, explain: '<code>volatile</code> guarantees visibility and ordering, not atomicity of a sequence of operations.' },
        { q: 'When you catch <code>InterruptedException</code> and cannot rethrow it, what should you do?', options: ['Ignore it', 'Print the stack trace and continue', 'Call <code>Thread.currentThread().interrupt()</code> to restore the interrupt flag', 'Call <code>System.exit(1)</code>'], answer: 2, explain: 'When the exception is thrown, the interrupt flag is cleared. Restore the flag so code in the upper layers still notices the request to stop.' },
        { q: 'What is the difference between <code>thenApply</code> and <code>thenCompose</code>?', options: ['No difference', '<code>thenCompose</code> is used when the mapping function returns another CompletableFuture (like flatMap)', '<code>thenApply</code> runs asynchronously while thenCompose does not', '<code>thenCompose</code> can only be used with exceptions'], answer: 1, explain: 'Use <code>thenApply</code> with a function that returns a plain value. If the function returns a CompletableFuture, use <code>thenCompose</code> to avoid nesting <code>CompletableFuture&lt;CompletableFuture&lt;T&gt;&gt;</code>.' },
      ],
    },

    /* ───────────────────────── LESSON 19 ───────────────────────── */
    19: {
      time: '90 min', level: 'Advanced',
      goals: [
        'Understand why traditional threads (platform threads) do not scale and how virtual threads solve this',
        'Create virtual threads with the standard APIs; use newVirtualThreadPerTaskExecutor',
        'Learn the usage rules: no pooling, limit with Semaphore, beware of ThreadLocal and pinning',
        'Know when to use them and when not to; enable virtual threads in Spring Boot',
      ],
      blocks: [
        h('1. The problem with traditional threads'),
        p('Each <em>platform thread</em> maps 1-to-1 to an operating system thread, costing about 1 MB of stack plus context-switch overhead. A machine can typically run only a few thousand threads. The "one thread per request" model is simple and easy to debug, but when threads spend most of their time just <strong>waiting</strong> (DB, HTTP), they hold resources while doing nothing.'),
        p('The old escape route was asynchronous/reactive programming: efficient, but the code is hard to read and debug, and stack traces are meaningless. <strong>Virtual threads</strong> (Project Loom, final in Java 21) let you keep the synchronous coding style while scaling to hundreds of thousands of concurrent tasks.'),

        h('2. How virtual threads work'),
        code(J`
Virtual thread  ──mount──►  Carrier thread (platform thread in a ForkJoinPool, ≈ number of CPU cores)
     │                                │
     │  hits a blocking call (sleep, I/O…)   │
     └──unmount (stack saved to heap)──┘   → the carrier is reused for another virtual thread
`, { lang: 'text' }),
        ul([
          'Virtual threads are very cheap: creating millions is fine; the stack lives on the heap and grows and shrinks on demand.',
          'When a blocking operation occurs (most JDK I/O APIs), the JVM <strong>unmounts</strong> the virtual thread from the carrier so the carrier can do other work, then mounts it again when it is ready.',
          'To your code it is still a normal <code>Thread</code>: same API, same way of debugging.',
        ]),
        table(['', 'Platform thread', 'Virtual thread'], [
          ['Creation cost', 'High (OS thread, ~1 MB)', 'Very low (a few KB, on the heap)'],
          ['Feasible count', 'Thousands', 'Millions'],
          ['Scheduling', 'Operating system', 'JVM (ForkJoinPool)'],
          ['Pooling', 'Should be pooled for reuse', '<strong>Do not pool</strong>; create a new one per task'],
          ['Best for', 'CPU-bound, long-running tasks', 'I/O-bound, very large numbers of concurrent tasks'],
        ]),

        h('3. How to create them'),
        code(J`
// Way 1: run immediately
Thread vt = Thread.startVirtualThread(() -> System.out.println("hello from a virtual thread"));
vt.join();

// Way 2: builder, with a name
Thread named = Thread.ofVirtual().name("worker-", 1).start(() -> doWork());

// Way 3 (recommended): an executor with one virtual thread per task
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    IntStream.range(0, 100_000).forEach(i ->
        executor.submit(() -> {
            Thread.sleep(Duration.ofSeconds(1));      // blocks but does not hold the carrier
            return i;
        }));
}   // close() waits for all tasks to finish

Thread.currentThread().isVirtual();                   // check
`),
        p('100,000 tasks, each sleeping for 1 second, take about <strong>1–2 seconds</strong> in total on virtual threads. With a pool of 200 platform threads, the same work takes about <strong>500 seconds</strong>. This is the strength of virtual threads.'),
        tip('To see it for yourself, measure it: write the same snippet with <code>newFixedThreadPool(200)</code> and <code>newVirtualThreadPerTaskExecutor()</code>, and print <code>Duration.between(start, Instant.now())</code>.'),

        h('4. Usage rules'),
        ol([
          '<strong>Do not pool virtual threads.</strong> They are cheap to create and meant to be used once; pooling defeats the purpose.',
          '<strong>One virtual thread per task</strong>, even when a task has to do many small jobs.',
          '<strong>Limit other resources with <code>Semaphore</code></strong>, not with the thread pool size. For example, allow only 20 concurrent connections to an external API.',
          '<strong>Avoid large or heavy <code>ThreadLocal</code> values</strong>: millions of threads means millions of copies. Prefer <code>ScopedValue</code> (lesson 20).',
          '<strong>Do not use them for CPU-bound work.</strong> Pure computation is not faster, because the number of CPU cores is still the limit.',
        ]),
        code(J`
Semaphore limit = new Semaphore(20);       // at most 20 concurrent calls

try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    for (String url : urls) {
        executor.submit(() -> {
            limit.acquire();
            try {
                return httpClient.send(request(url), HttpResponse.BodyHandlers.ofString());
            } finally {
                limit.release();
            }
        });
    }
}
`, { title: 'Limiting concurrency with a Semaphore' }),

        h('5. Pinning — a trap to know about'),
        p('When a virtual thread is <strong>pinned</strong> to its carrier, it cannot unmount when it blocks, and the carrier is held. Since Java 24 (<code>JEP 491</code>), <code>synchronized</code> no longer causes pinning in most cases, so the old advice to "replace synchronized with ReentrantLock" is no longer urgent. Pinning can still occur while running a <strong>native method / foreign function</strong>.'),
        note('How to detect it: the JFR event <code>jdk.VirtualThreadPinned</code> (see lesson 63). How to prevent it: keep locks short and avoid calling native libraries that block for long.'),

        h('6. When to use them and when not to'),
        table(['Situation', 'Use virtual threads?'], [
          ['Thread-per-request web server with many DB/HTTP calls', 'Yes, the biggest benefit'],
          ['Calling many external APIs in parallel', 'Yes'],
          ['Image processing, encryption, heavy computation', 'No: use a pool sized to the number of cores'],
          ['Need strict concurrency limits', 'Yes, but with a <code>Semaphore</code>'],
          ['Reactive code that already works well', 'No need to rush a change'],
        ]),

        h('7. Virtual threads in Spring Boot'),
        code(J`
# application.properties
spring.threads.virtual.enabled=true
`, { lang: 'bash', title: 'Enabling virtual threads' }),
        p('With this setting, Spring Boot makes Tomcat/Jetty handle each request on a virtual thread and uses virtual threads for application executors (<code>@Async</code>, <code>@Scheduled</code>…). You keep writing the familiar synchronous code.'),
        warn('Virtual threads do not make the database faster. When tens of thousands of requests demand connections at once, <strong>the connection pool (HikariCP) is still the bottleneck</strong>. Tune the pool size and set appropriate timeouts. Details in phase 7 (lesson 58).'),
      ],
      summary: [
        'Virtual threads: cheap, millions of them, scheduled by the JVM, unmounted when blocking.',
        'No pooling; one thread per task; limit with a Semaphore.',
        'Meant for I/O-bound work; they do not help CPU-bound work.',
        'Java 24+ worries less about pinning with <code>synchronized</code>; native code still needs care.',
        'Spring Boot: <code>spring.threads.virtual.enabled=true</code>.',
      ],
      exercises: [
        { title: 'Compare performance', desc: 'Run 10,000 tasks, each doing <code>Thread.sleep(500ms)</code>, on (a) <code>newFixedThreadPool(100)</code> and (b) <code>newVirtualThreadPerTaskExecutor()</code>. Print the times and explain the difference.', hint: 'In theory: (a) ≈ 10,000 / 100 × 0.5 s = 50 s; (b) ≈ 0.5–1 s.' },
        { title: 'Limit concurrency', desc: 'Simulate an API that can only handle 5 concurrent calls. Run 1,000 tasks on virtual threads but use <code>Semaphore(5)</code>; print the highest number of concurrent calls observed.', hint: 'Use an <code>AtomicInteger</code> that you increment on entry and decrement on exit, updating <code>max</code>.' },
        { title: 'Inspect thread names', desc: 'Print <code>Thread.currentThread()</code> from inside 20 virtual tasks and observe the carrier names (<code>ForkJoinPool-1-worker-N</code>). How many distinct carriers are there? Why?', hint: 'The number of carriers ≈ the number of CPU cores; it can be tuned with <code>-Djdk.virtualThreadScheduler.parallelism=N</code>.' },
      ],
      quiz: [
        { q: 'Which statement about virtual threads is true?', options: ['They need a pool for reuse', 'They should be created fresh for each task and not pooled', 'They only run on Linux', 'They are always faster than platform threads for CPU-bound tasks'], answer: 1, explain: 'Virtual threads are cheap to create, so use one per task; pooling makes no sense.' },
        { q: 'What is the right way to limit concurrent calls to an API to 20 when using virtual threads?', options: ['Limit the number of virtual threads created', 'Use <code>Semaphore(20)</code>', 'Use <code>newFixedThreadPool(20)</code> holding virtual threads', 'It cannot be limited'], answer: 1, explain: 'Limit other resources with a <code>Semaphore</code>, so virtual threads stay cheap and simple.' },
        { q: 'Why does enabling virtual threads in Spring Boot not necessarily make the application faster?', options: ['Because Spring does not support it', 'Because the connection pool or the database can still be the bottleneck', 'Because virtual threads cannot do I/O', 'Because Tomcat cannot use them'], answer: 1, explain: 'Virtual threads let you have many tasks waiting concurrently, but the resources behind them (DB, HTTP) are still limited.' },
      ],
    },

    /* ───────────────────────── LESSON 20 ───────────────────────── */
    20: {
      time: '90 min', level: 'Advanced',
      goals: [
        'Understand the limitations of ThreadLocal and use ScopedValue (final in Java 25) as a replacement',
        'Understand the principle of structured concurrency: child tasks must finish within the scope of the parent task',
        'Use StructuredTaskScope (preview in Java 25) with Joiners and timeouts',
        'Know how to compile/run preview features and the risks of using them in production',
      ],
      blocks: [
        h('1. The problem with ThreadLocal'),
        p('<code>ThreadLocal</code> stores data private to each thread (for example the current user, a trace id). But it has drawbacks:'),
        ul([
          '<strong>Mutable</strong> at any time, from anywhere, which makes it hard to reason about.',
          '<strong>Unbounded lifetime</strong>: forgetting <code>remove()</code> in a thread pool leaks data into other requests.',
          '<strong>Expensive</strong> with millions of virtual threads because each thread holds its own copy; inheriting into child threads requires copying.',
        ]),

        h('2. ScopedValue (final in Java 25)'),
        p('<code>ScopedValue</code> (<code>JEP 506</code>) is an <strong>immutable</strong> value that exists only within the scope of a call and disappears automatically when the scope ends.'),
        code(J`
static final ScopedValue<String> USER = ScopedValue.newInstance();

void handleRequest(String userId) {
    ScopedValue.where(USER, userId).run(() -> {
        service();                          // all code called from here can read USER
    });                                     // outside this point USER is no longer bound
}

void service() { repository(); }

void repository() {
    System.out.println("Querying on behalf of " + USER.get());     // no parameter passing needed
}
`),
        p('Rebinding a value in a nested scope only takes effect inside it and does not "leak" outside:'),
        code(J`
ScopedValue.where(USER, "an").run(() -> {
    System.out.println(USER.get());                              // an
    ScopedValue.where(USER, "binh").run(() ->
        System.out.println(USER.get()));                         // binh
    System.out.println(USER.get());                              // an (restored)
});

USER.isBound();                                                  // false outside the scope
USER.orElse("guest");                                            // fallback value
`, { out: 'an\nbinh\nan' }),
        table(['', 'ThreadLocal', 'ScopedValue'], [
          ['Mutability', 'Mutable (<code>set</code> at any time)', 'No, only rebound in a child scope'],
          ['Lifetime', 'Until <code>remove()</code> / the thread dies', 'Bounded by the <code>run/call</code> invocation'],
          ['Cost with many virtual threads', 'High', 'Low'],
          ['Passing to child threads', 'Copying (InheritableThreadLocal)', 'Automatic with <code>StructuredTaskScope</code>'],
        ]),

        h('3. Structured concurrency — the idea'),
        p('With <code>ExecutorService</code>, if one child task fails the others keep running (thread leak), and if the parent task is cancelled, the children do not know. Structured concurrency applies the same principle as a <code>try</code> block: <strong>every child task must finish before the parent\'s scope ends</strong>.'),
        code(J`
Unstructured:                         Structured:
  parent ─► fork A                      ┌─ parent ──────────────┐
     └─► fork B   (A, B may             │   ├─ A                │
                  outlive the parent)   │   └─ B                │
                                        └─ the parent exits only after A, B finish
`, { lang: 'text' }),
        warn('<strong>Preview in Java 25.</strong> <code>StructuredTaskScope</code> is a preview API (JEP 505, 5th preview) and the API has changed from earlier releases. It requires the <code>--enable-preview</code> flag and may change again in later releases. Use it for learning and experimentation; do not put it into libraries/products that need long-term stability.'),
        code(J`
javac --release 25 --enable-preview Demo.java
java --enable-preview Demo

# or run the source file directly
java --enable-preview --source 25 Demo.java
`, { lang: 'bash', title: 'Compiling and running preview features' }),

        h('4. Using StructuredTaskScope'),
        code(J`
record Page(User user, List<Order> orders) { }

Page loadPage(long id) throws InterruptedException {
    try (var scope = StructuredTaskScope.open()) {                  // default: all must succeed
        var user   = scope.fork(() -> userService.find(id));
        var orders = scope.fork(() -> orderService.findBy(id));

        scope.join();                                               // wait for both tasks; if one fails → cancel the other and throw
        return new Page(user.get(), orders.get());                  // get() after join
    }
}
`),
        p('The difference from <code>CompletableFuture</code>: you write <strong>sequential code that reads top to bottom</strong>, errors propagate in the right place, cancellation is automatic, and a <em>thread dump</em> shows the parent–child relationship. Child tasks run on virtual threads, so they are very cheap.'),
        p('The waiting strategy is chosen with a <code>Joiner</code>:'),
        table(['Joiner', 'Behavior'], [
          ['<code>awaitAllSuccessfulOrThrow()</code> (default)', 'Waits for all to succeed; if one fails → cancels the rest and throws the error'],
          ['<code>anySuccessfulResultOrThrow()</code>', 'Takes the first successful result and cancels the rest (suited to "call several mirrors, first to answer wins")'],
          ['<code>awaitAll()</code>', 'Waits for all, ignores errors; you inspect each subtask yourself'],
        ]),
        code(J`
// Call 3 replica servers, take the fastest result, wait at most 2 seconds
String fastest;
try (var scope = StructuredTaskScope.open(
        StructuredTaskScope.Joiner.<String>anySuccessfulResultOrThrow(),
        cfg -> cfg.withTimeout(Duration.ofSeconds(2)))) {

    for (String host : List.of("a.example", "b.example", "c.example")) {
        scope.fork(() -> fetchFrom(host));
    }
    fastest = scope.join();              // with this Joiner, join() returns the result
}
`),
        tip('Child tasks inherit the parent task\'s <code>ScopedValue</code>. That is why these two features were designed to be used together: pass context (user, trace id) down to every child task without parameters or <code>ThreadLocal</code>.'),

        h('5. Which tool to choose?'),
        table(['Need', 'Choice'], [
          ['A single independent "fire and forget" task', '<code>ExecutorService</code> / virtual thread'],
          ['Split work into child tasks and merge results, with proper cancellation/error handling', '<code>StructuredTaskScope</code> (preview), or <code>invokeAll/invokeAny</code> if you need stability'],
          ['A complex asynchronous pipeline with many dependent steps', '<code>CompletableFuture</code>'],
          ['Passing read-only context down the call stack', '<code>ScopedValue</code>'],
        ]),
      ],
      summary: [
        '<code>ScopedValue</code> (final in Java 25): immutable context whose lifetime is tied to a scope; a sensible replacement for ThreadLocal.',
        'Structured concurrency: child tasks do not outlive their parent; errors and cancellation propagate correctly.',
        '<code>StructuredTaskScope</code> is still a preview in Java 25: it needs <code>--enable-preview</code> and the API may change.',
      ],
      exercises: [
        { title: 'Context across layers', desc: 'Use <code>ScopedValue</code> to pass a <code>requestId</code> through 3 layers (controller → service → repository) and print logs with the requestId without passing parameters. Try handling two requests in parallel.', hint: 'Use <code>ScopedValue.where(REQUEST_ID, id).run(...)</code> at the place where the request is received.' },
        { title: 'Structured data aggregation', desc: 'Rewrite the "aggregate a page from 3 sources" exercise from lesson 18 using <code>StructuredTaskScope</code>. Make one source throw an error and observe the others being cancelled.', hint: 'Remember the <code>--enable-preview</code> flag; print <code>Thread.currentThread().isInterrupted()</code> inside a sleeping task to see the cancellation.' },
        { title: 'Mirror race', desc: 'Simulate 3 mirrors with random latency of 100–900 ms. Use <code>anySuccessfulResultOrThrow</code> to get the result from the fastest mirror and measure the total time.', hint: 'The expected result is close to the smallest latency, not the sum.' },
      ],
      quiz: [
        { q: 'What is the biggest difference between <code>ScopedValue</code> and <code>ThreadLocal</code>?', options: ['ScopedValue is faster in every case', 'ScopedValue is immutable and exists only within the scope of a call', 'ScopedValue can only be used with virtual threads', 'There is no difference'], answer: 1, explain: 'ScopedValue is bound on entering the scope and automatically removed on leaving it; it cannot be changed arbitrarily like ThreadLocal.' },
        { q: 'What is the core principle of structured concurrency?', options: ['All tasks must run in parallel', 'Child tasks must finish within the scope of the parent task', 'Exceptions must not be used', 'Only one thread may be used'], answer: 1, explain: 'Like a try block: when you leave the scope, every child task has either finished or been cancelled.' },
        { q: 'To use <code>StructuredTaskScope</code> in Java 25 you must?', options: ['Do nothing extra', 'Add <code>--enable-preview</code> when compiling and running', 'Install an extra Maven library', 'Use JDK 21'], answer: 1, explain: 'It is a preview API in Java 25; you must enable the preview flag and compile with <code>--release 25</code>.' },
      ],
    },

  });
})();

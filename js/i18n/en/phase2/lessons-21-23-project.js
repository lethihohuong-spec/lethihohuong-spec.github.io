(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 21 ───────────────────────── */
    21: {
      time: '100 min', level: 'Advanced',
      goals: [
        'Describe the JVM memory areas: stack, heap, metaspace, and the role of each',
        'Understand how GC works and choose a collector (G1, ZGC, Shenandoah) based on requirements',
        'Know the essential JVM flags and read GC logs',
        'Understand the Java Memory Model: happens-before, volatile, final',
        'Recognize and investigate memory leaks; know Java 25 compact object headers',
      ],
      blocks: [
        h('1. JVM memory areas'),
        code(J`
┌──────────────────────── JVM process ───────────────────────────┐
│  Heap (shared)                  Metaspace (native memory)       │
│  ├─ Young: Eden, Survivor       └─ Class and method metadata    │
│  └─ Old (Tenured)                                               │
│                                                                 │
│  Thread 1 stack  Thread 2 stack  …     Code cache (JIT)         │
│  └─ method frames  └─ method frames    Direct memory (NIO)      │
└─────────────────────────────────────────────────────────────────┘
`, { lang: 'text' }),
        table(['Area', 'What it holds', 'Typical error'], [
          ['<strong>Stack</strong> (one per thread)', 'A frame for each method call: local variables, references', '<code>StackOverflowError</code> (unbounded recursion)'],
          ['<strong>Heap</strong> (shared)', 'All objects and arrays; managed by GC', '<code>OutOfMemoryError: Java heap space</code>'],
          ['<strong>Metaspace</strong>', 'Loaded class information', '<code>OutOfMemoryError: Metaspace</code> (classloader leak)'],
          ['Direct memory', 'Off-heap buffers (NIO, Netty)', '<code>OutOfMemoryError: Direct buffer memory</code>'],
        ]),
        code(J`
void process() {
    int count = 5;                       // stack: primitive value
    String name = "An";                  // stack: reference; the "An" object lives on the heap
    var list = new ArrayList<String>();  // stack: reference; the ArrayList and its inner array are on the heap
}   // the frame is discarded; any object nobody references anymore becomes eligible for GC
`),

        h('2. Garbage Collection'),
        p('GC determines which objects are still "reachable" from the <em>GC roots</em> (stack variables, static variables, …); everything else is garbage and gets reclaimed. The key hypothesis: <strong>most objects die young</strong>, so the heap is split into a young region (collected often, cheap) and an old region (collected rarely).'),
        table(['Collector', 'Goal', 'Notes'], [
          ['<strong>G1</strong> (default)', 'Balance throughput and latency', 'Splits the heap into many regions and collects those with the most garbage first; a good choice for most applications'],
          ['<strong>ZGC</strong>', 'Very low latency (pauses under a few ms) even with heaps of hundreds of GB', 'Generational ZGC is the default mode of ZGC; suited to latency-sensitive services'],
          ['<strong>Shenandoah</strong>', 'Short pauses, independent of heap size', 'Generational mode became an official feature in Java 25'],
          ['<strong>Parallel</strong>', 'Maximum throughput', 'Batch jobs that can tolerate long pauses'],
          ['<strong>Serial</strong>', 'Simple, minimal resources', 'Very small machines, single-core containers'],
        ]),
        note('A "pause" (stop-the-world) is when all application threads must stop so GC can do its work. For an API that needs a low p99, this is an important metric to measure.'),

        h('3. Essential JVM flags'),
        code(J`
java -Xms512m -Xmx512m              # initial heap = max heap: avoids resizing, more predictable
     -XX:+UseZGC                    # choose the collector (default is G1)
     -XX:MaxRAMPercentage=75        # in a container: use at most 75% of the container's RAM
     -Xlog:gc*:file=gc.log          # write the GC log
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=./dumps   # automatically dump on out-of-memory
     -jar app.jar
`, { lang: 'bash', title: 'Example configuration' }),
        tip('In containers, use <code>-XX:MaxRAMPercentage</code> instead of a fixed <code>-Xmx</code> so the heap scales with the pod\'s RAM limit (lesson 67). Do not set it to 100%: the JVM also needs metaspace, stacks, and direct memory.'),
        p('Sample GC log (<code>-Xlog:gc</code>):'),
        code(J`
[2.113s][info][gc] GC(12) Pause Young (Normal) (G1 Evacuation Pause) 210M->68M(512M) 6.412ms
[8.940s][info][gc] GC(31) Pause Young (Concurrent Start) 380M->190M(512M) 11.8ms
`, { lang: 'text' }),
        p('How to read it: the GC type, the cause, <em>heap before → after (total)</em>, and the <em>pause time</em>. If the "after GC" figure keeps growing across collections, you have a leak.'),

        h('4. Compact object headers (Java 25)'),
        p('Every Java object carries a <em>header</em> with information for the JVM. On a 64-bit JVM it is usually 12–16 bytes. <code>JEP 519</code> (an official feature in Java 25) shrinks the header to <strong>8 bytes</strong>, so small objects (very common in real applications) take less memory, the heap is more compact, and there is less pressure on the GC and the CPU cache.'),
        code(J`
java -XX:+UseCompactObjectHeaders -jar app.jar
`, { lang: 'bash' }),
        note('In Java 25 this feature is <strong>off by default</strong>; you enable it with the flag above and then measure the real effect. The savings depend on your application\'s data (many small objects means bigger gains).'),

        h('5. Java Memory Model (JMM)'),
        p('The compiler, the JIT, and the CPU are allowed to reorder instructions and use caches to run faster. The JMM defines when a change made by one thread is <strong>visible</strong> to another, through the <strong>happens-before</strong> relation:'),
        table(['Happens-before relation', 'Meaning'], [
          ['Same thread', 'An earlier statement happens-before a later one (program order)'],
          ['<code>synchronized</code>', 'Unlocking a monitor happens-before every subsequent lock of the same monitor'],
          ['<code>volatile</code>', 'A volatile write happens-before every subsequent read of the same variable'],
          ['<code>Thread.start()</code> / <code>join()</code>', 'Everything before <code>start()</code> is seen by the new thread; everything the new thread did is seen after <code>join()</code>'],
          ['<code>final</code> fields', 'Once an object is fully constructed (the constructor finished), every thread sees the correct final values, even without synchronization'],
        ]),
        code(J`
class Config {                           // NOT safe to publish across threads
    private Map<String, String> map;
    void init() { map = new HashMap<>(Map.of("mode", "fast")); }   // another thread may see map == null
}

class SafeConfig {                       // SAFE: final + immutable
    private final Map<String, String> map = Map.of("mode", "fast");
}
`),
        tip('Rule of thumb: use immutable structures (records, <code>List.of</code>, <code>final</code> fields) and the classes in <code>java.util.concurrent</code>. Avoid reasoning on your own about instruction ordering when you are not using synchronization.'),

        h('6. Memory leaks in Java'),
        p('Java has GC but can still leak: objects that are "still referenced" even though you no longer use them. Four common causes:'),
        code(J`
// 1) A static collection that only grows and is never cleaned
static final Map<String, Session> CACHE = new HashMap<>();      // grows forever → needs a size limit / TTL

// 2) A listener that is registered but never unregistered
button.addListener(this::onClick);                               // keeps "this" alive forever

// 3) A ThreadLocal in a thread pool without remove()
static final ThreadLocal<BigObject> CTX = new ThreadLocal<>();    // long-lived threads → long-lived objects

// 4) Resources that are not closed (Connection, Stream) → always use try-with-resources
`),
        table(['Reference type', 'When it is collected', 'Used for'], [
          ['Strong (regular)', 'Never while still reachable', 'All ordinary variables'],
          ['<code>SoftReference</code>', 'When memory is about to run out', 'Memory-sensitive caches (rare; prefer Caffeine)'],
          ['<code>WeakReference</code>', 'At the next GC if there is no strong reference left', '<code>WeakHashMap</code>, attaching metadata without keeping the object alive'],
          ['<code>PhantomReference</code>', 'After the object has been collected', 'Cleaning up native resources (usually via <code>Cleaner</code>)'],
        ]),

        h('7. Quick diagnostic tools'),
        code(J`
jcmd                                  # list Java processes
jcmd <pid> GC.heap_info               # heap status
jcmd <pid> GC.class_histogram | head  # count objects per class (which class uses the most?)
jcmd <pid> GC.heap_dump heap.hprof    # dump the heap to open with Eclipse MAT / VisualVM
jcmd <pid> Thread.print               # thread dump (find deadlocks)
jstat -gcutil <pid> 1000              # GC statistics every second
`, { lang: 'bash' }),
        note('Phase 8 (lesson 63) goes deeper into JFR, heap dumps, and how to read the results. In this lesson, the goal is for you to know these tools exist and to be able to use the basic commands.'),
      ],
      summary: [
        'The stack holds frames/local variables; the heap holds objects; metaspace holds class metadata.',
        'G1 is the default; ZGC/Shenandoah when you need very low latency; Parallel for batch.',
        'Use <code>-Xlog:gc</code>, <code>jcmd</code>, <code>jstat</code> to observe; a heap that grows after every GC is a sign of a leak.',
        'JMM: share data safely through <code>volatile</code>, <code>synchronized</code>, <code>final</code>, and immutability.',
        'Java 25: compact object headers (<code>-XX:+UseCompactObjectHeaders</code>) reduce object size.',
      ],
      exercises: [
        { title: 'Read a GC log', desc: 'Write a program that continuously allocates many small objects in a loop. Run it with <code>-Xmx256m -Xlog:gc</code> and explain the log lines: GC type, heap before/after, and time.', hint: 'For example: create <code>new byte[1024]</code> millions of times without keeping them.' },
        { title: 'Create and find a memory leak', desc: 'Write a small application with a static <code>Map</code> that only grows. Run it with <code>-Xmx128m</code> until it hits OOM, use <code>jcmd GC.class_histogram</code> to find the class using the most memory, then fix it with a bounded cache (LRU from lesson 13).', hint: 'Enable <code>-XX:+HeapDumpOnOutOfMemoryError</code> to get a dump file for later analysis.' },
        { title: 'Compare collectors', desc: 'Run the same object-heavy program with G1, ZGC, and Parallel. Compare the total run time and the longest pause in the GC log.', hint: '<code>-XX:+UseG1GC</code>, <code>-XX:+UseZGC</code>, <code>-XX:+UseParallelGC</code>.' },
        { title: 'Measure compact object headers', desc: 'Create 5 million small objects (<code>record Point(int x, int y)</code>) in a <code>List</code>. Measure the heap memory used (<code>Runtime.totalMemory() - freeMemory()</code>) with and without <code>-XX:+UseCompactObjectHeaders</code>.', hint: 'Call <code>System.gc()</code> before measuring for more stable results (only in experiments).' },
      ],
      quiz: [
        { q: 'Where are objects allocated?', options: ['Stack', 'Heap', 'Metaspace', 'Code cache'], answer: 1, explain: 'Objects and arrays live on the heap; local variables (and references to objects) live on the stack.' },
        { q: 'What is a typical sign of a memory leak in a GC log?', options: ['Pause time is 0', 'Heap usage after each GC keeps growing', 'There are too many young GCs', 'There is a "Pause Young" line'], answer: 1, explain: 'If memory after GC does not drop back to a baseline but keeps rising, some objects are no longer used yet are still referenced.' },
        { q: 'Why is <code>volatile</code> not enough to make <code>counter++</code> safe?', options: ['volatile is slow', 'volatile guarantees visibility but does not make the read–add–write sequence atomic', 'volatile only works for objects', 'Because of declaration order'], answer: 1, explain: 'You need <code>AtomicInteger</code>, <code>synchronized</code>, or a Lock for compound operations.' },
        { q: 'Compact object headers in Java 25?', options: ['Enabled by default, cannot be turned off', 'An official feature, off by default, enabled with a flag', 'Windows only', 'Makes objects larger'], answer: 1, explain: 'The header shrinks to 8 bytes, making objects smaller; you must enable it with <code>-XX:+UseCompactObjectHeaders</code>.' },
      ],
    },

    /* ───────────────────────── LESSON 22 ───────────────────────── */
    22: {
      time: '100 min', level: 'Advanced',
      goals: [
        'Use the Reflection API to read class structure, invoke methods, and read/write fields',
        'Define your own annotations and read them at runtime',
        'Create dynamic proxies and understand how Spring AOP/@Transactional works',
        'Understand the class loading mechanism (classloaders, delegation, initialization)',
        'Recognize the risks of reflection and relate it to Spring',
      ],
      blocks: [
        h('1. What is reflection?'),
        p('Reflection lets a program <strong>inspect and manipulate itself at runtime</strong>: find out what fields/methods a class has, create objects by name, and call methods not known at compile time. It is the foundation of frameworks: Spring (DI), Jackson (JSON), Hibernate (ORM), JUnit.'),
        code(J`
Class<?> c = Class.forName("com.example.User");   // or User.class, or obj.getClass()

c.getSimpleName();                                // "User"
for (var f : c.getDeclaredFields()) System.out.println(f.getType().getSimpleName() + " " + f.getName());
for (var m : c.getDeclaredMethods()) System.out.println(m.getName());

Object user = c.getDeclaredConstructor(String.class).newInstance("An");
Method getName = c.getMethod("name");
Object result = getName.invoke(user);             // calls user.name()

Field secret = c.getDeclaredField("password");
secret.setAccessible(true);                       // bypass private (limited by modules, see below)
secret.set(user, "123456");
`),
        p('With a <code>record</code>, you can read its components:'),
        code(J`
record Point(int x, int y) { }

for (RecordComponent rc : Point.class.getRecordComponents()) {
    System.out.println(rc.getName() + " : " + rc.getType());
}
`, { out: 'x : int\ny : int' }),
        warn('Reflection is <strong>slower</strong> than a direct call, loses compile-time type checking (errors only show up at runtime), and breaks encapsulation. Since Java 17, the JDK\'s internal packages are strongly encapsulated: accessing them with <code>setAccessible</code> throws <code>InaccessibleObjectException</code> unless the module <code>opens</code> that package (or you use <code>--add-opens</code>).'),

        h('2. Annotations'),
        p('An annotation is metadata attached to a class, field, method, or parameter. An annotation by itself <strong>does nothing</strong>; some other piece of code (the compiler, a framework) reads it and acts.'),
        code(J`
@Retention(RetentionPolicy.RUNTIME)        // kept at runtime (by default it only exists in the class file)
@Target(ElementType.FIELD)                 // can only be placed on fields
public @interface NotBlank {
    String message() default "must not be blank";
}

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.FIELD)
public @interface Range {
    int min();
    int max();
}
`),
        p('Build a small validator, following the same idea as <code>jakarta.validation</code>, which you will use in Spring:'),
        code(J`
class SignUp {
    @NotBlank String username;
    @Range(min = 18, max = 120) int age;
    SignUp(String username, int age) { this.username = username; this.age = age; }
}

static List<String> validate(Object obj) throws IllegalAccessException {
    var errors = new ArrayList<String>();
    for (Field f : obj.getClass().getDeclaredFields()) {
        f.setAccessible(true);
        Object value = f.get(obj);

        NotBlank nb = f.getAnnotation(NotBlank.class);
        if (nb != null && (value == null || value.toString().isBlank())) {
            errors.add(f.getName() + " " + nb.message());
        }
        Range r = f.getAnnotation(Range.class);
        if (r != null && ((int) value < r.min() || (int) value > r.max())) {
            errors.add(f.getName() + " must be in [" + r.min() + ", " + r.max() + "]");
        }
    }
    return errors;
}

validate(new SignUp(" ", 10));   // [username must not be blank, age must be in [18, 120]]
`),
        table(['Meta-annotation', 'Meaning'], [
          ['<code>@Retention</code>', 'SOURCE (source code only), CLASS (in the .class file), RUNTIME (readable via reflection)'],
          ['<code>@Target</code>', 'Where it may be placed: TYPE, FIELD, METHOD, PARAMETER…'],
          ['<code>@Inherited</code>', 'Subclasses inherit the annotation from the superclass'],
          ['<code>@Repeatable</code>', 'Allows the same annotation to be applied multiple times'],
        ]),

        h('3. Dynamic proxy'),
        p('<code>java.lang.reflect.Proxy</code> creates, <strong>at runtime</strong>, an object that implements an interface where every method call goes through an <code>InvocationHandler</code>. This is how you add behavior (logging, timing, transactions, permission checks) without changing the original code.'),
        code(J`
interface OrderService {
    String place(String item);
}

class RealOrderService implements OrderService {
    public String place(String item) { return "placed " + item; }
}

@SuppressWarnings("unchecked")
static <T> T timed(T target, Class<T> iface) {
    return (T) Proxy.newProxyInstance(
        iface.getClassLoader(),
        new Class<?>[] { iface },
        (proxy, method, args) -> {
            long start = System.nanoTime();
            try {
                return method.invoke(target, args);                 // call the real object
            } finally {
                System.out.printf("%s took %d µs%n", method.getName(), (System.nanoTime() - start) / 1000);
            }
        });
}

OrderService svc = timed(new RealOrderService(), OrderService.class);
svc.place("laptop");           // prints the elapsed time, then returns "placed laptop"
`),
        note('This is exactly how Spring AOP works: <code>@Transactional</code>, <code>@Cacheable</code>, <code>@Async</code>… all work thanks to a proxy wrapped around your bean. For a class with no interface, Spring creates the proxy by generating a subclass (CGLIB/ByteBuddy).'),
        warn('<strong>Spring\'s self-invocation trap:</strong> when a method in a bean calls another method of the same bean (<code>this.other()</code>), the call does not go through the proxy, so <code>@Transactional</code>/<code>@Cacheable</code> on that other method <em>has no effect</em>. Lesson 41 returns to this.'),

        h('4. Class loading'),
        p('The JVM loads classes <strong>lazily</strong>, the first time they are needed. Each class goes through three main steps: <em>loading</em> (reading bytecode) → <em>linking</em> (verification, preparation, resolution) → <em>initialization</em> (running <code>static</code> blocks).'),
        code(J`
Bootstrap ClassLoader      (loads java.base: String, List, …)
        ▲
Platform ClassLoader       (platform modules such as java.sql)
        ▲
Application ClassLoader    (your classes on the classpath)
        ▲
Custom classloaders        (Tomcat webapp, plugins, Spring DevTools hot reload)
`, { lang: 'text' }),
        ul([
          '<strong>Parent-first delegation:</strong> a classloader asks its parent before loading a class itself. This is why you cannot "replace" <code>java.lang.String</code> with your own version.',
          'The same class name loaded by different classloaders gives <strong>two different classes</strong> (the source of strange <code>ClassCastException</code>s in applications with plugins).',
          'A <code>static { … }</code> block runs once, when the class is first initialized, in top-to-bottom order.',
        ]),
        code(J`
class Holder {
    static { System.out.println("Holder initialized"); }
    static final int CONSTANT = 42;          // compile-time constant: using it does NOT trigger initialization
    static int counter = 0;
}

int a = Holder.CONSTANT;     // prints nothing
int b = Holder.counter;      // prints "Holder initialized"
`),

        h('5. Connection to Spring'),
        table(['Spring feature', 'Built on'], [
          ['Component scan (<code>@Component</code>, <code>@Service</code>)', 'Scans the classpath, reads annotations at runtime'],
          ['Dependency Injection (<code>@Autowired</code>, constructor)', 'Reflection: finds the constructor/fields, creates beans, assigns dependencies'],
          ['<code>@Transactional</code>, <code>@Cacheable</code>, <code>@Async</code>', 'Dynamic proxy / subclass generation'],
          ['Jackson (JSON ⇄ object)', 'Reflection on fields/getters/record components (needs <code>opens</code> if you use modules)'],
          ['Hibernate/JPA', 'Reflection + proxies for lazy loading'],
        ]),
        tip('Reflection is awkward with <strong>GraalVM Native Image</strong> because the program is analyzed ahead of time (AOT). Spring has "AOT processing" to generate these hints in advance; you will see why in lesson 68.'),
      ],
      summary: [
        'Reflection: inspect and manipulate classes at runtime; powerful but slow and not type-safe.',
        'An annotation is just metadata: other code (a framework) must read and process it.',
        'Dynamic proxies underpin Spring AOP; remember the self-invocation trap.',
        'Classloaders load lazily, delegate to their parent, and run static initialization exactly once.',
      ],
      exercises: [
        { title: 'Mini validator', desc: 'Complete the validator: add <code>@Email</code> (contains <code>@</code>) and <code>@Size(min,max)</code> for String. Also support the fields of a <code>record</code> using <code>getRecordComponents()</code>.', hint: 'For a record, an annotation placed on a component can propagate to the field/accessor depending on <code>@Target</code>; try <code>@Target({FIELD, RECORD_COMPONENT})</code>.' },
        { title: 'Logging and retry proxy', desc: 'Write a <code>Proxy</code> that automatically logs the arguments/result of every method and retries up to 3 times if an <code>IllegalStateException</code> is thrown.', hint: 'An exception thrown by a method called through <code>invoke</code> is wrapped in <code>InvocationTargetException</code>; use <code>getCause()</code>.' },
        { title: '@Timed annotation', desc: 'Define <code>@Timed</code> (RUNTIME, METHOD). The proxy only measures the time of methods annotated with it.', hint: 'In the handler: <code>target.getClass().getMethod(method.getName(), method.getParameterTypes()).isAnnotationPresent(Timed.class)</code>.' },
        { title: 'Mini DI container', desc: 'Write a <code>Container</code> with <code>register(Class)</code> and <code>get(Class)</code>: create beans using the single constructor, recursively creating the constructor parameters. Detect circular dependencies.', hint: '<code>getDeclaredConstructors()[0]</code>, cache singletons in a <code>Map&lt;Class, Object&gt;</code>, and use an "in creation" set to detect cycles.' },
      ],
      quiz: [
        { q: 'Why does an annotation need <code>@Retention(RUNTIME)</code> to be read via reflection?', options: ['To run faster', 'By default, annotations are not retained at runtime', 'It is required for every annotation', 'To work with records'], answer: 1, explain: 'The default policy is CLASS: it is in the .class file but cannot be read at runtime. You need RUNTIME.' },
        { q: 'Why does <code>@Transactional</code> have no effect when calling <code>this.save()</code> within the same bean?', options: ['Spring has a bug', 'An internal call does not go through the proxy', 'The annotation only works on controllers', 'Because save is public'], answer: 1, explain: 'The proxy only intercepts calls from the outside. Calling <code>this.method()</code> bypasses the proxy, so the extra behavior does not run.' },
        { q: 'According to parent delegation, which statement is true?', options: ['You can replace <code>java.lang.String</code> with your own version', 'A classloader asks its parent before loading a class itself', 'Each class can only be loaded by the Application loader', 'The classpath is scanned at compile time'], answer: 1, explain: 'This ensures the JDK\'s core classes are always loaded by the Bootstrap loader and cannot be overridden.' },
      ],
    },

    /* ───────────────────────── LESSON 23 ───────────────────────── */
    23: {
      time: '120 min', level: 'Advanced',
      goals: [
        'Write clean code: naming, small functions, avoiding magic numbers, comments in the right places',
        'Recognize common code smells and how to refactor them',
        'Understand and apply the five SOLID principles with Java examples',
        'Use common design patterns (Strategy, Factory, Builder, Observer, Decorator, Template Method, Adapter) at the right time',
        'Design code that is easy to test and easy to change',
      ],
      blocks: [
        h('1. Clean code: pragmatic rules'),
        ul([
          '<strong>Names reveal intent.</strong> <code>int d;</code> is poor; <code>int daysSinceLastLogin;</code> is good. Methods are verbs, classes are nouns, booleans read like a question (<code>isExpired</code>).',
          '<strong>Small functions that do one thing.</strong> If you have to say "and" when describing a method, split it.',
          '<strong>Few parameters</strong> (≤ 3). More than that, group them into a <code>record</code>.',
          '<strong>Do not use boolean flags as parameters</strong> (nobody understands <code>render(true)</code>); split into two methods or use an enum.',
          '<strong>No magic numbers:</strong> give constants a name.',
          '<strong>Return early</strong> to avoid deeply nested <code>if</code>s.',
          '<strong>Comments explain <em>why</em></strong>, not <em>what</em>: the code already says that.',
          '<strong>Prefer immutability</strong> (records, <code>final</code>), avoid shared state.',
        ]),
        p('A refactoring example:'),
        code(J`
// Before
public double calc(Order o, boolean f) {
    double t = 0;
    for (Item i : o.items) {
        t += i.p * i.q;
    }
    if (f) {
        if (t > 1000000) {
            t = t * 0.9;
        }
    }
    return t;
}
`, { title: 'Hard to read' }),
        code(J`
// After
private static final double LOYALTY_DISCOUNT = 0.10;
private static final long   DISCOUNT_THRESHOLD = 1_000_000;

public double totalFor(Order order, Customer customer) {
    double subtotal = order.items().stream()
        .mapToDouble(item -> item.price() * item.quantity())
        .sum();

    if (!customer.isLoyal() || subtotal <= DISCOUNT_THRESHOLD) {
        return subtotal;
    }
    return subtotal * (1 - LOYALTY_DISCOUNT);
}
`, { title: 'Easy to read' }),

        h('2. Common code smells'),
        table(['Smell', 'Signs', 'How to handle it'], [
          ['Long method', 'Scrolls over several screens, many indentation levels', 'Split it (<em>extract method</em>), name the parts clearly'],
          ['God class', 'One class does everything, thousands of lines', 'Split by responsibility (SRP)'],
          ['Duplicated code', 'The same snippet copy-pasted in many places', 'Extract into a shared method/class'],
          ['Repeated if/switch chains on a "type"', 'The same switch appears in many places', 'Polymorphism, Strategy, sealed + switch'],
          ['Primitive obsession', 'Using <code>String</code>/<code>long</code> for emails, money, ids', 'Create dedicated types with <code>record</code> (<code>Email</code>, <code>Money</code>)'],
          ['Long parameter list', 'A method with 6+ parameters', 'Group into a record / Builder'],
          ['Feature envy', 'A method that mostly calls getters of another class', 'Move the method to the class that owns the data'],
        ]),

        h('3. SOLID'),
        h3('S — Single Responsibility: one reason to change'),
        code(J`
// Wrong: three responsibilities in one class
class OrderService {
    void place(Order o) { /* business logic */ saveToDb(o); sendEmail(o); }
    void saveToDb(Order o) { … }
    void sendEmail(Order o) { … }
}

// Right: one job per class, composed through the constructor
class OrderService {
    private final OrderRepository repo;
    private final Notifier notifier;
    OrderService(OrderRepository repo, Notifier notifier) { this.repo = repo; this.notifier = notifier; }
    void place(Order o) { repo.save(o); notifier.orderPlaced(o); }
}
`),
        h3('O — Open/Closed: open for extension, closed for modification'),
        code(J`
// Wrong: adding a discount type means editing this method
double discount(String type, double amount) {
    if (type.equals("VIP")) return amount * 0.8;
    if (type.equals("STAFF")) return amount * 0.7;
    return amount;
}

// Right: a new type = a new class/lambda, no change to existing code
interface DiscountPolicy { double apply(double amount); }

Map<String, DiscountPolicy> policies = Map.of(
    "VIP",   amount -> amount * 0.8,
    "STAFF", amount -> amount * 0.7);
`),
        h3('L — Liskov Substitution: subtypes can replace their base types'),
        p('A subclass must not break the contract of its superclass. The classic example: <code>Square extends Rectangle</code> is wrong because <code>setWidth</code> also changes the height, and code that uses <code>Rectangle</code> gets "surprised". If a subclass has to throw <code>UnsupportedOperationException</code> for a method of its parent, that inheritance design has a problem; use composition or smaller interfaces instead.'),
        h3('I — Interface Segregation: small, focused interfaces'),
        code(J`
// Wrong: forces a simple printer to implement fax and scan
interface Machine { void print(Doc d); void scan(Doc d); void fax(Doc d); }

// Right
interface Printer { void print(Doc d); }
interface Scanner { void scan(Doc d); }
class OfficeMachine implements Printer, Scanner { … }
class BasicPrinter implements Printer { … }
`),
        h3('D — Dependency Inversion: depend on abstractions'),
        code(J`
// Wrong: business logic is tightly coupled to a concrete implementation
class ReportService {
    private final MySqlReportRepository repo = new MySqlReportRepository();
}

// Right: depend on an interface, receive it through the constructor (dependency injection)
class ReportService {
    private final ReportRepository repo;
    ReportService(ReportRepository repo) { this.repo = repo; }
}
`),
        note('<strong>Spring is itself a Dependency Inversion/Injection engine.</strong> You declare interfaces and constructors; Spring picks the concrete implementation and injects it. It is easy to swap in a mock when testing.'),

        h('4. Commonly used design patterns'),
        h3('Strategy — swap the algorithm at runtime'),
        code(J`
interface ShippingPolicy { long fee(Order order); }

ShippingPolicy standard = o -> 30_000;
ShippingPolicy free     = o -> 0;
ShippingPolicy byWeight = o -> 10_000 + o.weightKg() * 5_000L;

long fee = (o.total() > 500_000 ? free : byWeight).fee(o);
`),
        h3('Factory / static factory — hide object creation'),
        code(J`
sealed interface Notifier permits EmailNotifier, SmsNotifier { }

static Notifier forChannel(String channel) {
    return switch (channel) {
        case "email" -> new EmailNotifier();
        case "sms"   -> new SmsNotifier();
        default -> throw new IllegalArgumentException("Unsupported channel: " + channel);
    };
}
`),
        h3('Decorator — add behavior by wrapping'),
        code(J`
interface ProductRepository { Optional<Product> findById(long id); }

class CachingProductRepository implements ProductRepository {
    private final ProductRepository delegate;
    private final Map<Long, Product> cache = new ConcurrentHashMap<>();

    CachingProductRepository(ProductRepository delegate) { this.delegate = delegate; }

    public Optional<Product> findById(long id) {
        var hit = cache.get(id);
        if (hit != null) return Optional.of(hit);
        var found = delegate.findById(id);
        found.ifPresent(p -> cache.put(id, p));
        return found;
    }
}

ProductRepository repo = new CachingProductRepository(new JdbcProductRepository());
`),
        h3('Observer — publish and listen to events'),
        code(J`
class EventBus {
    private final List<Consumer<OrderPlaced>> listeners = new CopyOnWriteArrayList<>();
    void subscribe(Consumer<OrderPlaced> l) { listeners.add(l); }
    void publish(OrderPlaced e) { listeners.forEach(l -> l.accept(e)); }
}
// Spring has this built in: ApplicationEventPublisher and @EventListener
`),
        table(['Pattern', 'When to use', 'Where you have met / will meet it'], [
          ['Strategy', 'Several ways to do the same job', '<code>Comparator</code>, Spring Security\'s <code>PasswordEncoder</code>'],
          ['Factory', 'Create objects based on a condition', '<code>List.of</code>, <code>Optional.of</code>, <code>BeanFactory</code>'],
          ['Builder', 'An object with many optional parameters', '<code>HttpRequest.newBuilder()</code>, <code>StringBuilder</code>'],
          ['Decorator', 'Add features without modifying the original class', '<code>BufferedReader</code>, caching/logging repositories'],
          ['Observer', 'One place changes, many places need to know', '<code>@EventListener</code>, Kafka consumer'],
          ['Template Method', 'A fixed algorithm skeleton with replaceable steps', '<code>JdbcTemplate</code>, <code>HttpServlet</code>'],
          ['Adapter', 'Connect two incompatible interfaces', 'Wrap a third-party library behind your own interface'],
          ['Proxy', 'Control access, add behavior', 'Spring AOP (lesson 22)'],
          ['Singleton', 'A single instance', 'Let Spring manage singleton beans; <strong>do not</strong> write your own static getInstance'],
        ]),
        warn('A pattern is a tool for solving a specific problem, not a goal. Do not stuff patterns into simple code. The <strong>YAGNI</strong> ("you aren\'t gonna need it") and <strong>KISS</strong> (keep it simple) rules always come first. Refactor toward a pattern when the pain is clear, for example when the same <code>if</code> condition is repeated in three places.'),

        h('5. Designing for testability'),
        ul([
          '<strong>Receive dependencies through the constructor</strong>, do not <code>new</code> them inside business logic.',
          '<strong>Time and randomness are dependencies:</strong> accept a <code>Clock</code> or <code>RandomGenerator</code> instead of calling <code>now()</code>/<code>Math.random()</code>.',
          '<strong>Prefer pure functions</strong> (same input, same output, no side effects): the easiest to test.',
          '<strong>Isolate I/O at the edges</strong>: business logic does not read files or the network directly.',
        ]),
        code(J`
class SubscriptionService {
    private final Clock clock;
    SubscriptionService(Clock clock) { this.clock = clock; }

    boolean isExpired(Subscription s) {
        return s.expiresAt().isBefore(Instant.now(clock));
    }
}

// The test does not depend on the real time
var fixed = Clock.fixed(Instant.parse("2026-12-04T00:00:00Z"), ZoneOffset.UTC);
var service = new SubscriptionService(fixed);
`),
      ],
      summary: [
        'Clear names, small functions, no magic numbers, return early, immutability.',
        'SOLID: SRP, OCP, LSP, ISP, DIP. Spring realizes DIP through dependency injection.',
        'Strategy, Factory, Builder, Decorator, Observer… use them only when the problem truly calls for it.',
        'Design for testing: inject dependencies (including <code>Clock</code>), pure functions, isolated I/O.',
      ],
      exercises: [
        { title: 'Refactor messy code', desc: 'Given an 80-line method <code>process(Order o)</code> that validates, calculates the price, saves to the DB, and sends an email. Split it into classes following SRP and pass the dependencies through the constructor.', hint: 'Start with Extract Method; then group related methods into classes (<code>PriceCalculator</code>, <code>OrderRepository</code>, <code>Notifier</code>).' },
        { title: 'Discount policies with Strategy', desc: 'Implement discount policies: percentage, fixed amount, buy 3 get 1 free, and a combination of several policies (pick the most favorable). Do not use <code>if</code> chains on the type.', hint: 'A <code>DiscountPolicy</code> interface; the combined policy is a class holding a <code>List&lt;DiscountPolicy&gt;</code> and using <code>stream().max(...)</code>.' },
        { title: 'Decorators for a repository', desc: 'For <code>UserRepository</code>, write two decorators: <code>LoggingUserRepository</code> (logs every call) and <code>CachingUserRepository</code>. Compose them in different orders and explain the difference.', hint: 'Logging outside the cache also logs cache hits; logging inside only logs the calls that actually reach the DB.' },
        { title: 'Catch an LSP violation', desc: 'Given <code>class ReadOnlyList extends ArrayList</code> that throws <code>UnsupportedOperationException</code> in <code>add</code>. Write client code that uses <code>List</code> and breaks, then propose a correct alternative design.', hint: 'Use <code>List.copyOf</code> / a separate read-only interface instead of inheritance.' },
      ],
      quiz: [
        { q: 'Which principle says "a class should have only one reason to change"?', options: ['Open/Closed', 'Single Responsibility', 'Liskov Substitution', 'Interface Segregation'], answer: 1, explain: 'SRP: separate different responsibilities (business logic, persistence, notifications) from each other.' },
        { q: 'Why is receiving a <code>Clock</code> through the constructor better than calling <code>Instant.now()</code> in a method?', options: ['Clock is faster', 'It can be replaced with a fixed clock in tests', 'Instant.now() is forbidden', 'To be able to use records'], answer: 1, explain: 'Time is a hidden dependency; injecting it makes tests repeatable and independent of the real time.' },
        { q: 'Which sign suggests using Strategy/polymorphism?', options: ['A method with exactly 3 lines', 'The same if/switch chain on a "type" is repeated in many places', 'There is a private field', 'Using a record'], answer: 1, explain: 'Every time you add a new type you must edit many places: a sign you should move the behavior into each type/policy.' },
        { q: 'What should you do about Singletons in a Spring application?', options: ['Write your own <code>static getInstance()</code>', 'Let Spring manage singleton beans and inject them', 'Use a static global variable', 'Do not use DI'], answer: 1, explain: 'Spring beans are singletons by default, managed by the container and easy to replace in tests.' },
      ],
    },

    /* ─────────────────────── PHASE 2 PROJECT ─────────────────────── */
    p2: {
      time: '8–12 hours', level: 'Capstone',
      project: true,
      goals: [
        'Apply multithreading, virtual threads, and CompletableFuture/structured concurrency to a real I/O problem',
        'Observe and measure performance: compare execution models, read GC logs',
        'Use annotations, dynamic proxies, and SOLID principles in a compact design',
      ],
      blocks: [
        h('1. The assignment'),
        p('Build a <strong>parallel Link Checker</strong>: read a list of URLs (from a file or by scanning an HTML page), check concurrently whether each link is alive, measure the response time, and produce a report. Then <strong>measure and compare</strong> the different execution approaches.'),
        h3('Suggested data model'),
        code(J`
sealed interface CheckResult permits Ok, Broken, Failed {
    String url();
}
record Ok(String url, int status, Duration took) implements CheckResult { }
record Broken(String url, int status, Duration took) implements CheckResult { }     // 4xx, 5xx
record Failed(String url, String reason) implements CheckResult { }                  // timeout, DNS, TLS…

interface LinkChecker {
    CheckResult check(String url);
}
`),
        h3('Making HTTP calls with the JDK HttpClient'),
        code(J`
HttpClient client = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(3))
    .followRedirects(HttpClient.Redirect.NORMAL)
    .build();

HttpRequest req = HttpRequest.newBuilder(URI.create(url))
    .method("HEAD", HttpRequest.BodyPublishers.noBody())       // only the status is needed, don't download the body
    .timeout(Duration.ofSeconds(5))
    .build();

HttpResponse<Void> res = client.send(req, HttpResponse.BodyHandlers.discarding());
int status = res.statusCode();
`),
        h3('Required features'),
        ol([
          'Read the URL list from a file (skip blank lines, remove duplicates, ignore lines starting with <code>#</code>).',
          'Check in parallel using <strong>three modes</strong>, selected by a command-line argument: <code>sequential</code>, <code>pool</code> (<code>newFixedThreadPool(N)</code>), and <code>virtual</code> (virtual threads).',
          'Cap concurrency at <code>--max-concurrent</code> (default 50) using a <code>Semaphore</code>, and limit to at most 3 simultaneous requests to the same host.',
          'Each link has a timeout; a network error must not crash the program but return <code>Failed</code>. Retry up to 2 times with increasing delays (backoff) for transient errors.',
          'Final report: the number of OK/broken/failed links, the 10 slowest links, median and p95 response times, grouped by host (stream + Collectors).',
          'Write the report to a Markdown file.',
        ]),
        h3('Advanced design and tooling'),
        ul([
          'Define your own <code>@Timed</code> annotation and a <strong>dynamic proxy</strong> wrapping <code>LinkChecker</code> to log the timing of each call without changing the checking code.',
          'Use a second decorator or proxy to <strong>cache results</strong> by URL within a single run.',
          'Use <code>ScopedValue</code> to pass a <code>runId</code> down to every task so logs share the same run id.',
          'Optional: write a version using <code>StructuredTaskScope</code> (remember <code>--enable-preview</code>).',
        ]),

        h('2. The measurement experiment (the most important part)'),
        p('Use 300–1000 URLs (you can set up a fake server with <code>python -m http.server</code> or a deliberately slow endpoint). Record a results table and write 5–10 lines of observations:'),
        table(['Mode', 'Total time', 'Max OS threads', 'Peak heap', 'Observations'], [
          ['sequential', '…', '…', '…', '…'],
          ['pool, N = 20', '…', '…', '…', '…'],
          ['pool, N = 200', '…', '…', '…', '…'],
          ['virtual', '…', '…', '…', '…'],
        ]),
        ul([
          'Run with <code>-Xlog:gc*</code> and <code>-Xmx256m</code>; check whether GC is very active.',
          'Use <code>jcmd &lt;pid&gt; Thread.print</code> to see the thread count; explain why virtual threads do not increase the number of OS threads.',
          'Try changing <code>--max-concurrent</code> from 10 up to 500: at what point does speed stop improving, and why (bandwidth, target server, per-host limit)?',
        ]),

        h('3. Suggested architecture'),
        code(J`
linkchecker/
└── src/main/java/com/example/linkchecker/
    ├── Main.java                    reads arguments, wires the components together
    ├── model/                       CheckResult (sealed) and the records
    ├── check/                       LinkChecker (interface), HttpLinkChecker
    ├── exec/                        Runner: Sequential, FixedPool, VirtualThreads (one shared interface)
    ├── support/                     TimedProxy, @Timed, CachingLinkChecker
    └── report/                      ReportService, MarkdownWriter
`, { lang: 'text' }),

        h('4. Implementation roadmap'),
        table(['Stage', 'What to do', 'Suggested time'], [
          ['1', 'Model + <code>HttpLinkChecker</code> checking one URL; run sequentially', '1.5 hours'],
          ['2', 'Three run modes through the <code>Runner</code> interface; Semaphore to limit concurrency', '2 hours'],
          ['3', 'Timeouts, retry, per-host limits; stream-based report', '2 hours'],
          ['4', '<code>@Timed</code> + proxy, caching decorator, ScopedValue', '2 hours'],
          ['5', 'Measurement experiment, write observations, README', '1–2 hours'],
        ]),

        h('5. Self-assessment criteria'),
        ul([
          'No race conditions: results do not change across 20 runs with the same data (including report order if you sort it).',
          'No thread leaks: the program exits cleanly; every executor is closed (try-with-resources).',
          'Every <code>InterruptedException</code> is handled properly.',
          'A real measurement table and observations backed by numbers, not just impressions.',
          'You can add a fourth run mode without modifying the code of the three existing ones (OCP).',
          'The code is testable without a real network thanks to the <code>LinkChecker</code> interface (write a fake one for tests).',
        ]),
        h3('Extensions'),
        ul([
          'A "crawl" mode: download an HTML page, extract the <code>href</code>s and check them, recursing to depth 2 (watch out for loops and hammering hosts).',
          'Also export JSON and HTML (text blocks).',
          'Use <code>Gatherers.mapConcurrent</code> to write a very short version.',
        ]),
      ],
      summary: [
        'This project ties together multithreading, I/O, measurement, and design: exactly what you will meet with Spring Boot in phases 7 and 8.',
        'Real measurements matter more than theory: record your results.',
        'When you finish, you are ready for phase 3 (foundation tools) and then phase 4 (Spring Boot).',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 12 ───────────────────────── */
    12: {
      time: '60 min', level: 'Intermediate',
      goals: [
        'Understand why generics exist and write generic classes/methods/interfaces',
        'Use bounded types (extends) to constrain types',
        'Apply wildcards following the PECS principle',
        'Know the limitations caused by type erasure',
      ],
      blocks: [
        h('1. Why generics?'),
        p('Before generics, collections held <code>Object</code> and you had to cast, which was error-prone at runtime. Generics move type checking to <strong>compile time</strong>.'),
        code(J`
List raw = new ArrayList();           // raw type: avoid
raw.add("abc");
raw.add(42);
String s = (String) raw.get(1);       // ClassCastException at runtime!

List<String> names = new ArrayList<>();
names.add("abc");
// names.add(42);                     // compile error: caught early
String first = names.get(0);          // no cast needed
`),

        h('2. Generic classes, records and interfaces'),
        code(J`
public class Box<T> {
    private T value;
    public Box(T value) { this.value = value; }
    public T get() { return value; }
    public void set(T value) { this.value = value; }
}

Box<String> b = new Box<>("hi");        // <> (diamond): let the compiler infer the type

public record Pair<A, B>(A first, B second) {
    public Pair<B, A> swap() { return new Pair<>(second, first); }
}

// A pattern you will meet in Spring Data
public interface Repository<T, ID> {
    Optional<T> findById(ID id);
    T save(T entity);
}
`),

        h('3. Generic methods and type bounds'),
        code(J`
public static <T extends Comparable<T>> T max(List<T> list) {
    T best = list.get(0);
    for (T t : list) {
        if (t.compareTo(best) > 0) best = t;
    }
    return best;
}

max(List.of(3, 9, 4));                  // 9
max(List.of("an", "binh", "chi"));      // "chi"
// max(List.of(new Object()))           // error: Object is not Comparable
`),

        h('4. Wildcards and the PECS principle'),
        p('<code>List&lt;Integer&gt;</code> is <strong>not</strong> a <code>List&lt;Number&gt;</code> (generics are invariant). To accept "a list of some subtype", use a wildcard.'),
        code(J`
// Producer Extends: only READ from the list
static double sum(List<? extends Number> nums) {
    double total = 0;
    for (Number n : nums) total += n.doubleValue();
    return total;
}
sum(List.of(1, 2, 3));           // List<Integer> is accepted
sum(List.of(1.5, 2.5));          // List<Double> works too

// Consumer Super: only WRITE to the list
static void fill(List<? super Integer> out) {
    for (int i = 0; i < 3; i++) out.add(i);
}
fill(new ArrayList<Number>());   // List<Number> can hold Integer
fill(new ArrayList<Object>());
`),
        table(['Wildcard', 'Read', 'Write', 'Use when'], [
          ['<code>? extends T</code>', 'Can read T', 'Almost nothing (except null)', 'Producer: data flows out of the structure'],
          ['<code>? super T</code>', 'Only as Object', 'Can add T', 'Consumer: data flows into the structure'],
          ['<code>?</code>', 'Only as Object', 'No', 'You do not care about the type'],
        ]),
        tip('Remember <strong>PECS</strong>: Producer Extends, Consumer Super. For example <code>Collections.copy(List&lt;? super T&gt; dest, List&lt;? extends T&gt; src)</code>.'),

        h('5. Type erasure — limitations to know'),
        p('Generic type information is erased after compilation, so at runtime <code>List&lt;String&gt;</code> and <code>List&lt;Integer&gt;</code> are both just <code>List</code>. Consequences:'),
        ul([
          'You cannot do <code>new T()</code> or <code>new T[10]</code>',
          'You cannot do <code>obj instanceof List&lt;String&gt;</code> (only <code>List&lt;?&gt;</code>)',
          'You cannot overload two methods that differ only in their generic parameter (<code>f(List&lt;String&gt;)</code> and <code>f(List&lt;Integer&gt;)</code>)',
          'Primitive types cannot be used as type arguments',
        ]),
      ],
      summary: [
        'Generics catch type errors at compile time and remove casting.',
        'Constrain with <code>&lt;T extends …&gt;</code>; use wildcards following PECS.',
        'Understand type erasure to avoid its restrictions when writing libraries.',
      ],
      exercises: [
        { title: 'Generic Stack', desc: 'Write <code>Stack&lt;T&gt;</code> with <code>push</code>, <code>pop</code>, <code>peek</code>, <code>isEmpty</code>, using an <code>ArrayList</code> internally; <code>pop</code> on an empty stack throws an appropriate exception.', hint: 'Use <code>ArrayList&lt;T&gt;</code> and operate on the end of the list.' },
        { title: 'Pair and utilities', desc: 'Extend <code>Pair&lt;A,B&gt;</code> with <code>swap</code>, <code>mapFirst</code>, <code>mapSecond</code> using <code>Function</code>.', hint: 'Signature: <code>&lt;C&gt; Pair&lt;C, B&gt; mapFirst(Function&lt;? super A, ? extends C&gt; f)</code>.' },
        { title: 'Cache&lt;K,V&gt;', desc: 'Write a simple cache with <code>get(K, Function&lt;K,V&gt; loader)</code>: if the value is absent, call the loader and store the result.', hint: '<code>Map.computeIfAbsent</code>.' },
      ],
      quiz: [
        { q: 'Does <code>List&lt;Number&gt; l = new ArrayList&lt;Integer&gt;();</code> compile?', options: ['Yes, because Integer is a subclass of Number', 'No, generics are invariant', 'Yes, with a warning', 'Only when using var'], answer: 1, explain: '<code>List&lt;Integer&gt;</code> is not a subtype of <code>List&lt;Number&gt;</code>. Use <code>List&lt;? extends Number&gt;</code> if you want flexibility.' },
        { q: 'Which wildcard should you use for a parameter that the method only READS Number elements from?', options: ['<code>List&lt;? super Number&gt;</code>', '<code>List&lt;? extends Number&gt;</code>', '<code>List&lt;Object&gt;</code>', '<code>List&lt;?&gt;</code> with casting'], answer: 1, explain: 'Producer Extends: when you take data out, use <code>? extends</code>.' },
        { q: 'Which of these can NOT be done because of type erasure?', options: ['<code>new ArrayList&lt;T&gt;()</code>', '<code>new T()</code>', '<code>List&lt;T&gt; x = List.of()</code>', 'Calling a generic method'], answer: 1, explain: 'At runtime T is no longer known, so you cannot create an object of T.' },
      ],
    },

    /* ───────────────────────── LESSON 13 ───────────────────────── */
    13: {
      time: '90 min', level: 'Intermediate',
      goals: [
        'Choose the right collection based on needs and complexity',
        'Use List, Set, Map, Deque, PriorityQueue fluently',
        'Create immutable collections; understand Java 21 SequencedCollection',
        'Sort with Comparator; understand the equals/hashCode contract with HashMap/HashSet',
      ],
      blocks: [
        h('1. The big picture'),
        code(J`
Iterable
└── Collection
    ├── List   (ordered, allows duplicates)   ArrayList, LinkedList
    ├── Set    (no duplicates)                HashSet, LinkedHashSet, TreeSet
    └── Queue / Deque (queues)                ArrayDeque, PriorityQueue

Map (not part of Collection): key → value pairs   HashMap, LinkedHashMap, TreeMap
`, { lang: 'text' }),
        table(['Structure', 'Order', 'Access / lookup', 'Add', 'Notes'], [
          ['<code>ArrayList</code>', 'Insertion', 'get O(1), contains O(n)', 'End: O(1) amortized', 'Default choice for List'],
          ['<code>LinkedList</code>', 'Insertion', 'O(n)', 'Head/tail O(1)', 'Rarely better than ArrayDeque/ArrayList'],
          ['<code>HashSet</code>', 'None', 'O(1)', 'O(1)', 'Needs correct equals/hashCode'],
          ['<code>LinkedHashSet</code>', 'Insertion', 'O(1)', 'O(1)', 'Keeps insertion order'],
          ['<code>TreeSet</code>', 'Sorted', 'O(log n)', 'O(log n)', 'Needs Comparable/Comparator'],
          ['<code>HashMap</code>', 'None', 'O(1)', 'O(1)', 'The most common Map'],
          ['<code>TreeMap</code>', 'By key', 'O(log n)', 'O(log n)', 'Iterates in key order'],
          ['<code>ArrayDeque</code>', 'Insertion', 'Head/tail O(1)', 'O(1)', 'Use as stack and queue'],
          ['<code>PriorityQueue</code>', 'By priority', 'peek O(1)', 'offer/poll O(log n)', 'Heap'],
        ]),

        h('2. List, Set'),
        code(J`
List<String> names = new ArrayList<>();
names.add("An");
names.add("Bình");
names.add(0, "Chi");                    // insert at the front
names.remove("An");                     // remove by value
names.get(0);                           // "Chi"
names.contains("Bình");                 // true
names.indexOf("Bình");                  // 1

Set<Integer> set = new HashSet<>(List.of(3, 1, 2, 3));   // {1, 2, 3}: duplicates removed
set.add(2);                             // false: already present

Set<String> sorted = new TreeSet<>(List.of("b", "a", "c"));   // [a, b, c]
`),

        h('3. Map'),
        code(J`
Map<String, Integer> freq = new HashMap<>();
for (String w : "a b a c b a".split(" ")) {
    freq.merge(w, 1, Integer::sum);            // concise frequency counting
}
// {a=3, b=2, c=1}  (HashMap order is not guaranteed)

freq.getOrDefault("z", 0);                     // 0
freq.putIfAbsent("d", 10);

// Grouping: key → list
Map<String, List<String>> byInitial = new TreeMap<>();
for (String n : List.of("An", "Anh", "Bình")) {
    byInitial.computeIfAbsent(n.substring(0, 1), k -> new ArrayList<>()).add(n);
}
// {A=[An, Anh], B=[Bình]}

for (Map.Entry<String, Integer> e : freq.entrySet()) {
    System.out.println(e.getKey() + " = " + e.getValue());
}
freq.forEach((k, v) -> System.out.println(k + " = " + v));
`),

        h('4. Immutable collections and SequencedCollection'),
        code(J`
List<Integer> l = List.of(1, 2, 3);                 // immutable, no nulls
Set<String> s = Set.of("a", "b");
Map<String, Integer> m = Map.of("one", 1, "two", 2);
Map<String, Integer> big = Map.ofEntries(Map.entry("x", 1), Map.entry("y", 2));
List<Integer> copy = List.copyOf(mutableList);      // immutable copy

// l.add(4);   → UnsupportedOperationException
`),
        warn('<code>Collections.unmodifiableList(x)</code> is only a "window" onto <code>x</code>: if <code>x</code> changes, the view changes too. <code>List.copyOf</code> is the truly immutable copy.'),
        p('Java 21 adds <strong>SequencedCollection</strong>: every ordered collection now has a uniform API for its first/last elements.'),
        code(J`
var list = new ArrayList<>(List.of(1, 2, 3));
list.getFirst();       // 1     (previously you had to write list.get(0))
list.getLast();        // 3     (previously list.get(list.size() - 1))
list.reversed();       // [3, 2, 1] — a reversed view
list.addFirst(0);      // [0, 1, 2, 3]
`),

        h('5. Safe iteration and modification'),
        code(J`
for (Integer n : list) {
    if (n % 2 == 0) list.remove(n);   // ConcurrentModificationException!
}

list.removeIf(n -> n % 2 == 0);        // the right way
list.replaceAll(n -> n * 10);
`),

        h('6. Sorting with Comparator'),
        code(J`
record Person(String lastName, String firstName, int age) { }

var people = new ArrayList<>(List.of(
    new Person("Nguyễn", "An", 30),
    new Person("Trần", "Bình", 25),
    new Person("Nguyễn", "Chi", 41)));

people.sort(Comparator.comparing(Person::lastName)
                      .thenComparing(Person::age, Comparator.reverseOrder()));
// Nguyễn Chi (41), Nguyễn An (30), Trần Bình (25)

people.sort(Comparator.comparingInt(Person::age));       // by age, ascending
`),

        h('7. Queues and stacks'),
        code(J`
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2);
stack.pop();                     // 2 (LIFO)

Queue<String> queue = new ArrayDeque<>();
queue.offer("a"); queue.offer("b");
queue.poll();                    // "a" (FIFO)

PriorityQueue<Integer> pq = new PriorityQueue<>(Comparator.reverseOrder());
pq.addAll(List.of(3, 9, 5));
pq.poll();                       // 9 (the largest element)
`),

        h('8. equals/hashCode with HashMap/HashSet'),
        p('<code>HashMap</code> uses <code>hashCode</code> to pick a "bucket", then uses <code>equals</code> to match. If you use your own class as a key without overriding them correctly, you will never find it again.'),
        code(J`
class BadKey {
    final int id;
    BadKey(int id) { this.id = id; }     // does NOT override equals/hashCode
}
var map = new HashMap<BadKey, String>();
map.put(new BadKey(1), "x");
map.get(new BadKey(1));                  // null — two different objects under the default equals

record GoodKey(int id) { }               // a record generates correct equals/hashCode
`),
        warn('Do not use <strong>mutable</strong> objects as keys or Set elements: if a field used in <code>hashCode</code> changes after insertion, the object gets "lost" inside the collection.'),
        tip('Quick picks: a list → <code>ArrayList</code>; remove duplicates → <code>HashSet</code> (keep order: <code>LinkedHashSet</code>); lookup by key → <code>HashMap</code>; sorted by key → <code>TreeMap</code>; stack/queue → <code>ArrayDeque</code>.'),
      ],
      summary: [
        'ArrayList, HashSet, HashMap, ArrayDeque are the first four worth memorizing.',
        '<code>List.of/Set.of/Map.of/copyOf</code> give immutable collections.',
        'Use <code>removeIf</code> to remove while iterating; <code>merge</code>, <code>computeIfAbsent</code> for Map.',
        'Map keys must be immutable with correct equals/hashCode (records fit well).',
      ],
      exercises: [
        { title: 'Top 5 common words', desc: 'Read a paragraph, count how many times each word appears (case-insensitive, ignoring punctuation) and print the 5 most frequent words.', hint: 'Use <code>merge</code> to count; sort <code>entrySet()</code> by value in descending order.' },
        { title: 'Deduplicate keeping order', desc: 'Given a list with duplicates, return a new list that keeps only the first occurrence of each element, in the original order.', hint: '<code>new ArrayList&lt;&gt;(new LinkedHashSet&lt;&gt;(list))</code>.' },
        { title: 'Balanced brackets check', desc: 'Check whether a string containing <code>()[]{}</code> is balanced, e.g. <code>"{[()]}"</code> is valid, <code>"([)]"</code> is not.', hint: 'Use a <code>Deque</code> as a stack: push on an opening bracket; on a closing bracket, pop and compare.' },
        { title: 'LRU Cache', desc: 'Implement a cache limited to N elements that evicts the least recently used element.', hint: 'Extend <code>LinkedHashMap</code> with <code>accessOrder = true</code> and override <code>removeEldestEntry</code>.' },
      ],
      quiz: [
        { q: 'What is the correct way to remove even numbers from a list while iterating?', options: ['Use for-each and <code>list.remove</code>', 'Use <code>list.removeIf(n -> n % 2 == 0)</code>', 'Call <code>list.clear()</code>', 'It cannot be done'], answer: 1, explain: 'Modifying a list inside a for-each causes <code>ConcurrentModificationException</code>. <code>removeIf</code> is safe.' },
        { q: 'Why can you not find an entry again when a plain class (without overriding equals/hashCode) is used as a HashMap key?', options: ['HashMap does not accept user-defined classes', 'The default equals/hashCode are based on identity, so two objects that are "equal" in data are still different', 'Because keys must be String', 'Because of a JVM bug'], answer: 1, explain: 'By default comparison is by reference. Override both or use a record.' },
        { q: 'What does <code>List.of(1,2,3).add(4)</code> do?', options: ['Adds successfully', 'Throws UnsupportedOperationException', 'Returns false', 'Compile error'], answer: 1, explain: '<code>List.of</code> returns an immutable list; every modifying operation throws <code>UnsupportedOperationException</code>.' },
        { q: 'Which structure is best for implementing a stack (LIFO)?', options: ['<code>ArrayDeque</code>', '<code>Vector</code>', '<code>TreeSet</code>', '<code>HashMap</code>'], answer: 0, explain: '<code>ArrayDeque</code> with push/pop is the recommended choice instead of the legacy <code>Stack</code> class.' },
      ],
    },

    /* ───────────────────────── LESSON 14 ───────────────────────── */
    14: {
      time: '75 min', level: 'Intermediate',
      goals: [
        'Write lambdas and assign them to functional interfaces',
        'Know the standard functional interfaces: Function, Predicate, Supplier, Consumer…',
        'Use the 4 forms of method reference',
        'Understand closures and the "effectively final" rule',
        'Recognize lambdas in Spring code',
      ],
      blocks: [
        h('1. Functional interfaces and lambdas'),
        p('A <strong>functional interface</strong> is an interface with exactly one abstract method. A <strong>lambda</strong> is a concise way to write an implementation of it.'),
        code(J`
// The old way: anonymous class
Comparator<String> byLength = new Comparator<>() {
    @Override
    public int compare(String a, String b) {
        return Integer.compare(a.length(), b.length());
    }
};

// Lambda
Comparator<String> byLength2 = (a, b) -> Integer.compare(a.length(), b.length());

// Method reference is even shorter
Comparator<String> byLength3 = Comparator.comparingInt(String::length);
`),
        table(['Interface', 'Method', 'Meaning'], [
          ['<code>Function&lt;T,R&gt;</code>', '<code>R apply(T)</code>', 'Transforms T → R'],
          ['<code>BiFunction&lt;T,U,R&gt;</code>', '<code>R apply(T, U)</code>', 'Two parameters'],
          ['<code>UnaryOperator&lt;T&gt;</code>', '<code>T apply(T)</code>', 'Function T → T'],
          ['<code>BinaryOperator&lt;T&gt;</code>', '<code>T apply(T, T)</code>', 'Combines two values of the same type'],
          ['<code>Predicate&lt;T&gt;</code>', '<code>boolean test(T)</code>', 'A condition'],
          ['<code>Supplier&lt;T&gt;</code>', '<code>T get()</code>', 'Supplies a value, takes nothing'],
          ['<code>Consumer&lt;T&gt;</code>', '<code>void accept(T)</code>', 'Consumes a value, returns nothing'],
          ['<code>Runnable</code> / <code>Callable&lt;V&gt;</code>', '<code>run()</code> / <code>V call()</code>', 'A task (multithreading)'],
        ]),
        code(J`
Function<String, Integer> len = s -> s.length();
Predicate<String> isEmpty = String::isEmpty;
Supplier<List<String>> factory = ArrayList::new;
Consumer<String> printer = System.out::println;
BiFunction<Integer, Integer, Integer> add = Integer::sum;

len.apply("java");                  // 4
isEmpty.negate().test("x");         // true
len.andThen(n -> n * 2).apply("ab");   // 4
Predicate<String> p = isEmpty.negate().and(s -> s.length() < 5);
`),

        h('2. The four forms of method reference'),
        table(['Form', 'Example', 'Equivalent lambda'], [
          ['Static method', '<code>Integer::parseInt</code>', '<code>s -> Integer.parseInt(s)</code>'],
          ['Instance of a specific object', '<code>System.out::println</code>', '<code>x -> System.out.println(x)</code>'],
          ['Instance of a type (first parameter is the receiver)', '<code>String::length</code>', '<code>s -> s.length()</code>'],
          ['Constructor', '<code>ArrayList::new</code>', '<code>() -> new ArrayList&lt;&gt;()</code>'],
        ]),

        h('3. Defining your own functional interface'),
        code(J`
@FunctionalInterface
public interface Validator<T> {
    boolean validate(T value);

    default Validator<T> and(Validator<T> other) {
        return v -> validate(v) && other.validate(v);
    }
}

Validator<String> notBlank = s -> !s.isBlank();
Validator<String> shortText = s -> s.length() <= 10;
Validator<String> ok = notBlank.and(shortText);
ok.validate("hello");        // true
`),

        h('4. Closures and effectively final'),
        p('A lambda can use local variables of the enclosing method, but those variables must be <strong>final or effectively final</strong> (never reassigned).'),
        code(J`
int base = 10;
Function<Integer, Integer> addBase = x -> x + base;   // OK: base never changes

// base++;      // if you add this line, the lambda above fails to compile

// Need to change state? Use AtomicInteger or collect the result via a stream
var counter = new java.util.concurrent.atomic.AtomicInteger();
list.forEach(x -> counter.incrementAndGet());
`),

        h('5. Lambdas instead of the Strategy pattern'),
        code(J`
Map<String, BinaryOperator<Integer>> ops = Map.of(
    "+", Integer::sum,
    "-", (a, b) -> a - b,
    "*", (a, b) -> a * b);

int result = ops.get("*").apply(6, 7);      // 42
`),
        note('You will see lambdas everywhere in Spring: <code>http.authorizeHttpRequests(auth -> auth.anyRequest().authenticated())</code>, <code>RowMapper</code>, <code>TransactionTemplate.execute(status -> …)</code>, and of course streams in the next lesson.'),
      ],
      summary: [
        'Lambda = a concise implementation of a functional interface.',
        'Knowing the 8 standard interfaces covers 95% of cases.',
        'Method references make code read like prose.',
        'Variables captured in a lambda must be effectively final.',
      ],
      exercises: [
        { title: 'Validation toolkit', desc: 'Using the <code>Validator</code> above, write validators for email and password (≥ 8 characters, contains a digit) and combine them with <code>and</code>/<code>or</code>/<code>negate</code>.', hint: 'Add default methods <code>or</code> and <code>negate</code> to the interface.' },
        { title: 'Memoize', desc: 'Write <code>static &lt;T,R&gt; Function&lt;T,R&gt; memoize(Function&lt;T,R&gt; f)</code> that returns a function caching its results. Try it with a slow Fibonacci function.', hint: 'Use <code>HashMap</code> and <code>computeIfAbsent</code> (beware of recursion with computeIfAbsent on the same map).' },
        { title: 'A small event bus', desc: 'Write an <code>EventBus</code> with <code>subscribe(String topic, Consumer&lt;String&gt; handler)</code> and <code>publish(topic, message)</code>.', hint: '<code>Map&lt;String, List&lt;Consumer&lt;String&gt;&gt;&gt;</code>.' },
      ],
      quiz: [
        { q: 'Which interface is NOT a functional interface?', options: ['<code>Runnable</code>', '<code>Comparator&lt;T&gt;</code>', '<code>List&lt;T&gt;</code>', '<code>Supplier&lt;T&gt;</code>'], answer: 2, explain: '<code>List</code> has many abstract methods, so it cannot be used with a lambda.' },
        { q: 'Which lambda is equivalent to <code>String::length</code>?', options: ['<code>() -> length()</code>', '<code>s -> s.length()</code>', '<code>s -> String.length(s, s)</code>', '<code>(a, b) -> a.length()</code>'], answer: 1, explain: 'The "instance method of a type" form: the first parameter is the receiver.' },
        { q: 'Why does this code fail? <code>int n = 0; list.forEach(x -> n++);</code>', options: ['forEach does not accept lambdas', 'The variable n is not effectively final', 'The type of x is missing', 'n must be static'], answer: 1, explain: 'A lambda can only capture variables that are never reassigned. Use <code>AtomicInteger</code> or a stream/reduction.' },
      ],
    },

    /* ───────────────────────── LESSON 15 ───────────────────────── */
    15: {
      time: '100 min', level: 'Intermediate',
      goals: [
        'Build a stream pipeline: source → intermediate operations → terminal operation',
        'Use Collectors to group, count, join strings, and convert to a Map',
        'Use Optional correctly and know its pitfalls',
        'Get familiar with Stream Gatherers (Java 24+): window, scan, fold, mapConcurrent',
      ],
      blocks: [
        h('1. Anatomy of a pipeline'),
        p('A stream does not store data: it describes a chain of processing steps. It has three parts: a <strong>source</strong> (<code>list.stream()</code>), <strong>intermediate operations</strong> (lazy: <code>filter</code>, <code>map</code>, <code>sorted</code>…), and a <strong>terminal operation</strong> (<code>toList</code>, <code>collect</code>, <code>count</code>… only this actually runs it).'),
        code(J`
record Product(String name, String category, double price, int stock) { }

List<Product> products = List.of(
    new Product("Laptop", "Electronics", 1500, 5),
    new Product("Mouse",  "Electronics", 20,   100),
    new Product("Desk",   "Furniture",   150,  10),
    new Product("Chair",  "Furniture",   90,   0));
`, { title: 'Sample data for the whole lesson' }),
        code(J`
// Names of in-stock products, sorted alphabetically
List<String> names = products.stream()
    .filter(p -> p.stock() > 0)
    .map(Product::name)
    .sorted()
    .toList();                                   // [Desk, Laptop, Mouse]

// Total stock value
double total = products.stream()
    .mapToDouble(p -> p.price() * p.stock())
    .sum();

// Most expensive product
Optional<Product> priciest = products.stream()
    .max(Comparator.comparingDouble(Product::price));

boolean anyOut = products.stream().anyMatch(p -> p.stock() == 0);   // true
`),
        table(['Intermediate', 'Terminal'], [
          ['<code>filter</code>, <code>map</code>, <code>flatMap</code>, <code>distinct</code>, <code>sorted</code>, <code>limit</code>, <code>skip</code>, <code>peek</code>, <code>takeWhile</code>', '<code>toList</code>, <code>collect</code>, <code>forEach</code>, <code>count</code>, <code>reduce</code>, <code>min/max</code>, <code>anyMatch/allMatch/noneMatch</code>, <code>findFirst</code>'],
        ]),

        h('2. Collectors'),
        code(J`
// Grouping
Map<String, List<Product>> byCategory = products.stream()
    .collect(Collectors.groupingBy(Product::category));

Map<String, Long> countByCategory = products.stream()
    .collect(Collectors.groupingBy(Product::category, Collectors.counting()));

Map<String, Double> avgPrice = products.stream()
    .collect(Collectors.groupingBy(Product::category, Collectors.averagingDouble(Product::price)));

// Split into two groups
Map<Boolean, List<Product>> inStock = products.stream()
    .collect(Collectors.partitioningBy(p -> p.stock() > 0));

// Joining strings
String joined = products.stream().map(Product::name)
    .collect(Collectors.joining(", ", "[", "]"));      // [Laptop, Mouse, Desk, Chair]

// Into a Map (keys must not repeat, otherwise an exception is thrown)
Map<String, Double> priceByName = products.stream()
    .collect(Collectors.toMap(Product::name, Product::price));
`),

        h('3. flatMap, reduce, numeric streams'),
        code(J`
List<List<Integer>> nested = List.of(List.of(1, 2), List.of(3), List.of(4, 5));
List<Integer> flat = nested.stream().flatMap(List::stream).toList();   // [1, 2, 3, 4, 5]

int sum = IntStream.rangeClosed(1, 100).sum();                          // 5050
int product = Stream.of(1, 2, 3, 4).reduce(1, (a, b) -> a * b);        // 24

IntSummaryStatistics stats = products.stream()
    .mapToInt(Product::stock).summaryStatistics();
stats.getMax(); stats.getAverage();
`),
        warn('Three notes: (1) a stream can only be used <strong>once</strong>; reusing it throws <code>IllegalStateException</code>. (2) Do not modify the data source or outside variables inside a pipeline (side effects). (3) Use <code>parallelStream()</code> only after measuring and with truly large data; by default, do not use it.'),

        h('4. Optional'),
        p('<code>Optional&lt;T&gt;</code> represents "there may be no value" for a method\'s <strong>return type</strong>.'),
        code(J`
Optional<String> opt = Optional.ofNullable(findName());

String n = opt.map(String::strip)
              .filter(s -> !s.isBlank())
              .orElse("Anonymous");

opt.ifPresentOrElse(
    name -> System.out.println("Hello " + name),
    () -> System.out.println("No name yet"));

User u = repo.findById(id).orElseThrow(() -> new UserNotFoundException(id));
`),
        warn('Do not use <code>Optional</code> as a field, a parameter, or a collection element. Do not call <code>get()</code> without checking. <code>orElse(x)</code> always evaluates <code>x</code>; if that is expensive or has side effects, use <code>orElseGet(() -> …)</code>.'),

        h('5. Stream Gatherers (Java 24+)'),
        p('The standard Stream lacks some intermediate operations such as sliding windows or running accumulation. A <code>Gatherer</code> (<code>JEP 485</code>, final in Java 24) lets you add custom intermediate operations, and the common ones ship in <code>Gatherers</code>:'),
        code(J`
import java.util.stream.Gatherers;

Stream.of(1, 2, 3, 4, 5).gather(Gatherers.windowFixed(2)).toList();
// [[1, 2], [3, 4], [5]]

Stream.of(1, 2, 3, 4, 5).gather(Gatherers.windowSliding(3)).toList();
// [[1, 2, 3], [2, 3, 4], [3, 4, 5]]      → moving average

Stream.of(1, 2, 3, 4).gather(Gatherers.scan(() -> 0, Integer::sum)).toList();
// [1, 3, 6, 10]                          → running total

Stream.of(1, 2, 3, 4).gather(Gatherers.fold(() -> 0, Integer::sum)).toList();
// [10]                                    → fold into a single element
`),
        note('<code>Gatherers.mapConcurrent(n, fn)</code> runs <code>fn</code> in parallel with at most n tasks using virtual threads (lesson 19), which is handy for calling many external APIs while preserving result order.'),
      ],
      summary: [
        'Pipeline: source → intermediate (lazy) → terminal (actually runs).',
        '<code>Collectors.groupingBy/partitioningBy/joining/toMap</code> solve most aggregation problems.',
        'Optional is only for return types; avoid a bare <code>get()</code>.',
        'Gatherers add windows, scan, fold, mapConcurrent.',
      ],
      exercises: [
        { title: 'Product report', desc: 'Given a list of <code>Product</code>: print the total stock value per category, the most expensive product in each category, and the list of out-of-stock products.', hint: '<code>groupingBy(category, summingDouble(...))</code> and <code>groupingBy(..., maxBy(...))</code>.' },
        { title: 'Top 3 words', desc: 'Use streams to count word frequencies in a text and get the 3 most common words.', hint: '<code>Arrays.stream(text.split("\\\\W+"))</code>, <code>groupingBy(w, counting())</code>, then <code>entrySet().stream().sorted(...)</code>.' },
        { title: 'Moving average', desc: 'Given 10 days of stock prices, compute a 3-day moving average with <code>Gatherers.windowSliding</code>.', hint: 'After gather, <code>map(w -> w.stream().mapToDouble(d -> d).average().orElse(0))</code>.' },
        { title: 'Flatten orders', desc: 'Given <code>Order(id, List&lt;Item&gt;)</code>, produce the list of all unique <code>Item</code>s sold and the total quantity per item name.', hint: '<code>flatMap(o -> o.items().stream())</code> then <code>groupingBy</code> + <code>summingInt</code>.' },
      ],
      quiz: [
        { q: 'When does a stream pipeline actually run?', options: ['When <code>filter</code> is called', 'When <code>map</code> is called', 'When a terminal operation such as <code>toList()</code> is called', 'As soon as the stream is created'], answer: 2, explain: 'Intermediate operations are lazy; only a terminal operation triggers processing.' },
        { q: 'What happens with <code>Collectors.toMap(Product::category, Product::name)</code> when two products share the same category?', options: ['Keeps the first product', 'Keeps the last product', 'Throws IllegalStateException because of the duplicate key', 'Merges into a list'], answer: 2, explain: 'You need to pass a merge function if keys may repeat, or use <code>groupingBy</code>.' },
        { q: 'Where is it most appropriate to use <code>Optional</code>?', options: ['As an entity field', 'As a method parameter', 'As the return type of a method that may have no result', 'As an element in a List'], answer: 2, explain: 'Optional is designed for return types, forcing the caller to handle the "no value" case.' },
        { q: 'What does <code>Stream.of(1,2,3,4,5).gather(Gatherers.windowFixed(2)).toList()</code> produce?', options: ['[[1, 2], [3, 4], [5]]', '[[1, 2], [2, 3], [3, 4], [4, 5]]', '[3, 7, 5]', '[1, 2, 3, 4, 5]'], answer: 0, explain: '<code>windowFixed</code> splits into non-overlapping windows, and the last window may be shorter. The sliding window is <code>windowSliding</code>.' },
      ],
    },

  });
})();

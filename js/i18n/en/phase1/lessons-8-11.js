(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 8 ───────────────────────── */
    8: {
      time: '75 min', level: 'Basic',
      goals: [
        'Apply encapsulation and design immutable classes',
        'Understand static and why static state is bug-prone',
        'Use final on variables, methods and classes',
        'Write enums with fields and methods; use EnumMap',
        'Tell the 4 kinds of nested class apart; write equals/hashCode/toString',
      ],
      blocks: [
        h('1. Encapsulation and immutability'),
        p('Encapsulation = hiding data inside and allowing changes only through controlled methods. The strongest form is making a class <strong>immutable</strong>: once an object is created it never changes, so it is safe to share between threads and easy to reason about.'),
        code(J`
public final class Order {
    private final String id;
    private final List<String> items;

    public Order(String id, List<String> items) {
        this.id = Objects.requireNonNull(id);
        this.items = List.copyOf(items);     // immutable copy: changing the original list from outside has no effect
    }

    public String id() { return id; }
    public List<String> items() { return items; }   // safe: List.copyOf returns an unmodifiable list
}
`),
        tip('Immutable class checklist: <code>final</code> class, every field <code>private final</code>, no setters, and copy mutable data (lists, arrays, Date) both when receiving it and when returning it.'),

        h('2. static'),
        code(J`
public class Counter {
    private static int total = 0;          // belongs to the class, shared by all objects
    private final int id;

    public Counter() { id = ++total; }

    public static int total() { return total; }   // call: Counter.total()
}

public class Tax {
    public static final double VAT = 0.1;         // constant: static final, UPPER_SNAKE_CASE
}
`),
        warn('Mutable <code>static</code> state is a "global variable in disguise": hard to test and not thread-safe. In Spring, replace it with a managed singleton bean that gets injected.'),

        h('3. final'),
        table(['Applies to', 'Meaning'], [
          ['Variable / field', 'Assigned exactly once. For objects, only the reference is fixed; the object\'s contents can still change.'],
          ['Method', 'Subclasses cannot override it.'],
          ['Class', 'Cannot be extended (for example <code>String</code>).'],
        ]),

        h('4. enum'),
        p('An enum is a fixed set of constants, but it is really a class: it can have fields, constructors and methods, and can implement interfaces.'),
        code(J`
public enum OrderStatus {
    PENDING("Pending"),
    PAID("Paid"),
    SHIPPED("Shipping"),
    DONE("Completed");

    private final String label;

    OrderStatus(String label) { this.label = label; }

    public String label() { return label; }

    public boolean canCancel() { return this == PENDING || this == PAID; }
}

OrderStatus s = OrderStatus.valueOf("PAID");     // from a string
for (OrderStatus x : OrderStatus.values()) {      // iterate over all
    System.out.println(x + " → " + x.label());
}
s.name();       // "PAID"
s.ordinal();    // 1

Map<OrderStatus, Integer> countByStatus = new EnumMap<>(OrderStatus.class);  // fast, keeps declaration order
`),
        warn('When persisting an enum to a database with JPA, use <code>@Enumerated(EnumType.STRING)</code>, not <code>ORDINAL</code>: inserting a constant in the middle would corrupt all existing data.'),
        p('Each constant can have its own body (different behavior):'),
        code(J`
public enum Op {
    ADD("+") { public int apply(int a, int b) { return a + b; } },
    MUL("*") { public int apply(int a, int b) { return a * b; } };

    private final String symbol;
    Op(String symbol) { this.symbol = symbol; }
    public String symbol() { return symbol; }
    public abstract int apply(int a, int b);
}
`),

        h('5. Nested classes'),
        table(['Kind', 'Declaration', 'Use when'], [
          ['static nested', '<code>static class Builder</code> inside another class', 'Tie logic to the outer class without needing an outer instance (for example a Builder)'],
          ['inner (non-static)', '<code>class Node</code> inside another class', 'You need direct access to the outer instance\'s fields'],
          ['local', 'Declared inside a method', 'Used within a very narrow scope'],
          ['anonymous', '<code>new Interface() { … }</code>', 'A quick one-off implementation (mostly replaced by lambdas now)'],
        ]),
        code(J`
public class Pizza {
    private final String size;
    private final List<String> toppings;

    private Pizza(Builder b) {
        this.size = b.size;
        this.toppings = List.copyOf(b.toppings);
    }

    public static Builder builder() { return new Builder(); }

    public static class Builder {
        private String size = "M";
        private final List<String> toppings = new ArrayList<>();

        public Builder size(String size) { this.size = size; return this; }
        public Builder topping(String t) { toppings.add(t); return this; }
        public Pizza build() { return new Pizza(this); }
    }
}

Pizza p = Pizza.builder().size("L").topping("cheese").topping("mushroom").build();
`, { title: 'Builder pattern' }),

        h('6. toString, equals, hashCode'),
        code(J`
public class Point {
    private final int x, y;
    public Point(int x, int y) { this.x = x; this.y = y; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Point p)) return false;   // pattern matching (lesson 10)
        return x == p.x && y == p.y;
    }

    @Override
    public int hashCode() { return Objects.hash(x, y); }

    @Override
    public String toString() { return "Point(" + x + ", " + y + ")"; }
}
`),
        note('Two objects that are <code>equals</code> <strong>must</strong> have the same <code>hashCode</code>. Breaking this rule makes <code>HashSet</code>/<code>HashMap</code> misbehave (lesson 13). By lesson 9, <code>record</code> generates all three of these methods for you.'),
      ],
      summary: [
        'Immutable class: <code>final</code> + <code>private final</code> fields + copying mutable data.',
        'Avoid mutable <code>static</code> state.',
        'An enum is a full class; persist it to the DB as STRING.',
        'Overriding <code>equals</code> and <code>hashCode</code> always go together.',
      ],
      exercises: [
        { title: 'Temperature enum', desc: 'Create an enum <code>TempUnit</code> (CELSIUS, FAHRENHEIT, KELVIN) with a method <code>convert(double value, TempUnit to)</code>.', hint: 'Convert to one base unit (Celsius), then from the base to the target. You can use <code>switch</code> on the enum.' },
        { title: 'Immutable book', desc: 'Write an immutable <code>Book</code> class (title, authors as <code>List&lt;String&gt;</code>, year). Prove that modifying the list you passed in after creation does not affect the Book.', hint: '<code>List.copyOf</code> in the constructor; test by modifying the original list.' },
        { title: 'Enum singleton', desc: 'Write a <code>Config</code> singleton as a single-element enum that stores and reads key-value pairs.', hint: '<code>enum Config { INSTANCE; private final Map&lt;String,String&gt; map = new HashMap&lt;&gt;(); … }</code>' },
      ],
      quiz: [
        { q: 'Why use <code>EnumType.STRING</code> instead of <code>ORDINAL</code> when persisting an enum to the DB?', options: ['STRING is faster', 'ORDINAL depends on declaration order; inserting a constant in the middle corrupts existing data', 'ORDINAL is not supported by JPA', 'There is no reason'], answer: 1, explain: 'ORDINAL stores the position 0,1,2…, so reordering or inserting constants makes existing data be misread.' },
        { q: 'Given <code>final List&lt;String&gt; l = new ArrayList&lt;&gt;();</code>, which statement is true?', options: ['You cannot add elements', 'You cannot assign <code>l</code> to another list, but you can still add elements', 'The list becomes immutable', 'Compile error'], answer: 1, explain: '<code>final</code> only fixes the reference; the object\'s contents can still change.' },
        { q: 'Which rule about equals and hashCode is correct?', options: ['Two equal objects may have different hashCodes', 'Two equal objects must have the same hashCode', 'Same hashCode guarantees equals', 'You do not need to override both'], answer: 1, explain: 'Two objects that are equal must share the same hashCode. The reverse is not required (hash collisions still happen).' },
      ],
    },

    /* ───────────────────────── LESSON 9 ───────────────────────── */
    9: {
      time: '75 min', level: 'Intermediate',
      goals: [
        'Use record to declare immutable data in a single line',
        'Write a compact constructor to validate and normalize data',
        'Use sealed interfaces/classes to restrict subclasses',
        'Model data with algebraic data types (record + sealed) and use them with exhaustive switch',
        'Know when to use records in Spring',
      ],
      blocks: [
        h('1. Record'),
        p('A <code>record</code> is a class dedicated to holding data. You declare the components in the header, and the compiler generates: <code>private final</code> fields, the canonical constructor, accessors, <code>equals</code>, <code>hashCode</code> and <code>toString</code>.'),
        code(J`
public record Point(int x, int y) { }

var p = new Point(3, 4);
p.x();                          // the accessor is x(), not getX()
p.equals(new Point(3, 4));      // true
System.out.println(p);          // Point[x=3, y=4]
`),
        h('2. Compact constructor — validation and normalization'),
        code(J`
public record Email(String value) {
    public Email {                                   // no parameter list
        Objects.requireNonNull(value, "email must not be null");
        value = value.strip().toLowerCase();         // normalize before assigning to the field
        if (!value.contains("@")) {
            throw new IllegalArgumentException("Invalid email: " + value);
        }
    }
}

new Email("  An@Example.COM ");     // value = "an@example.com"
`),
        p('A record can still have methods, static factories, and implement interfaces:'),
        code(J`
public record Money(long amount, String currency) implements Comparable<Money> {

    public static Money vnd(long amount) { return new Money(amount, "VND"); }

    public Money plus(Money other) {
        if (!currency.equals(other.currency)) throw new IllegalArgumentException("Different currencies");
        return new Money(amount + other.amount, currency);
    }

    @Override
    public int compareTo(Money o) { return Long.compare(amount, o.amount); }
}
`),
        warn('Record limitations: it cannot extend another class (but it can implement interfaces), and you cannot add instance fields beyond the components. A record is only <em>shallowly</em> immutable: if a component is a <code>List</code>, that list can still be modified, so use <code>List.copyOf</code> in the compact constructor.'),
        tip('In Spring: records are a great fit for <strong>DTOs</strong> for requests/responses, for <code>@ConfigurationProperties</code>, and for projections. Do not use them as a JPA <code>@Entity</code>, because entities need a no-arg constructor and may be mutable.'),

        h('3. Sealed — restricting subclasses'),
        p('<code>sealed</code> lets you declare exactly who may implement/extend. Each subclass must be <code>final</code>, <code>sealed</code> or <code>non-sealed</code>.'),
        code(J`
public sealed interface Shape permits Circle, Rectangle, Triangle { }

public record Circle(double radius) implements Shape { }
public record Rectangle(double width, double height) implements Shape { }
public record Triangle(double base, double height) implements Shape { }
// a record is implicitly final, so it satisfies the requirement
`),
        p('The strength: the compiler knows every subtype, so a <code>switch</code> needs no <code>default</code> and reports an error if you add a new type but forget to handle it:'),
        code(J`
double area = switch (shape) {
    case Circle c    -> Math.PI * c.radius() * c.radius();
    case Rectangle r -> r.width() * r.height();
    case Triangle t  -> 0.5 * t.base() * t.height();
};  // no default needed; add Square to permits without updating this → compile error
`),

        h('4. Algebraic data types: Result'),
        p('Combining record and sealed lets you express "either A or B" very concisely. For example, the outcome of an operation can be success or failure, instead of throwing an exception:'),
        code(J`
public sealed interface Result<T> {
    record Ok<T>(T value) implements Result<T> { }
    record Err<T>(String message) implements Result<T> { }
}

static Result<Integer> parse(String s) {
    try {
        return new Result.Ok<>(Integer.parseInt(s));
    } catch (NumberFormatException e) {
        return new Result.Err<>("Not a number: " + s);
    }
}

String msg = switch (parse("42")) {
    case Result.Ok<Integer> ok   -> "Value = " + ok.value();
    case Result.Err<Integer> err -> "Error: " + err.message();
};
`),
      ],
      summary: [
        'Record = immutable data, with equals/hashCode/toString built in.',
        'Compact constructor for validation/normalization.',
        'Sealed + record + switch = a safe and exhaustive data model.',
        'Use records for DTOs, not for JPA entities.',
      ],
      exercises: [
        { title: 'Money record', desc: 'Complete <code>Money</code>: forbid negative amounts, add <code>plus</code>, <code>minus</code>, <code>times(int)</code>, and <code>format()</code> using <code>%,d VND</code>.', hint: 'Validate in the compact constructor; make <code>minus</code> throw an exception rather than return a negative value.' },
        { title: 'Sealed PaymentMethod', desc: 'Declare <code>sealed interface PaymentMethod</code> with <code>Card(String number)</code>, <code>Wallet(String provider)</code>, <code>Cash()</code>. Write <code>fee(PaymentMethod, long amount)</code> as a switch expression: card 2%, wallet 1%, cash 0.', hint: 'Do not write <code>default</code>; try adding a new type to see the compile error.' },
        { title: 'A practical Result', desc: 'Add the methods <code>map</code> and <code>getOrElse</code> to <code>Result&lt;T&gt;</code>; use it to read a config value from a "key=value" string.', hint: 'Put the methods in the interface as <code>default</code> and use <code>switch (this)</code>.' },
      ],
      quiz: [
        { q: 'How do you call the accessor of <code>record Point(int x, int y)</code>?', options: ['<code>p.getX()</code>', '<code>p.x()</code>', '<code>p.x</code> from outside', '<code>p.get("x")</code>'], answer: 1, explain: 'A record generates accessors named after the components: <code>x()</code>.' },
        { q: 'Which statement about records is NOT true?', options: ['It can implement interfaces', 'It can extend another class', 'It has equals/hashCode built in', 'Its fields are final'], answer: 1, explain: 'A record implicitly extends <code>java.lang.Record</code>, so it cannot extend another class.' },
        { q: 'What is the biggest benefit of a sealed interface combined with switch?', options: ['It runs faster', 'The compiler can verify the switch covers every subtype', 'You do not need to write records', 'It allows inheriting multiple classes'], answer: 1, explain: 'Because the set of subtypes is known in advance, the switch needs no default and fails to compile if a branch is missing.' },
      ],
    },

    /* ───────────────────────── LESSON 10 ───────────────────────── */
    10: {
      time: '75 min', level: 'Intermediate',
      goals: [
        'Use instanceof patterns to remove manual casts',
        'Write switch with type patterns, guards (when) and case null',
        'Deconstruct records with record patterns, including nested ones',
        'Use the unnamed variable _ for values you do not need',
      ],
      blocks: [
        h('1. instanceof pattern'),
        code(J`
// Old way
if (obj instanceof String) {
    String s = (String) obj;
    System.out.println(s.length());
}

// New way: check and declare the variable in one step
if (obj instanceof String s && s.length() > 3) {
    System.out.println(s.toUpperCase());
}

// The variable's scope follows control flow
if (!(obj instanceof Integer n)) {
    return;
}
System.out.println(n + 1);       // n is usable here
`),

        h('2. switch with patterns'),
        code(J`
static String describe(Object o) {
    return switch (o) {
        case null                 -> "null";
        case Integer i when i > 100 -> "big number " + i;      // guard with when
        case Integer i            -> "number " + i;
        case String s             -> "string of length " + s.length();
        case int[] arr            -> "int array with " + arr.length + " elements";
        default                   -> "other: " + o;
    };
}
`),
        warn('<strong>The order of cases matters.</strong> A specific branch must come before a general one. If <code>case Integer i</code> comes before <code>case Integer i when i &gt; 100</code>, the latter never runs and the compiler reports a "dominated" error.'),
        note('A regular <code>switch</code> throws <code>NullPointerException</code> for a null value; add <code>case null</code> to handle it explicitly.'),

        h('3. Record patterns — deconstructing objects'),
        p('Very powerful when combined with sealed types. For example, an expression evaluator:'),
        code(J`
sealed interface Expr permits Num, Add, Mul, Neg { }
record Num(int value) implements Expr { }
record Add(Expr left, Expr right) implements Expr { }
record Mul(Expr left, Expr right) implements Expr { }
record Neg(Expr inner) implements Expr { }

static int eval(Expr e) {
    return switch (e) {
        case Num(int v)            -> v;
        case Add(Expr l, Expr r)   -> eval(l) + eval(r);
        case Mul(Expr l, Expr r)   -> eval(l) * eval(r);
        case Neg(Expr inner)       -> -eval(inner);
    };
}

// 2 + 3 * 4
eval(new Add(new Num(2), new Mul(new Num(3), new Num(4))));   // 14
`, { out: '14' }),
        p('Patterns can be <strong>nested</strong>, letting you "see through" the structure:'),
        code(J`
static Expr simplify(Expr e) {
    return switch (e) {
        case Mul(Num(int a), Num(int b)) -> new Num(a * b);     // 3 * 4 → 12
        case Add(Num(int a), Num(int b)) -> new Num(a + b);
        case Mul(Num(var n), var other) when n == 1 -> other;   // 1 * x → x
        default -> e;
    };
}
`),

        h('4. The unnamed variable _'),
        p('When you must declare a variable but do not use it, use <code>_</code>. The compiler understands the intent and the code is shorter.'),
        code(J`
if (e instanceof Add(Expr l, _)) {       // only the left side matters
    System.out.println("left side: " + l);
}

try {
    Integer.parseInt(text);
} catch (NumberFormatException _) {      // the exception variable is unused
    System.out.println("not a number");
}

int count = 0;
for (var _ : list) count++;              // just counting
`),
        note('Pattern matching for primitive types (<code>case int i</code> on an <code>Object</code> holding a primitive value) is still a <em>preview</em> feature in Java 25 and not for production use.'),
      ],
      summary: [
        '<code>instanceof T t</code> replaces "check then cast".',
        'Pattern switch: type patterns, <code>when</code> guards, <code>case null</code>; watch the order.',
        'Record patterns deconstruct and nest; combined with sealed they give short and safe code.',
        '<code>_</code> for unused variables.',
      ],
      exercises: [
        { title: 'Expression calculator + pretty printer', desc: 'Add <code>Sub</code> and <code>Div</code> to <code>Expr</code>; also write <code>String show(Expr)</code> that prints the expression with parentheses, for example <code>(2 + (3 * 4))</code>. Handle division by 0.', hint: 'Add them to <code>permits</code> and watch the compile errors in the old switches: that is the power of sealed.' },
        { title: 'Shipping fee', desc: 'Given <code>sealed interface Parcel</code> with <code>Letter(int grams)</code>, <code>Box(int w, int h, int d, int kg)</code>, <code>Pallet(int kg)</code>, compute the fee with a switch using <code>when</code> for weight tiers.', hint: 'Use several <code>case Box(var w, var h, var d, var kg) when kg &gt; 20 -&gt; …</code> branches.' },
        { title: 'JSON-style value tree', desc: 'Model <code>JsonValue</code> (sealed): <code>JNull</code>, <code>JBool</code>, <code>JNum</code>, <code>JStr</code>, <code>JArray(List)</code>, <code>JObject(Map)</code>. Write a recursive <code>toJson</code> function.', hint: 'Use <code>Collectors.joining</code> for arrays and objects; remember to escape double quotes in strings.' },
      ],
      quiz: [
        { q: 'Why does the following code fail to compile? <code>case Integer i -> …; case Integer i when i &gt; 100 -> …;</code>', options: ['when cannot be used', 'The later branch is "dominated" by the earlier one', 'A default is missing', 'Integer cannot be used with patterns'], answer: 1, explain: 'Every Integer already matches the first branch, so the guarded branch can never be reached; the compiler rejects it.' },
        { q: 'In <code>if (!(obj instanceof Integer n)) return; System.out.println(n);</code>, can the variable <code>n</code> be used on the println line?', options: ['No, its scope is only inside the if', 'Yes, because by then obj is definitely an Integer', 'Only if you add an else', 'Syntax error'], answer: 1, explain: 'A pattern variable\'s scope follows control flow: if it is not an Integer we have already returned, so <code>n</code> is definitely assigned afterwards.' },
        { q: 'What does <code>_</code> mean in <code>catch (Exception _)</code>?', options: ['Catch every error and ignore its content', 'Declare a variable but do not use it', 'A valid variable name like any other', 'Marks it private'], answer: 1, explain: '<code>_</code> is an unnamed variable: you cannot read its value, and it expresses the intent "not needed".' },
      ],
    },

    /* ───────────────────────── LESSON 11 ───────────────────────── */
    11: {
      time: '75 min', level: 'Intermediate',
      goals: [
        'Tell checked and unchecked exceptions and errors apart',
        'Use try/catch/finally, multi-catch and throw correctly',
        'Write custom exceptions that preserve the cause',
        'Manage resources safely with try-with-resources',
        'Learn the error-handling rules you will use in Spring (@ControllerAdvice, rollback)',
      ],
      blocks: [
        h('1. The hierarchy'),
        code(J`
Throwable
├── Error                      (OutOfMemoryError, StackOverflowError: should not be caught)
└── Exception
    ├── IOException, SQLException, …       ← CHECKED: must try/catch or declare throws
    └── RuntimeException                   ← UNCHECKED
        ├── IllegalArgumentException
        ├── IllegalStateException
        ├── NullPointerException
        └── IndexOutOfBoundsException, ArithmeticException, …
`, { lang: 'text' }),
        table(['Kind', 'Meaning', 'Examples'], [
          ['Checked', 'Foreseeable errors from the outside environment; the compiler forces you to handle them', 'File not found, network down'],
          ['Unchecked', 'Programming errors or contract violations; catching is not required', 'Bad argument, null, index out of range'],
          ['Error', 'Serious JVM failures', 'Out of memory'],
        ]),

        h('2. try / catch / finally'),
        code(J`
try {
    int n = Integer.parseInt(input);
    System.out.println(100 / n);
} catch (NumberFormatException e) {
    System.out.println("Not a number: " + input);
} catch (ArithmeticException | NullPointerException e) {     // multi-catch
    System.out.println("Calculation error: " + e.getMessage());
} finally {
    System.out.println("Always runs (cleanup)");
}
`),
        warn('Order of <code>catch</code> blocks: a subclass must come before its superclass, otherwise it is a compile error. The <code>finally</code> block always runs, even with a <code>return</code> or an exception; never <code>return</code> inside <code>finally</code>.'),

        h('3. Custom exceptions'),
        code(J`
public class InsufficientFundsException extends RuntimeException {
    private final long shortfall;

    public InsufficientFundsException(long shortfall) {
        super("Short by " + shortfall + " VND");
        this.shortfall = shortfall;
    }

    public long shortfall() { return shortfall; }
}

public void withdraw(long amount) {
    if (amount > balance) throw new InsufficientFundsException(amount - balance);
    balance -= amount;
}
`),
        p('When wrapping an exception, <strong>always pass the cause</strong> so the original stack trace is not lost:'),
        code(J`
try {
    repo.save(user);
} catch (SQLException e) {
    throw new UserSaveException("Could not save user " + user.id(), e);   // e is the cause
}
`),

        h('4. try-with-resources'),
        p('Resources (files, connections, streams) must be closed. Any <code>AutoCloseable</code> placed in the <code>try ( … )</code> parentheses is closed automatically in reverse order, even when an error occurs.'),
        code(J`
try (var in = Files.newBufferedReader(Path.of("data.txt"))) {
    String line;
    while ((line = in.readLine()) != null) {
        System.out.println(line);
    }
} catch (IOException e) {
    throw new UncheckedIOException("Could not read data.txt", e);
}
`),
        code(J`
class Timer implements AutoCloseable {
    private final long start = System.nanoTime();
    private final String label;
    Timer(String label) { this.label = label; }

    @Override
    public void close() {
        System.out.printf("%s took %d ms%n", label, (System.nanoTime() - start) / 1_000_000);
    }
}

try (var t = new Timer("processing")) {
    heavyWork();
}   // close() is called automatically
`, { title: 'Writing your own resource' }),

        h('5. Best practices'),
        table(['Do', 'Do not'], [
          ['Throw a specific exception with a clear message', '<code>throw new Exception("error")</code>'],
          ['Keep the cause when wrapping errors', 'Catch and rethrow a new exception, losing the cause'],
          ['Validate arguments early: <code>Objects.requireNonNull</code>, <code>IllegalArgumentException</code>', '<code>catch (Exception e) {}</code> swallowing errors'],
          ['Catch only when you can handle it; let errors bubble up', 'Use exceptions for ordinary control flow'],
          ['Log once, at the place that finally handles it', 'Log and rethrow at every layer'],
        ]),
        note('Spring connection: at the web layer, you let exceptions bubble up and handle them centrally with <code>@ControllerAdvice</code> returning <code>ProblemDetail</code> (lesson 34). Note: by default <code>@Transactional</code> only <strong>rolls back</strong> for unchecked exceptions and <code>Error</code>; checked exceptions still commit by default (lesson 41).'),
      ],
      summary: [
        'Checked: must be handled; Unchecked: programming/contract errors.',
        'Use try-with-resources instead of <code>finally { close(); }</code>.',
        'Keep the cause, do not swallow errors, catch specific errors.',
      ],
      exercises: [
        { title: 'Safe number parsing', desc: 'Write <code>Optional&lt;Integer&gt; tryParse(String)</code> and <code>int parseOrThrow(String)</code> that throws a custom <code>InvalidNumberException</code> with a cause.', hint: 'Catch <code>NumberFormatException</code> and pass it as the cause.' },
        { title: 'Withdraw money', desc: 'Complete <code>BankAccount.withdraw</code> with <code>InsufficientFundsException</code>. Write a program that tries several withdrawals, catches the error and prints the missing amount.', hint: 'The exception carries a <code>shortfall</code> field.' },
        { title: 'Count lines in a file', desc: 'Read a text file and count the blank lines and the lines with text. Handle the missing-file case with a friendly message.', hint: 'try-with-resources with <code>Files.newBufferedReader</code>; catch <code>NoSuchFileException</code>.' },
      ],
      quiz: [
        { q: 'Which statement about checked exceptions is true?', options: ['The compiler forces you to catch them or declare throws', 'They only occur at runtime and are not checked', 'They are always JVM errors', 'You cannot define your own'], answer: 0, explain: 'Checked exceptions (extending Exception but not RuntimeException) are verified by the compiler.' },
        { q: 'Why should you pass the <code>cause</code> when wrapping an exception?', options: ['To make the program run faster', 'To preserve the stack trace and original cause when investigating errors', 'It is required by the syntax', 'To avoid finally'], answer: 1, explain: 'Without the cause, you lose the information about where the error really originated.' },
        { q: 'With <code>try (var a = open1(); var b = open2()) {…}</code>, in what order are the resources closed?', options: ['a then b', 'b then a', 'Undefined', 'They are not closed automatically'], answer: 1, explain: 'Resources are closed in the reverse order of opening, like a stack.' },
        { q: 'By default, for which kinds of exceptions does Spring\'s <code>@Transactional</code> roll back?', options: ['Every exception', 'RuntimeException and Error', 'Only checked exceptions', 'It never rolls back'], answer: 1, explain: 'By default only unchecked (RuntimeException) and Error cause a rollback; this can be configured via <code>rollbackFor</code>.' },
      ],
    },

  });
})();

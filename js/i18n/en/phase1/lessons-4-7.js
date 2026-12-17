(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 4 ───────────────────────── */
    4: {
      time: '60 min', level: 'Basic',
      goals: [
        'Understand how a Java program is compiled and run (JDK, JVM, bytecode)',
        'Write programs in two styles: the traditional class and the Java 25 compact source file',
        'Tell the 8 primitive types from reference types, and know their default values and ranges',
        'Use var, literals and casts correctly, and avoid the traps of overflow, integer division and floating-point error',
        'Read keyboard input and print formatted output',
      ],
      blocks: [
        h('1. Your first Java program'),
        p('Java 25 lets you write programs in <strong>two styles</strong>. The new style (compact source file, <code>JEP 512</code>, final in Java 25) is great for learning and small scripts because you do not need to declare a class, <code>static</code> or <code>String[] args</code>.'),
        code(J`
void main() {
    IO.println("Hello, Java 25!");
}
`, { title: 'Hello.java — compact source file', out: 'Hello, Java 25!' }),
        p('Run a source file directly (no separate compile step):'),
        code(`java Hello.java`, { lang: 'bash', title: 'Terminal' }),
        p('The traditional style — this is what you will see in every Spring Boot project:'),
        code(J`
public class Hello {
    public static void main(String[] args) {
        System.out.println("Hello, Java 25!");
    }
}
`, { title: 'Hello.java — full class' }),
        note('Compact source files suit learning and scripts. Real projects (including Spring Boot) still use full classes, so we will use both styles in this course.'),

        h('2. From source code to a running program'),
        code(J`
javac Hello.java      # compile → produces Hello.class (bytecode)
java Hello            # the JVM loads Hello.class and executes it
`, { lang: 'bash', title: 'Compile, then run' }),
        p('Bytecode is independent of the operating system: the same <code>.class</code> file runs on Windows, Linux and macOS as long as a JVM is present. That is the meaning of "write once, run anywhere".'),
        table(['Term', 'What it is'], [
          ['<strong>JVM</strong>', 'The virtual machine that executes bytecode, manages memory and does garbage collection (GC).'],
          ['<strong>JRE</strong>', 'JVM + standard libraries. No longer distributed separately since Java 11.'],
          ['<strong>JDK</strong>', 'JRE + development tools (<code>javac</code>, <code>jar</code>, <code>jshell</code>, <code>jlink</code>…). This is what you install.'],
        ]),
        tip('Type <code>jshell</code> in a terminal to get an interactive "Java calculator": try code line by line without creating a file.'),

        h('3. Variables and the 8 primitive types'),
        p('Java is a <strong>statically typed</strong> language: every variable has a fixed type at compile time. There are 8 primitive types, which store values directly (they are not objects):'),
        table(['Type', 'Size', 'Range / precision', 'Default (field)'], [
          ['<code>byte</code>', '8 bit', '−128 … 127', '0'],
          ['<code>short</code>', '16 bit', '−32,768 … 32,767', '0'],
          ['<code>int</code>', '32 bit', '≈ ±2.1 billion', '0'],
          ['<code>long</code>', '64 bit', '≈ ±9.2 × 10¹⁸', '0L'],
          ['<code>float</code>', '32 bit', '~7 decimal digits', '0.0f'],
          ['<code>double</code>', '64 bit', '~15–16 decimal digits', '0.0'],
          ['<code>char</code>', '16 bit', 'One UTF-16 unit (0 … 65535)', "'\\u0000'"],
          ['<code>boolean</code>', '—', '<code>true</code> or <code>false</code>', 'false'],
        ]),
        warn('Default values apply only to class <em>fields</em>. A <strong>local variable</strong> (declared inside a method) must be assigned before use, otherwise you get a compile error.'),
        code(J`
int population = 1_400_000_000;   // the _ makes numbers easier to read
long bigNumber = 9_000_000_000L;  // the L suffix is required beyond the int range
double price = 19.99;
float rate = 0.5f;                // the f suffix is required for float
char letter = 'A';
boolean active = true;
int hex = 0xFF;                   // 255
int bin = 0b1010;                 // 10
`, { title: 'Literals' }),
        p('<strong>Naming conventions:</strong> variables and methods use <code>camelCase</code>, classes use <code>PascalCase</code>, constants use <code>UPPER_SNAKE_CASE</code>.'),

        h('4. var — local type inference'),
        code(J`
var name = "Spring";                     // String
var count = 10;                          // int
var list = new ArrayList<String>();      // ArrayList<String>
// var x;                                // ERROR: no initializer
// var y = null;                         // ERROR: type cannot be inferred
`),
        warn('<code>var</code> is only for <strong>local variables</strong>; not for fields, parameters or return types. Java is still statically typed: <code>var</code> only saves you from typing the type, it does not make the variable "dynamic". Use it only when the type is obvious from the right-hand side.'),

        h('5. Reference types, wrappers and autoboxing'),
        p('Everything other than the 8 primitive types is a <strong>reference type</strong> (<code>String</code>, arrays, classes you write…). A reference variable holds the address of an object, and can be <code>null</code>.'),
        p('Each primitive type has a <strong>wrapper</strong> (<code>Integer</code>, <code>Long</code>, <code>Double</code>, <code>Boolean</code>, <code>Character</code>…). You need wrappers with generics: <code>List&lt;Integer&gt;</code>, never <code>List&lt;int&gt;</code>. Java converts back and forth automatically (autoboxing/unboxing).'),
        code(J`
Integer a = 127, b = 127;
Integer c = 1000, d = 1000;
System.out.println(a == b);        // true  (cached for -128..127)
System.out.println(c == d);        // false (two different objects)
System.out.println(c.equals(d));   // true

Integer x = null;
int y = x;                         // NullPointerException on unboxing
`, { title: 'Classic wrapper traps' }),
        warn('With reference types, <code>==</code> compares <em>addresses</em>, not contents. Always use <code>equals()</code> to compare values (including <code>String</code>).'),

        h('6. Operators and casting'),
        table(['Group', 'Operators'], [
          ['Arithmetic', '<code>+ - * / %</code>, <code>++ --</code>'],
          ['Assignment', '<code>= += -= *= /= %=</code>'],
          ['Comparison', '<code>== != &lt; &gt; &lt;= &gt;=</code>'],
          ['Logical', '<code>&amp;&amp; || !</code> (short-circuit), <code>&amp; | ^</code> (non-short-circuit)'],
          ['Bitwise', '<code>&amp; | ^ ~ &lt;&lt; &gt;&gt; &gt;&gt;&gt;</code>'],
          ['Conditional', '<code>cond ? a : b</code>'],
        ]),
        code(J`
System.out.println(7 / 2);        // 3    (dividing two integers → integer)
System.out.println(7 / 2.0);      // 3.5
System.out.println(-7 % 3);       // -1   (sign follows the dividend)

int big = Integer.MAX_VALUE;
System.out.println(big + 1);      // -2147483648  (overflow, NO error!)
long total = (long) big + 1;      // cast before adding → 2147483648
// Math.addExact(big, 1);         // throws ArithmeticException on overflow

double d = 9.99;
int i = (int) d;                  // 9 (decimal part is truncated, not rounded)

System.out.println(0.1 + 0.2);    // 0.30000000000000004
`, { title: 'Easy mistakes' }),
        p('<strong>Widening</strong> (small → large, e.g. <code>int → long</code>) is automatic. <strong>Narrowing</strong> (large → small, e.g. <code>double → int</code>) needs an explicit cast and may lose data.'),
        tip('Do not use <code>double</code>/<code>float</code> for money. Use <code>BigDecimal</code>, or store a <code>long</code> in the smallest unit (cents).'),

        h('7. Input and output'),
        code(J`
import java.util.Scanner;

public class Greeting {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.print("Your name: ");
        String name = sc.nextLine();
        System.out.print("Age: ");
        int age = Integer.parseInt(sc.nextLine().trim());
        System.out.printf("Hello %s! Next year you will be %d.%n", name, age + 1);
    }
}
`, { title: 'Greeting.java', out: 'Your name: An\nAge: 20\nHello An! Next year you will be 21.' }),
        p('Compact source files have <code>IO.readln</code> built in:'),
        code(J`
void main() {
    String name = IO.readln("Your name: ");
    IO.println("Hello " + name);
}
`),
        table(['Format', 'Meaning', 'Example'], [
          ['<code>%s</code>', 'String', '<code>"%s"</code> → <code>An</code>'],
          ['<code>%d</code>', 'Integer', '<code>%5d</code> → <code>&nbsp;&nbsp;&nbsp;42</code>'],
          ['<code>%,d</code>', 'Integer with thousands separator', '<code>1,234,567</code>'],
          ['<code>%.2f</code>', 'Decimal number, 2 decimal places', '<code>3.14</code>'],
          ['<code>%n</code>', 'Line break (OS-correct)', ''],
        ]),
        warn('A common trap with <code>Scanner</code>: after <code>nextInt()</code> the newline is still in the buffer, so the next <code>nextLine()</code> returns an empty string. How to avoid it: always read with <code>nextLine()</code> and <code>parse</code> yourself, as in the example above.'),
      ],
      summary: [
        'Java compiles to bytecode and the JVM executes it; you install the JDK to get both.',
        'Java 25 supports compact source files: <code>void main()</code> + <code>IO.println</code>.',
        'The 8 primitive types store values; everything else is a reference type (can be null).',
        '<code>var</code> only infers the type of local variables.',
        'Watch out for: integer division, overflow, inexact <code>double</code>, and <code>==</code> on objects.',
      ],
      exercises: [
        { title: 'BMI calculator', desc: 'Read weight (kg) and height (m), compute BMI = weight / height², print the result with 1 decimal place and classify it: under 18.5 underweight; 18.5–24.9 normal; 25 and above overweight.', hint: 'Use <code>double</code> and <code>printf("%.1f")</code>. Classify with an <code>if / else if</code> chain.' },
        { title: 'Convert seconds to hh:mm:ss', desc: 'Read a number of seconds (e.g. 3725) and print <code>01:02:05</code>.', hint: 'Use <code>/</code> and <code>%</code>: hours = s / 3600; minutes = (s % 3600) / 60; seconds = s % 60. Format with <code>%02d</code>.' },
        { title: 'Observe overflow', desc: 'Print <code>Integer.MAX_VALUE + 1</code>. Then use <code>Math.addExact</code> wrapped in <code>try/catch (ArithmeticException e)</code> to catch the error. Explain why the two results differ.', hint: 'A 32-bit integer "wraps around" when it exceeds its limit. <code>addExact</code> checks and throws an exception instead of silently wrapping.' },
      ],
      quiz: [
        { q: 'What is the result of <code>System.out.println(10 / 4);</code>?', options: ['2.5', '2', '3', 'Compile error'], answer: 1, explain: 'Both operands are <code>int</code>, so this is integer division: 10 / 4 = 2 (the remainder is dropped).' },
        { q: 'Which line compiles?', options: ['<code>var x;</code>', '<code>var y = null;</code>', '<code>var z = 3.5;</code>', '<code>var[] a = {1, 2};</code>'], answer: 2, explain: '<code>var</code> needs an initializer with a definite type. <code>3.5</code> is inferred as <code>double</code>.' },
        { q: 'What does <code>Integer c = 1000, d = 1000; System.out.println(c == d);</code> print?', options: ['true', 'false', 'Compile error', 'NullPointerException'], answer: 1, explain: 'Only values from -128 to 127 are cached. 1000 creates two different objects, and <code>==</code> compares addresses, so the result is false. Use <code>equals()</code>.' },
        { q: 'What does <code>int big = Integer.MAX_VALUE; System.out.println(big + 1);</code> print?', options: ['2147483648', '-2147483648', 'ArithmeticException', 'Compile error'], answer: 1, explain: 'Java does not report an error when an integer overflows; the value wraps around to the smallest negative number. Use <code>Math.addExact</code> if you want to detect it.' },
      ],
    },

    /* ───────────────────────── LESSON 5 ───────────────────────── */
    5: {
      time: '60 min', level: 'Basic',
      goals: [
        'Branch with if/else and the ternary operator',
        'Use switch expressions (arrows, multiple labels, yield) instead of the old switch',
        'Write multi-line strings with text blocks',
        'Pick the right loop: for, for-each, while, do-while',
        'Control loops with break, continue and labels',
      ],
      blocks: [
        h('1. if / else and the ternary operator'),
        code(J`
int score = 85;
if (score >= 90) {
    System.out.println("A");
} else if (score >= 80) {
    System.out.println("B");
} else {
    System.out.println("C or lower");
}

String result = score >= 50 ? "Pass" : "Fail";
`, { out: 'B' }),
        warn('Always use <code>{ }</code> even when there is only one statement. Missing braces are the source of many "dangling else" bugs. Do not confuse <code>=</code> (assignment) with <code>==</code> (comparison).'),

        h('2. switch expressions'),
        p('The old <code>switch</code> is error-prone because you must remember <code>break</code>; forget it and execution "falls through" into the next case (fall-through). Since Java 14, <strong>switch expressions</strong> with the arrow <code>-></code> have no fall-through and return a value.'),
        code(J`
// Old style: easy to forget break
String name;
switch (day) {
    case 1: name = "Monday"; break;
    case 2: name = "Tuesday";  break;
    default: name = "Other";
}
`, { title: 'Old' }),
        code(J`
String type = switch (day) {
    case 1, 2, 3, 4, 5 -> "Weekday";
    case 6, 7          -> "Weekend";
    default -> throw new IllegalArgumentException("Invalid day: " + day);
};
`, { title: 'New' }),
        p('When a branch needs several statements, use a <code>{ }</code> block and <code>yield</code> to return the value:'),
        code(J`
int length = switch (month) {
    case 2 -> {
        boolean leap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
        yield leap ? 29 : 28;
    }
    case 4, 6, 9, 11 -> 30;
    default -> 31;
};
`),
        note('A switch expression must be <strong>exhaustive</strong>: it must cover every case. With an <code>enum</code> or <code>sealed</code> type (lesson 9) you can omit <code>default</code> if you list every constant; if a new constant is added later, the compiler reports an error to remind you to handle it.'),

        h('3. Text blocks'),
        p('Multi-line strings with <code>"""</code>. Very useful for JSON, SQL and HTML in code and tests.'),
        code(J`
String json = """
        {
          "name": "Spring",
          "version": "4.2"
        }
        """;

String sql = """
        SELECT id, name
        FROM users
        WHERE active = true
        """;

String greeting = "Hello %s, you have %d messages".formatted("An", 3);
`),
        tip('The indentation is determined by the position of the closing <code>"""</code> or the least-indented line, so the code looks neat while the string stays tidy.'),

        h('4. Loops'),
        code(J`
// for: when you know the number of iterations
for (int i = 0; i < 5; i++) {
    System.out.print(i + " ");        // 0 1 2 3 4
}

// for-each: iterate an array / collection
int[] nums = {10, 20, 30};
for (int n : nums) {
    System.out.println(n);
}

// while: check the condition first
int n = 5;
while (n > 0) {
    n /= 2;                           // 2, 1, 0
}

// do-while: runs at least once
String input;
do {
    input = IO.readln("Enter 'q' to quit: ");
} while (!input.equals("q"));
`),
        table(['Loop', 'Use when'], [
          ['<code>for</code>', 'You know the number of iterations or need the index'],
          ['for-each', 'Visiting each element without needing the index (first choice)'],
          ['<code>while</code>', 'Looping on a condition, possibly 0 times'],
          ['<code>do-while</code>', 'You need at least 1 run (menus, input)'],
        ]),

        h('5. break, continue and labels'),
        code(J`
outer:
for (int i = 1; i <= 3; i++) {
    for (int j = 1; j <= 3; j++) {
        if (j == 2) continue;        // skip the iteration where j = 2
        if (i == 2) break outer;     // exit both loops
        System.out.println(i + "," + j);
    }
}
`, { out: '1,1\n1,3' }),
        warn('Three common mistakes: (1) an infinite loop from forgetting to update the condition variable; (2) off-by-one errors (<code>&lt;</code> instead of <code>&lt;=</code>); (3) using <code>float</code>/<code>double</code> as a counter because of accumulating error.'),
      ],
      summary: [
        'Prefer switch expressions with <code>-></code>; use <code>yield</code> when a branch has several statements.',
        'Text blocks <code>"""</code> for multi-line strings.',
        'for-each for visiting elements, for when you need the index.',
        '<code>break</code>/<code>continue</code> can take a label to exit nested loops.',
      ],
      exercises: [
        { title: 'FizzBuzz', desc: 'Print the numbers from 1 to 100. For multiples of 3 print "Fizz", for multiples of 5 print "Buzz", for multiples of both print "FizzBuzz".', hint: 'Check multiples of 15 first. Or use <code>switch</code> on <code>(i % 3 == 0 ? 1 : 0) + (i % 5 == 0 ? 2 : 0)</code>.' },
        { title: 'Multiplication table', desc: 'Print the multiplication tables from 2 to 9, aligning columns with <code>printf</code>.', hint: 'Two nested <code>for</code> loops; <code>%2d x %d = %2d</code>.' },
        { title: 'Guess the number', desc: 'The computer picks a random number from 1 to 100. The player guesses, and the computer says "higher" / "lower" until correct; print the number of guesses.', hint: '<code>new java.util.Random().nextInt(1, 101)</code>. Use <code>do-while</code>.' },
        { title: 'Prime numbers', desc: 'Print all primes less than or equal to N (read from the keyboard). Optimize: only try divisors up to √n.', hint: 'Write a method <code>isPrime(int n)</code>; use <code>break</code> or an early <code>return</code> when a divisor is found.' },
      ],
      quiz: [
        { q: 'What is the main difference between <code>case 1 -></code> and <code>case 1:</code> in a switch?', options: ['No difference', 'The arrow has no fall-through and can return a value', 'The arrow only works with String', 'The arrow is much faster'], answer: 1, explain: 'The arrow form runs only the matching branch, needs no <code>break</code>, and lets the switch be used as an expression.' },
        { q: 'Which keyword returns a value from a <code>{ }</code> block in a switch expression?', options: ['return', 'break', 'yield', 'out'], answer: 2, explain: '<code>yield</code> returns the value for the switch expression. <code>return</code> would exit the whole method.' },
        { q: 'How many lines does this code print? <code>outer: for(i=1..3) for(j=1..3){ if(j==2) continue; if(i==2) break outer; print }</code>', options: ['2', '3', '6', '9'], answer: 0, explain: 'For i=1 it prints (1,1) and (1,3); at i=2, <code>break outer</code> stops everything. 2 lines in total.' },
      ],
    },

    /* ───────────────────────── LESSON 6 ───────────────────────── */
    6: {
      time: '75 min', level: 'Basic',
      goals: [
        'Declare, traverse and sort one-dimensional and multi-dimensional arrays',
        'Understand that String is immutable and how the string pool works',
        'Use the common String methods fluently',
        'Know when you need StringBuilder',
      ],
      blocks: [
        h('1. Arrays'),
        p('An array has a <strong>fixed size</strong>, elements of the same type, and is accessed by an index starting at 0.'),
        code(J`
int[] scores = new int[5];              // [0, 0, 0, 0, 0]
int[] primes = {2, 3, 5, 7, 11};
System.out.println(primes.length);      // 5  (a field, no parentheses)
primes[0] = 1;
// primes[5] = 0;   → ArrayIndexOutOfBoundsException

int[][] grid = new int[3][4];           // 3 rows, 4 columns
int[][] tri = { {1}, {1, 1}, {1, 2, 1} };   // "jagged" array
`),
        p('The utility class <code>java.util.Arrays</code>:'),
        code(J`
import java.util.Arrays;

int[] a = {5, 3, 9, 1};
Arrays.sort(a);                              // [1, 3, 5, 9]
System.out.println(Arrays.toString(a));      // [1, 3, 5, 9]
int idx = Arrays.binarySearch(a, 5);         // 2  (the array must be sorted)
int[] bigger = Arrays.copyOf(a, 6);          // [1, 3, 5, 9, 0, 0]
int[] part = Arrays.copyOfRange(a, 1, 3);    // [3, 5]
Arrays.fill(bigger, -1);
System.out.println(Arrays.equals(a, part));  // false
System.out.println(Arrays.deepToString(new int[][]{{1, 2}, {3}}));  // [[1, 2], [3]]
`),
        warn('<code>System.out.println(array)</code> prints an address like <code>[I@6d06d69c</code>, not the contents. Use <code>Arrays.toString()</code>. Likewise, <code>array1 == array2</code> and <code>array1.equals(array2)</code> both compare addresses; use <code>Arrays.equals()</code>.'),

        h('2. String — immutable'),
        p('<code>String</code> is <strong>immutable</strong>: every method that seems to "modify" it actually returns a new String. Identical literals share a single object in the <em>string pool</em>.'),
        code(J`
String s1 = "java";
String s2 = "java";
String s3 = new String("java");

System.out.println(s1 == s2);            // true  (same object in the pool)
System.out.println(s1 == s3);            // false (new creates a new object)
System.out.println(s1.equals(s3));       // true  (compares contents)
System.out.println(s1 == s3.intern());   // true

String upper = s1.toUpperCase();         // s1 is still "java"
`),
        tip('Always use <code>equals()</code>, or <code>equalsIgnoreCase()</code>, to compare strings. Write <code>"abc".equals(input)</code> to avoid a NullPointerException when <code>input</code> is null.'),

        h('3. Common String methods'),
        table(['Method', 'Meaning', 'Example'], [
          ['<code>length()</code>, <code>charAt(i)</code>', 'Length, character at a position', '<code>"java".charAt(1)</code> → <code>\'a\'</code>'],
          ['<code>substring(a, b)</code>', 'Slice the string [a, b)', '<code>"hello".substring(1, 3)</code> → <code>"el"</code>'],
          ['<code>indexOf</code>, <code>contains</code>', 'Searching', '<code>"hello".indexOf("l")</code> → <code>2</code>'],
          ['<code>startsWith</code>, <code>endsWith</code>', 'Prefix / suffix', ''],
          ['<code>strip()</code>, <code>isBlank()</code>', 'Trim whitespace (Unicode-aware), check for empty/all-whitespace', '<code>"  ".isBlank()</code> → <code>true</code>'],
          ['<code>replace</code>, <code>split</code>', 'Replace, split a string', '<code>"a,b".split(",")</code>'],
          ['<code>repeat(n)</code>, <code>String.join</code>', 'Repeat, join', '<code>"ab".repeat(3)</code> → <code>"ababab"</code>'],
          ['<code>formatted(...)</code>', 'Format like printf', '<code>"%d%%".formatted(50)</code>'],
          ['<code>lines()</code>, <code>chars()</code>', 'Stream of lines / characters', ''],
        ]),
        code(J`
String text = "  Spring Boot 4  ";
text.strip();                              // "Spring Boot 4"
text.isBlank();                            // false
"a,b,,c".split(",");                       // ["a", "b", "", "c"]
String.join("-", "2026", "12", "04");      // "2026-12-04"
"Hello %s, you are %d years old".formatted("An", 20);
`),

        h('4. StringBuilder'),
        p('Concatenating with <code>+</code> inside a loop creates many temporary Strings, with O(n²) complexity. Use <code>StringBuilder</code> (modifiable in place).'),
        code(J`
var sb = new StringBuilder();
for (int i = 1; i <= 5; i++) {
    sb.append(i);
    if (i < 5) sb.append(",");
}
sb.insert(0, "[").append("]");
System.out.println(sb);             // [1,2,3,4,5]
System.out.println(sb.reverse());   // ]5,4,3,2,1[
sb.setLength(0);                    // empty it for reuse
`),
        note('For simple concatenation outside a loop, the compiler optimizes it for you, so just use <code>+</code> or <code>formatted()</code> for readability. <code>StringBuffer</code> is the old synchronized version and is rarely needed.'),
      ],
      summary: [
        'Arrays have a fixed size; use <code>Arrays.toString/sort/equals</code>.',
        'String is immutable; compare with <code>equals</code>.',
        'Use <code>StringBuilder</code> when concatenating strings in a loop.',
      ],
      exercises: [
        { title: 'Palindrome', desc: 'Check whether a string is a palindrome, ignoring spaces and letter case. Example: "A man a plan a canal Panama".', hint: 'Use <code>replace(" ", "").toLowerCase()</code>, then compare with <code>new StringBuilder(s).reverse().toString()</code>.' },
        { title: 'Word count', desc: 'Read a sentence and print the number of words and the longest word. Handle multiple consecutive spaces.', hint: '<code>strip().split("\\s+")</code>.' },
        { title: 'Caesar cipher', desc: 'Shift each letter in a string by k positions (leave other characters unchanged); also write the decryption function.', hint: 'A character is a number: <code>(char) ((c - \'a\' + k) % 26 + \'a\')</code>.' },
        { title: 'Character frequency', desc: 'Count how many times each letter a–z appears in a string using an <code>int[26]</code> array, then print the letters that appear.', hint: 'Index = <code>c - \'a\'</code>.' },
      ],
      quiz: [
        { q: 'What is the result of <code>"java" == new String("java")</code>?', options: ['true', 'false', 'Compile error', 'Depends on the JVM'], answer: 1, explain: '<code>new String</code> always creates a new object, so <code>==</code> (address comparison) gives false. Use <code>equals</code>.' },
        { q: 'Why should you use <code>StringBuilder</code> when concatenating strings in a loop?', options: ['Because String cannot be concatenated', 'Because each + creates a new String, costing time and memory', 'Because StringBuilder is thread-safe', 'Because + is forbidden in loops'], answer: 1, explain: 'String is immutable: each concatenation creates a new String and copies everything, for a total cost of O(n²).' },
        { q: 'What does <code>int[] a = {1,2,3}; System.out.println(a);</code> print?', options: ['[1, 2, 3]', '1 2 3', 'A string like <code>[I@1b6d3586</code>', 'Compile error'], answer: 2, explain: 'Arrays do not override <code>toString</code>. Use <code>Arrays.toString(a)</code>.' },
      ],
    },

    /* ───────────────────────── LESSON 7 ───────────────────────── */
    7: {
      time: '90 min', level: 'Basic',
      goals: [
        'Write classes with fields, constructors and methods; create and use objects',
        'Use inheritance (extends, super) and override methods correctly (@Override)',
        'Understand polymorphism and why "programming to an interface" matters for Spring',
        'Tell abstract classes from interfaces; know default/static/private methods in interfaces',
        'Use the flexible constructor bodies of Java 25',
      ],
      blocks: [
        h('1. Classes and objects'),
        p('A class is a blueprint; an object is a concrete instance created with <code>new</code>.'),
        code(J`
public class BankAccount {
    private final String owner;     // final: assigned once in the constructor
    private double balance;

    public BankAccount(String owner, double initial) {
        this.owner = owner;         // this: reference to the current object
        this.balance = initial;
    }

    public void deposit(double amount) {
        if (amount <= 0) throw new IllegalArgumentException("Amount must be > 0");
        balance += amount;
    }

    public double getBalance() { return balance; }
    public String getOwner()   { return owner; }
}

// Usage
var acc = new BankAccount("An", 100);
acc.deposit(50);
System.out.println(acc.getBalance());   // 150.0
`, { title: 'BankAccount.java' }),
        table(['Access level', 'Same class', 'Same package', 'Subclass', 'Everywhere'], [
          ['<code>private</code>', '✓', '', '', ''],
          ['(default)', '✓', '✓', '', ''],
          ['<code>protected</code>', '✓', '✓', '✓', ''],
          ['<code>public</code>', '✓', '✓', '✓', '✓'],
        ]),
        tip('Default rule: fields are always <code>private</code>; expose them (public) only when truly needed. This is the foundation of encapsulation (lesson 8).'),

        h('2. Inheritance'),
        code(J`
public class Animal {
    protected final String name;

    public Animal(String name) { this.name = name; }

    public String sound() { return "..."; }

    @Override
    public String toString() { return name + " says " + sound(); }
}

public class Dog extends Animal {
    public Dog(String name) { super(name); }       // call the superclass constructor

    @Override
    public String sound() { return "Woof woof"; }
}

public class Cat extends Animal {
    public Cat(String name) { super(name); }

    @Override
    public String sound() { return "Meow meow"; }
}
`),
        note('Always mark <code>@Override</code>: if you mistype the name or parameters, the compiler reports an error immediately instead of silently creating a new method.'),
        warn('Java allows inheriting from only <strong>one</strong> superclass. Inheritance creates tight coupling between parent and child; in many cases prefer <em>composition</em> (holding another object as a field) over inheritance.'),

        h('3. Polymorphism'),
        p('A variable of the parent type can point to an object of a child type; which method runs is decided at run time (dynamic dispatch).'),
        code(J`
List<Animal> zoo = List.of(new Dog("Rex"), new Cat("Kitty"));
for (Animal a : zoo) {
    System.out.println(a);       // calls sound() of the matching subclass
}
`, { out: 'Rex says Woof woof\nKitty says Meow meow' }),
        p('Spring relies heavily on polymorphism: you declare dependencies by <em>interface</em> (<code>PaymentService</code>) and Spring injects a concrete implementation (<code>StripePaymentService</code>, <code>MockPaymentService</code>…). This makes things easy to replace and easy to test.'),

        h('4. Abstract classes and interfaces'),
        code(J`
public abstract class Shape {
    public abstract double area();               // subclasses must implement it

    public String describe() {                   // a method with a body
        return getClass().getSimpleName() + " has area " + area();
    }
}

public interface Payable {
    double amount();

    default double withTax(double rate) {        // default method
        return amount() * (1 + rate);
    }

    static Payable of(double v) {                // static method
        return () -> v;
    }
}
`),
        table(['', 'abstract class', 'interface'], [
          ['Multiple inheritance', 'No (1 parent)', 'Yes (implements many interfaces)'],
          ['Fields with state', 'Yes', 'Only <code>static final</code> constants'],
          ['Constructor', 'Yes', 'No'],
          ['Use when', 'Sharing code and state among related classes', 'Defining a behavior "contract"'],
        ]),

        h('5. Java 25: flexible constructor bodies'),
        p('Before Java 25, <code>super(...)</code> had to be the first statement, so validating a parameter meant writing a helper static method. Now (<code>JEP 513</code>) you may run code <em>before</em> <code>super(...)</code>/<code>this(...)</code>, as long as you do not use <code>this</code> (no reading fields, no calling instance methods).'),
        code(J`
public class PositiveAmount extends Amount {
    public PositiveAmount(long value) {
        if (value <= 0) {                               // valid since Java 25
            throw new IllegalArgumentException("value must be > 0");
        }
        super(value);
    }
}
`),
      ],
      summary: [
        'Fields are <code>private</code>, accessed through methods; the constructor sets up a valid state.',
        'Inheritance uses <code>extends</code> + <code>@Override</code>; prefer composition when possible.',
        'Polymorphism: write code against the parent type/interface, run by the real type.',
        'interface = contract; abstract class = contract + shared code/state.',
      ],
      exercises: [
        { title: 'Geometry system', desc: 'Create an <code>abstract class Shape</code> with <code>area()</code> and <code>perimeter()</code>; subclasses <code>Circle</code>, <code>Rectangle</code>, <code>Triangle</code>. Put them in a <code>List&lt;Shape&gt;</code>, print the total area and the largest shape.', hint: 'Use <code>Math.PI</code>. For the triangle use Heron\'s formula.' },
        { title: 'Bank accounts', desc: 'From <code>BankAccount</code>, create <code>SavingsAccount</code> (has an interest rate, cannot withdraw more than the balance) and <code>CheckingAccount</code> (allows overdraft up to a limit). Override <code>withdraw</code>.', hint: 'Have <code>withdraw</code> throw <code>IllegalStateException</code> when a rule is violated.' },
        { title: 'Notifier', desc: 'Define the interface <code>Notifier { void send(String to, String msg); }</code> and 3 implementations: Email, SMS, Console. Write an <code>AlertService</code> class that receives a <code>Notifier</code> through its constructor.', hint: 'This is your first glimpse of Dependency Injection, which Spring does for you automatically.' },
      ],
      quiz: [
        { q: 'Why should you add <code>@Override</code> when overriding a method?', options: ['It is mandatory, otherwise there is an error', 'So the compiler checks that the method really overrides a superclass method', 'To make it run faster', 'To make the method public'], answer: 1, explain: '<code>@Override</code> catches mistyped names/parameters at compile time.' },
        { q: 'Given <code>Animal a = new Dog("Rex"); a.sound();</code>, which class\'s method runs?', options: ['Animal', 'Dog', 'Depends on declaration order', 'Compile error'], answer: 1, explain: 'The method is chosen by the real type of the object at run time (dynamic dispatch); this is polymorphism.' },
        { q: 'Which statement about interfaces is true?', options: ['It can extend multiple classes', 'A class can implement multiple interfaces', 'It never has method bodies', 'It has constructors'], answer: 1, explain: 'A class extends only one class but can implement many interfaces. An interface can have default/static methods.' },
        { q: 'Since Java 25, what is allowed in a constructor?', options: ['Skipping super()', 'Running parameter checks before super(...) as long as this is not used', 'Calling instance methods before super()', 'Calling super() twice'], answer: 1, explain: 'Flexible constructor bodies (JEP 513) allow statements before <code>super(...)</code>, but you may not access <code>this</code>.' },
      ],
    },

  });
})();

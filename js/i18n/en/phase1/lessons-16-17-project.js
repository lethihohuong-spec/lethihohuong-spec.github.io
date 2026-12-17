(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 16 ───────────────────────── */
    16: {
      time: '90 min', level: 'Intermediate',
      goals: [
        'Read and write files with Path and Files (NIO.2)',
        'Walk directories and process large files line by line',
        'Use the java.time types correctly: LocalDate, LocalDateTime, Instant, ZonedDateTime, Duration, Period',
        'Format and parse dates and times; know the rule of storing UTC and displaying in a time zone',
      ],
      blocks: [
        h('1. Path and Files'),
        p('Use <code>Path</code> and <code>Files</code> (package <code>java.nio.file</code>) instead of the old <code>java.io.File</code>. Most methods throw <code>IOException</code> (checked).'),
        code(J`
import java.nio.file.*;
import java.io.IOException;
import java.util.*;
import java.util.stream.*;

void main() throws IOException {
    Path file = Path.of("data", "notes.txt");
    Files.createDirectories(file.getParent());

    Files.writeString(file, "Line 1\nLine 2\n");                  // UTF-8 by default (since Java 18)
    Files.writeString(file, "Line 3\n", StandardOpenOption.APPEND);

    String all = Files.readString(file);
    List<String> lines = Files.readAllLines(file);                 // fine for small files

    // Large files: read lazily line by line; you MUST close the stream
    try (Stream<String> s = Files.lines(file)) {
        s.filter(l -> l.contains("2")).forEach(System.out::println);
    }

    System.out.println(Files.exists(file) + " " + Files.size(file) + " bytes");
    Files.copy(file, Path.of("data", "backup.txt"), StandardCopyOption.REPLACE_EXISTING);
    Files.delete(Path.of("data", "backup.txt"));
}
`, { title: 'Files.java' }),
        code(J`
// Walk a directory (close the stream with try-with-resources)
try (Stream<Path> walk = Files.walk(Path.of("."), 2)) {
    walk.filter(Files::isRegularFile)
        .filter(f -> f.toString().endsWith(".java"))
        .forEach(System.out::println);
}

Path p = Path.of("/home/an/docs/../report.pdf").normalize();     // /home/an/report.pdf
p.getFileName();      // report.pdf
p.getParent();        // /home/an
Path.of("a").resolve("b").resolve("c.txt");                     // a/b/c.txt
`),
        tip('Need to read blocks of bytes (images, binary files)? Use <code>Files.newInputStream</code>/<code>newOutputStream</code>. Need controlled text reading/writing? Use <code>Files.newBufferedReader</code>/<code>newBufferedWriter</code>. Always wrap them in try-with-resources.'),
        table(['Purpose', 'API'], [
          ['Small text file', '<code>Files.readString / writeString</code>'],
          ['Large text file', '<code>Files.lines</code> or <code>newBufferedReader</code>'],
          ['Binary', '<code>Files.readAllBytes</code> (small) or <code>newInputStream</code> (large)'],
          ['Directory', '<code>Files.list</code> (one level), <code>Files.walk</code> (recursive)'],
        ]),

        h('2. Small example: reading a CSV of scores'),
        code(J`
record Student(String name, double score) { }

static List<Student> load(Path csv) throws IOException {
    try (Stream<String> lines = Files.lines(csv)) {
        return lines.skip(1)                                  // skip the header line
                    .map(String::strip)
                    .filter(l -> !l.isEmpty())
                    .map(l -> l.split(","))
                    .map(c -> new Student(c[0].strip(), Double.parseDouble(c[1])))
                    .toList();
    }
}
`),

        h('3. java.time'),
        p('Forget <code>Date</code>, <code>Calendar</code>, and <code>SimpleDateFormat</code>. All types in <code>java.time</code> are <strong>immutable</strong> and thread-safe.'),
        table(['Type', 'Represents', 'Use when'], [
          ['<code>LocalDate</code>', 'A date, no time, no time zone', 'Birthdays, expiry dates'],
          ['<code>LocalTime</code>', 'A time of day', 'Opening hours'],
          ['<code>LocalDateTime</code>', 'Date + time, no time zone', 'Appointments in local time'],
          ['<code>ZonedDateTime</code>', 'Date and time + time zone', 'Showing to users, international meetings'],
          ['<code>Instant</code>', 'A point on the timeline (UTC)', 'Timestamps stored in the DB, logs, events'],
          ['<code>Duration</code>', 'A time-based amount (hours, minutes, seconds)', 'Measuring time, timeouts'],
          ['<code>Period</code>', 'A calendar-based amount (years, months, days)', 'Age, contract term'],
        ]),
        code(J`
LocalDate d = LocalDate.of(2026, 12, 4);
LocalDate nextMonth = d.plusMonths(1).withDayOfMonth(1);     // 2027-01-01
d.getDayOfWeek();                                            // FRIDAY
d.isLeapYear();                                              // false

LocalDateTime meeting = LocalDateTime.of(2026, 12, 4, 9, 30);
ZonedDateTime hcm = meeting.atZone(ZoneId.of("Asia/Ho_Chi_Minh"));
ZonedDateTime ny  = hcm.withZoneSameInstant(ZoneId.of("America/New_York"));   // same instant, New York time

Instant now = Instant.now();
Duration took = Duration.between(start, now);
took.toMillis();

Period age = Period.between(LocalDate.of(2000, 5, 20), LocalDate.now());
long days = java.time.temporal.ChronoUnit.DAYS.between(LocalDate.now(), LocalDate.of(2027, 2, 6));
`),
        p('Formatting and parsing:'),
        code(J`
var fmt = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
String text = meeting.format(fmt);                                       // "04/12/2026 09:30"
LocalDate parsed = LocalDate.parse("04/12/2026", DateTimeFormatter.ofPattern("dd/MM/yyyy"));
Instant fromIso = Instant.parse("2026-12-04T02:30:00Z");                  // ISO-8601
`),
        warn('<code>yyyy</code> is not the same as <code>YYYY</code>: <code>YYYY</code> is the "week-based year" and gives wrong results around the end of the year. Always use <code>yyyy</code> (year) and <code>MM</code> (month; <code>mm</code> is minutes).'),

        h('4. Golden rules when working with time'),
        ul([
          '<strong>Store</strong> moments as <code>Instant</code> (UTC) in the database; <strong>display</strong> them by converting to the user\'s time zone.',
          'Use <code>LocalDate</code> for things that naturally have no time of day (birthdays); do not give it a fake time zone.',
          'Do not divide by 24 hours yourself to compute "one day": daylight saving time can make a day 23 or 25 hours long. Use <code>Period</code>/<code>plusDays</code>.',
          'Inject a <code>Clock</code> instead of calling bare <code>now()</code>, so tests can use a fixed time (<code>Clock.fixed(...)</code>).',
        ]),
      ],
      summary: [
        'NIO.2: <code>Path</code> + <code>Files</code>; for large files use <code>Files.lines</code> inside try-with-resources.',
        'Pick the right time type: <code>Instant</code> to store, <code>ZonedDateTime</code> to display, <code>LocalDate</code> for pure dates.',
        'Use <code>yyyy-MM-dd</code>, not <code>YYYY-mm-dd</code>.',
      ],
      exercises: [
        { title: 'Score report from CSV', desc: 'Read a <code>scores.csv</code> file (name,score), print the average, highest, and lowest score, and write a report to <code>report.txt</code>.', hint: 'Use the <code>load()</code> above, then <code>DoubleSummaryStatistics</code>.' },
        { title: 'Days until Tet', desc: 'Print the number of days left until next year\'s Lunar New Year (enter the Gregorian date) and the day of the week of that date.', hint: '<code>ChronoUnit.DAYS.between</code>; <code>getDayOfWeek().getDisplayName(TextStyle.FULL, Locale.of("vi"))</code>.' },
        { title: 'World clock', desc: 'Enter a meeting time in Ho Chi Minh City and print the corresponding time in London, New York, and Tokyo.', hint: '<code>ZonedDateTime.withZoneSameInstant</code>.' },
        { title: 'Find large files', desc: 'Walk a directory recursively and print the 10 largest files.', hint: '<code>Files.walk</code> + <code>sorted(Comparator.comparingLong(...).reversed())</code>; catch <code>IOException</code> when reading the size.' },
      ],
      quiz: [
        { q: 'Which type is best for storing the creation time of a record in a database?', options: ['<code>LocalDateTime</code>', '<code>Instant</code>', '<code>String</code>', '<code>java.util.Date</code>'], answer: 1, explain: '<code>Instant</code> represents an absolute moment (UTC), with no time zone ambiguity.' },
        { q: 'Why must <code>Files.lines()</code> be placed in try-with-resources?', options: ['To run faster', 'Because the stream keeps the file open and must be closed', 'Because it is static', 'It does not need to be'], answer: 1, explain: 'The stream created by <code>Files.lines</code> holds an operating system resource; if you do not close it, it leaks.' },
        { q: 'Which format pattern is correct for "04/12/2026 09:30"?', options: ['<code>DD/mm/YYYY hh:MM</code>', '<code>dd/MM/yyyy HH:mm</code>', '<code>dd/mm/yy HH:MM</code>', '<code>MM/dd/yyyy hh:mm</code>'], answer: 1, explain: '<code>dd</code> day, <code>MM</code> month, <code>yyyy</code> year, <code>HH</code> 24-hour hour, <code>mm</code> minutes.' },
      ],
    },

    /* ───────────────────────── LESSON 17 ───────────────────────── */
    17: {
      time: '60 min', level: 'Intermediate',
      goals: [
        'Organize code with packages, imports, and static imports',
        'Understand the purpose of JPMS and read a module-info.java file',
        'Use the Java 25 module import declaration (import module)',
        'Know classpath vs module path and why Spring Boot usually runs on the classpath',
        'Recap the modern Java features you have learned',
      ],
      blocks: [
        h('1. Packages and imports'),
        p('Packages group related classes and avoid name clashes. Convention: reversed domain name, lowercase, for example <code>com.example.library.model</code>. The directory structure must match the package.'),
        code(J`
src/main/java/
└── com/example/library/
    ├── App.java                     package com.example.library;
    ├── model/Book.java              package com.example.library.model;
    └── service/LoanService.java     package com.example.library.service;
`, { lang: 'text' }),
        code(J`
package com.example.library.service;

import com.example.library.model.Book;
import java.util.List;
import static java.lang.Math.max;          // static import: use max(...) without the Math. prefix
import static java.util.stream.Collectors.toList;
`),
        note('The <code>java.lang</code> package (String, Math, Integer…) is imported automatically. Avoid <code>import java.util.*;</code> in real project code because it is easy to get ambiguities; the IDE adds specific imports for you.'),

        h('2. JPMS — Java Platform Module System'),
        p('Since Java 9, the JDK itself is split into modules (<code>java.base</code>, <code>java.sql</code>…). You can also package your application as a module with a <code>module-info.java</code> file at the source root, to <strong>declare dependencies explicitly</strong> and <strong>expose only the packages you want to make public</strong> (stronger than <code>public</code>).'),
        code(J`
module com.example.app {
    requires java.sql;                              // depends on another module
    requires transitive com.example.core;           // users of this module also see core
    exports com.example.app.api;                    // public package
    opens com.example.app.model to com.fasterxml.jackson.databind;   // allow reflection
}
`, { title: 'module-info.java' }),
        table(['Directive', 'Meaning'], [
          ['<code>requires</code>', 'Needs another module to compile and run'],
          ['<code>requires transitive</code>', 'The dependency "propagates" to users of the module'],
          ['<code>exports</code>', 'Lets outside code access the public classes in the package'],
          ['<code>opens</code>', 'Allows reflection into the package at runtime (needed by libraries like Jackson and Hibernate)'],
          ['<code>uses</code> / <code>provides ... with</code>', 'Service mechanism (ServiceLoader)'],
        ]),
        tip('In practice: most Spring Boot applications run on the traditional <strong>classpath</strong> and do not have a <code>module-info.java</code>. You still need to understand JPMS to read error messages such as "module java.base does not open …" and to use <code>jlink</code> to create a compact runtime.'),

        h('3. Java 25: module import declarations'),
        p('<code>JEP 511</code> (final in Java 25) lets you import <strong>all</strong> the exported packages of a module with a single line:'),
        code(J`
import module java.base;      // List, Map, Stream, Path, LocalDate, Collectors…

public class Demo {
    public static void main(String[] args) {
        var m = new HashMap<String, List<Integer>>();
        m.computeIfAbsent("a", k -> new ArrayList<>()).add(1);
        System.out.println(LocalDate.now() + " " + m);
    }
}
`),
        p('When two packages contain the same name (for example <code>java.util.Date</code> and <code>java.sql.Date</code>), you resolve the ambiguity with a single-type import:'),
        code(J`
import module java.base;
import module java.sql;
import java.util.Date;         // explicitly choose which Date
`),
        note('With a compact source file (lesson 4), Java 25 <strong>automatically</strong> does <code>import module java.base</code>, so small scripts need no imports for <code>List</code>, <code>Map</code>, <code>Path</code>… In real projects, it is still better to import each class explicitly so the code is easy to read and control.'),

        h('4. Recap of the modern features you have learned'),
        table(['Feature', 'Since version', 'Lesson'], [
          ['<code>var</code>', '10', '4'],
          ['Text block', '15', '5'],
          ['Switch expression', '14', '5'],
          ['Record', '16', '9'],
          ['Sealed class/interface', '17', '9'],
          ['Pattern matching (instanceof, switch, record pattern)', '16 – 21', '10'],
          ['Unnamed variables <code>_</code>', '22', '10'],
          ['SequencedCollection', '21', '13'],
          ['Stream Gatherers', '24', '15'],
          ['Compact source file + instance main + <code>IO</code>', '25', '4'],
          ['Flexible constructor bodies', '25', '7'],
          ['Module import declarations', '25', '17'],
        ]),
        note('In Phase 2 you will also learn <strong>virtual threads</strong> (Java 21), <strong>Scoped Values</strong> (final in Java 25), and <strong>structured concurrency</strong> (still a preview).'),
      ],
      summary: [
        'Packages match directories; use specific imports instead of <code>*</code>.',
        'JPMS encapsulates and hides packages; Spring Boot usually uses the classpath.',
        'Java 25: <code>import module</code>, and compact source files automatically import <code>java.base</code>.',
      ],
      exercises: [
        { title: 'Organize packages', desc: 'Create a small project with 3 packages (<code>model</code>, <code>service</code>, <code>app</code>), compile it with <code>javac -d out</code>, and run it with <code>java -cp out</code>.', hint: '<code>javac -d out $(find src -name "*.java")</code> (in PowerShell use <code>Get-ChildItem -Recurse *.java</code>).' },
        { title: 'Modularize', desc: 'Turn the project above into two modules: <code>lib</code> (exports <code>model</code>) and <code>app</code> (requires <code>lib</code>); try accessing a package that is not exported and read the error message.', hint: '<code>javac -d out --module-source-path src $(find src -name "*.java")</code> then <code>java --module-path out -m app/com.example.app.Main</code>.' },
        { title: 'Resolve an ambiguity', desc: 'Write a file that uses <code>import module java.base;</code> and <code>import module java.sql;</code>, then declare a <code>Date</code> variable; what does the compiler report, and how do you fix it?', hint: 'Add <code>import java.util.Date;</code> or use the fully qualified name.' },
      ],
      quiz: [
        { q: 'Which directive lets a library (such as Jackson) use reflection on your package?', options: ['<code>exports</code>', '<code>opens</code>', '<code>requires</code>', '<code>uses</code>'], answer: 1, explain: '<code>exports</code> allows access to the public API at compile/run time; <code>opens</code> also opens deep reflection (including private members).' },
        { q: 'What does <code>import module java.base;</code> do?', options: ['Imports only the Object class', 'Imports every package exported by the java.base module', 'Downloads a library from Maven', 'Creates a new module'], answer: 1, explain: 'One line lets you use List, Map, Stream, Path, LocalDate… directly without individual import lines.' },
        { q: 'What does a typical Spring Boot application run on?', options: ['The module path, module-info is required', 'The classpath, usually without module-info', 'Only on an old JRE', 'It cannot run on a new JDK'], answer: 1, explain: 'Spring Boot (fat jar) runs on the classpath; JPMS is optional.' },
      ],
    },

    /* ─────────────────────── PHASE 1 PROJECT ─────────────────────── */
    p1: {
      time: '8–12 hours', level: 'Capstone',
      project: true,
      goals: [
        'Combine OOP, records, sealed types, pattern matching, collections, streams, exceptions, file I/O, and java.time in one real application',
        'Build good design habits: split classes by responsibility, validate input, handle errors consistently',
        'Have a first product to put on GitHub',
      ],
      blocks: [
        h('1. The assignment'),
        p('Build a command-line <strong>Library Management</strong> application. The librarian can add items, register members, lend/return items, and view overdue reports; data is saved to a file so it is still there on the next run.'),
        h3('Suggested data model'),
        code(J`
sealed interface LibraryItem permits Book, Magazine, Dvd {
    String id();
    String title();
    int loanDays();                      // number of days it can be borrowed
}

record Book(String id, String title, String author, int loanDays) implements LibraryItem { }
record Magazine(String id, String title, int issue, int loanDays) implements LibraryItem { }
record Dvd(String id, String title, int minutes, int loanDays) implements LibraryItem { }

record Member(String id, String name, Email email) { }
record Email(String value) {
    Email { /* validate and normalize */ }
}

record Loan(String itemId, String memberId, LocalDate borrowedOn, LocalDate dueOn, LocalDate returnedOn) {
    boolean isOverdue(LocalDate today) { /* not yet returned and today is after dueOn */ return false; }
}
`),
        h3('Required features'),
        ol([
          'Add / remove / list items (Book, Magazine, Dvd) and search by keyword in the title.',
          'Register members, validate the email (compact constructor), and do not allow duplicate emails.',
          'Lending: the item must exist and be available; each member can borrow at most 3 items at a time; compute the due date from <code>loanDays</code>.',
          'Returning: record the return date and compute the late fee (for example 2,000 VND per overdue day) with <code>ChronoUnit.DAYS</code>.',
          'Reports: overdue list, top 5 most borrowed items, number of loans per member.',
          'Save/load data to a file (CSV or hand-written JSON) with <code>Files</code>; handle a corrupted file gracefully.',
        ]),
        h3('Technical requirements (to force you to use what you have learned)'),
        ul([
          'Use <strong>records</strong> for data, a <strong>sealed interface</strong> for the item types, and <strong>switch patterns</strong> when you need to handle things by type.',
          'Custom exceptions: <code>ItemNotFoundException</code>, <code>ItemUnavailableException</code>, <code>LoanLimitExceededException</code> (all extending a common <code>LibraryException</code>).',
          'Use <strong>stream + Collectors</strong> for reports; <strong>Optional</strong> for search results.',
          'Time utilities use only <code>java.time</code> and accept a <code>Clock</code> so you can test with a fixed date.',
          'No mutable <code>static</code> variables. Pass dependencies through the constructor (<code>LoanService(ItemRepository, MemberRepository, Clock)</code>).',
        ]),

        h('2. Suggested architecture'),
        code(J`
library/
└── src/main/java/com/example/library/
    ├── App.java                    command-line menu (only I/O with the user)
    ├── model/                      records, sealed interface
    ├── repository/                 interfaces + in-memory implementation + file implementation
    ├── service/                    LoanService, ReportService (business logic)
    └── exception/                  LibraryException and its subclasses
`, { lang: 'text' }),
        note('Note the three-layer split: the <strong>UI</strong> (App) calls the <strong>Service</strong>, and the Service calls the <strong>Repository</strong>. This is the same skeleton as the Spring applications you will write in Phase 4: <code>Controller → Service → Repository</code>.'),

        h('3. Sample session'),
        code(J`
=== LIBRARY ===
1. Add item        2. Register member   3. Lend
4. Return item     5. Reports           0. Exit
> 3
Item ID: B001
Member ID: M001
Lent "Clean Code" until 2026-12-25.

> 4
Item ID: B001
Returned 3 days late. Fine: 6,000 VND.
`, { lang: 'text' }),

        h('4. Implementation roadmap'),
        table(['Step', 'What to do', 'Suggested time'], [
          ['1', 'Data model (record + sealed), in-memory repository, add/search items', '1.5 hours'],
          ['2', 'Members, LoanService: lend/return, exceptions, business rules', '2 hours'],
          ['3', 'Fines and reports with stream + java.time', '1.5 hours'],
          ['4', 'Save/load files; command-line menu; handle invalid input', '2 hours'],
          ['5', 'Write tests with <code>main</code> or JUnit (lesson 28); clean up and write the README', '1–2 hours'],
        ]),

        h('5. Self-assessment criteria'),
        ul([
          'The program runs from the command line and does not crash when the user enters invalid input.',
          'No <code>catch (Exception e) {}</code> that swallows errors; every exception has a clear message.',
          'No <code>if (x instanceof …)</code> followed by a manual cast; pattern matching is used instead.',
          'Reports are written with streams, with no messy nested loops.',
          'There is a README explaining how to build and run; the source code is in Git with meaningful commits.',
        ]),
        h3('Extensions (if you have energy left)'),
        ul([
          'Reservations (a <code>Deque</code> queue) when an item is currently on loan.',
          'Export reports to a Markdown/HTML file using text blocks.',
          'Run the overdue check in parallel with virtual threads (after lesson 19).',
          'Move to Maven and add JUnit 5 to test <code>LoanService</code> with <code>Clock.fixed</code>.',
        ]),
      ],
      summary: [
        'The project is the best way to consolidate Phase 1: do not skip it.',
        'Build it yourself first, and only then compare with other people\'s solutions.',
        'When you finish, you are ready for Phase 2 and especially for Spring in Phase 4.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

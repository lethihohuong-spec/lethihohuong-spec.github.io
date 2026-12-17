(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 70 ───────────────────────── */
    70: {
      time: '150 min', level: 'Expert',
      goals: [
        'Recognize the problems of the "default" layered architecture as a system grows',
        'Understand Hexagonal (Ports and Adapters) and Clean Architecture: the dependency rule, ports, adapters',
        'Organize a Spring Boot module as hexagonal: domain, use case (inbound port), outbound port, adapter',
        'Test use cases without Spring/DB, and protect the architecture with ArchUnit',
        'Know when NOT to use it: the cost of mapping and a reasonable level of "purity"',
      ],
      blocks: [
        h('1. Layered architecture and its weaknesses'),
        p('Most Spring applications start like this: <code>controller → service → repository</code>. That is a <strong>layered architecture</strong>: each layer only calls the layer below it. It is simple and good enough for a great many CRUD applications. The problems appear as the system grows:'),
        ul([
          '<strong>Dependencies flow toward the database.</strong> The business layer (<code>service</code>) depends on the data layer (<code>repository</code>, usually JPA <code>@Entity</code> classes). Business logic is tightly bound to how data is stored: changing the storage means changing the business logic.',
          '<strong>Logic leaks.</strong> Entities only have getters/setters, and every rule lives in a giant <code>service</code> class (the "anemic" model, lesson 71). Controllers call repositories directly "to save time".',
          '<strong>Business logic is hard to test.</strong> To test a book-borrowing rule you must set up a Spring context, a DB, or heavy mocking.',
          '<strong>Technology gets into the core.</strong> <code>HttpServletRequest</code>, <code>@Entity</code>, and Jackson annotations show up in business code.',
        ]),
        note('Layered architecture is <em>not wrong</em>. For a simple CRUD application it is the most reasonable choice (few files, little mapping). This lesson is about when business rules are complex enough to deserve protection from technology.'),

        h('2. Hexagonal: Ports and Adapters'),
        p('Alistair Cockburn proposed this pattern (original article, 2005). The core idea in the original: an application should be <em>driven equally</em> by users, other programs, automated tests, or batch scripts, and be developed and tested <em>in isolation</em> from real devices and databases. The important asymmetry is <strong>inside and outside</strong>, not top and bottom: code on the "inside" must not leak into the "outside". The hexagon is just a way of drawing it so there is enough room; the number six means nothing.'),
        table(['Concept', 'Meaning (per Cockburn)', 'In Library'], [
          ['<strong>Port</strong>', 'A "purposeful conversation", specified like an API; named by <em>purpose</em>, not by technology', 'The <code>BorrowBookUseCase</code> interface; the <code>LoanRepository</code> interface'],
          ['<strong>Adapter</strong>', 'Converts between the port API and the signals of a specific technology', '<code>LoanController</code> (HTTP), <code>JpaLoanRepository</code> (SQL), <code>InMemoryLoanRepository</code> (test)'],
          ['<strong>Primary / driving</strong> (the active side)', 'The side that <em>drives</em> the application, taking it out of its resting state', 'REST controller, Kafka listener, tests, CLI'],
          ['<strong>Secondary / driven</strong> (the passive side)', 'The side the application <em>calls</em> to get an answer or to be notified', 'Database, isbn-service, sending email'],
        ]),
        ul([
          'A port usually has <strong>several adapters</strong> (GUI, test harness, batch, HTTP, SQL, file, fake in-memory DB). Cockburn says this is a specific use of the Adapter pattern (GoF).',
          'The number of ports is "a matter of taste": he prefers 2–4 ports, with the most he has seen being 4. <strong>Do not create a port for every table.</strong>',
          'Cockburn mentions Dependency Inversion and Dependency Injection (including Spring) as mechanisms for swapping the driven-side adapters.',
          'He also warns: adding a layer and then "promising not to leak logic" is <em>not effective</em> because nothing detects violations; only <strong>automated tests at the application API level</strong> can detect leaks. (That is why section 6 uses tests and ArchUnit.)',
        ]),

        h('3. Clean Architecture: the dependency rule'),
        p('Robert C. Martin groups Hexagonal, Onion, Screaming… into one family: separating concerns with layers, at least one layer for business rules and one for interfaces. The core is the <strong>Dependency Rule</strong>:'),
        code(J`
   ┌──────────────────────────────────────────────────────────┐
   │ Frameworks & Drivers   (Spring MVC, JPA, Kafka, DB, web) │  ← mechanisms
   │  ┌────────────────────────────────────────────────────┐  │
   │  │ Interface Adapters  (controller, presenter,        │  │
   │  │                      gateway/repository impl)      │  │
   │  │  ┌──────────────────────────────────────────────┐  │  │
   │  │  │ Use Cases   (APPLICATION rules)              │  │  │
   │  │  │  ┌────────────────────────────────────────┐  │  │  │
   │  │  │  │ Entities (ENTERPRISE rules)            │  │  │  │  ← policy
   │  │  │  └────────────────────────────────────────┘  │  │  │
   │  │  └──────────────────────────────────────────────┘  │  │
   │  └────────────────────────────────────────────────────┘  │
   └──────────────────────────────────────────────────────────┘
   Source code dependencies may ONLY point inward.
`, { lang: 'text', title: 'The circles of Clean Architecture (illustrative diagram)' }),
        ul([
          '<strong>Source code dependencies only point inward.</strong> An inner circle must know nothing about an outer circle: not even the names of functions, classes, or variables. Data formats produced by an outer framework must not be used in an inner circle.',
          '<strong>Outer circles are mechanisms, inner circles are policy.</strong> Martin: the web is a detail, the database is a detail.',
          '<strong>Four circles are just an illustrative diagram</strong>; there can be more. Only the Dependency Rule is mandatory.',
          '<strong>Crossing boundaries:</strong> control flow may go outward (use case → presenter) but code dependencies still point inward, thanks to <strong>dependency inversion</strong>: the use case calls an interface that lives in the inner circle, and the outer adapter implements it.',
          '<strong>Data crossing a boundary must be simple</strong> (DTOs, function arguments). Do not pass Entities or DB rows across a boundary "for convenience".',
        ]),
        note('Hexagonal and Clean share the same idea: <strong>the business core does not depend on technology; technology depends on the core</strong>. The difference is mainly in how they are drawn and in vocabulary (port/adapter vs. entity/use case/gateway). In real Spring projects, people often use hexagonal vocabulary (<code>port.in</code>, <code>port.out</code>, <code>adapter</code>) with a Clean structure (domain → application → adapter).'),

        h('4. Applying it to the lending module'),
        code(J`
com.acme.library.lending
├── domain                         ← does NOT import Spring, JPA, Jackson
│   ├── Loan.java                  (aggregate root)
│   ├── LoanId.java, MemberId.java, Isbn.java      (value objects, using records)
│   └── LoanPolicy.java            (rules: at most 5 books, 14-day term…)
├── application
│   ├── BorrowBookUseCase.java     ← INBOUND PORT (primary / driving)
│   ├── BorrowBookService.java     (implements the use case, orchestrates the domain)
│   └── port.out
│       ├── LoanRepository.java    ← OUTBOUND PORT (secondary / driven)
│       ├── CopyAvailability.java  ← OUTBOUND PORT: asks the catalog whether a copy is available
│       └── MemberDirectory.java   ← OUTBOUND PORT: asks members
└── adapter
    ├── in.web      LoanController.java, BorrowRequest.java, LoanResponse.java
    └── out.persistence  LoanJpaEntity.java, SpringDataLoanRepository.java, LoanRepositoryAdapter.java
`, { lang: 'text', title: 'Package structure' }),
        code(J`
// application/BorrowBookUseCase.java — INBOUND PORT: named by business PURPOSE
public interface BorrowBookUseCase {

    Result borrow(Command command);

    record Command(MemberId memberId, Isbn isbn) {}

    // Business result as a sealed type: the caller is forced to handle every case (lessons 9–10)
    sealed interface Result {
        record Borrowed(LoanId loanId, LocalDate dueDate) implements Result {}
        record Rejected(Reason reason) implements Result {}
    }

    enum Reason { MEMBER_SUSPENDED, LOAN_LIMIT_REACHED, NO_COPY_AVAILABLE }
}
`),
        code(J`
// application/port/out — OUTBOUND PORT: belongs to the core, describes what the core NEEDS, names no technology
public interface LoanRepository {
    Loan save(Loan loan);
    List<Loan> findActiveByMember(MemberId memberId);
}

public interface CopyAvailability {
    boolean reserveOne(Isbn isbn);          // returns false if no copies are left
}

public interface MemberDirectory {
    MemberStatus statusOf(MemberId memberId);
}
`),
        code(J`
// application/BorrowBookService.java
@Service                                   // using Spring annotations here is acceptable (see section 5)
@Transactional
class BorrowBookService implements BorrowBookUseCase {

    private final LoanRepository loans;
    private final CopyAvailability copies;
    private final MemberDirectory members;
    private final LoanPolicy policy;
    private final Clock clock;

    BorrowBookService(LoanRepository loans, CopyAvailability copies, MemberDirectory members,
                      LoanPolicy policy, Clock clock) {
        this.loans = loans; this.copies = copies; this.members = members;
        this.policy = policy; this.clock = clock;
    }

    @Override
    public Result borrow(Command cmd) {
        if (members.statusOf(cmd.memberId()) != MemberStatus.ACTIVE) {
            return new Result.Rejected(Reason.MEMBER_SUSPENDED);
        }
        if (policy.limitReached(loans.findActiveByMember(cmd.memberId()))) {
            return new Result.Rejected(Reason.LOAN_LIMIT_REACHED);
        }
        if (!copies.reserveOne(cmd.isbn())) {
            return new Result.Rejected(Reason.NO_COPY_AVAILABLE);
        }
        Loan loan = Loan.start(cmd.memberId(), cmd.isbn(), LocalDate.now(clock), policy.loanPeriod());
        loans.save(loan);
        return new Result.Borrowed(loan.id(), loan.dueDate());
    }
}
`),
        code(J`
// adapter/in/web/LoanController.java — DRIVING adapter: translates HTTP ⇄ use case
@RestController
@RequestMapping("/api/loans")
class LoanController {

    private final BorrowBookUseCase borrowBook;

    LoanController(BorrowBookUseCase borrowBook) { this.borrowBook = borrowBook; }

    @PostMapping
    ResponseEntity<?> borrow(@Valid @RequestBody BorrowRequest request) {
        var result = borrowBook.borrow(new BorrowBookUseCase.Command(
                new MemberId(request.memberId()), new Isbn(request.isbn())));

        return switch (result) {                                   // switch over a sealed type: exhaustiveness checked at compile time
            case BorrowBookUseCase.Result.Borrowed b ->
                    ResponseEntity.status(HttpStatus.CREATED).body(new LoanResponse(b.loanId().value(), b.dueDate()));
            case BorrowBookUseCase.Result.Rejected r ->
                    ResponseEntity.status(HttpStatus.CONFLICT)
                            .body(ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, r.reason().name()));  // lesson 34
        };
    }
}
`),
        code(J`
// adapter/out/persistence — DRIVEN adapter: the core says "LoanRepository", here it is translated to JPA
@Repository
class LoanRepositoryAdapter implements LoanRepository {

    private final SpringDataLoanRepository jpa;

    LoanRepositoryAdapter(SpringDataLoanRepository jpa) { this.jpa = jpa; }

    @Override public Loan save(Loan loan) {
        return toDomain(jpa.save(toEntity(loan)));           // MAP domain ⇄ JPA entity
    }
    @Override public List<Loan> findActiveByMember(MemberId id) {
        return jpa.findByMemberIdAndReturnedAtIsNull(id.value()).stream().map(this::toDomain).toList();
    }
    // toEntity / toDomain: kept out of the domain so the domain does not know @Entity
}
`),

        h('5. Testing: the biggest benefit'),
        p('Because the use case depends only on interfaces, you can replace the real adapters with <strong>in-memory fakes</strong> and test business rules in a few milliseconds, with no Spring and no Docker:'),
        code(J`
class BorrowBookServiceTest {

    InMemoryLoanRepository loans = new InMemoryLoanRepository();
    FakeCopyAvailability copies = new FakeCopyAvailability();
    FakeMemberDirectory members = new FakeMemberDirectory();
    Clock clock = Clock.fixed(Instant.parse("2026-03-01T00:00:00Z"), ZoneOffset.UTC);
    BorrowBookService service = new BorrowBookService(loans, copies, members, new LoanPolicy(5, Period.ofDays(14)), clock);

    @Test
    void rejectsWhenLoanLimitReached() {
        members.activate(MEMBER);
        copies.stock(ISBN, 10);
        for (int i = 0; i < 5; i++) loans.save(Loan.start(MEMBER, new Isbn("978000000000" + i), LocalDate.now(clock), Period.ofDays(14)));

        var result = service.borrow(new BorrowBookUseCase.Command(MEMBER, ISBN));

        assertThat(result).isEqualTo(new BorrowBookUseCase.Result.Rejected(BorrowBookUseCase.Reason.LOAN_LIMIT_REACHED));
    }
}
`),
        ul([
          '<strong>Test adapters separately:</strong> <code>LoanRepositoryAdapter</code> against a real PostgreSQL via Testcontainers (lessons 46, 60); <code>LoanController</code> with <code>@WebMvcTest</code> + a fake use case (lesson 59). Each test class tests exactly its own job.',
          '<strong>Fakes beat mocks for outbound ports:</strong> a real <code>InMemoryLoanRepository</code> actually stores and queries, so tests read like a description of the business, are not tied to call patterns (<code>verify(...)</code>), and do not break on refactoring.',
          'Note that <code>Clock</code> is injected to control time (lesson 22).',
        ]),

        h('6. Protecting boundaries with ArchUnit'),
        p('Just as Cockburn warns, "promising" to keep the architecture will be broken sooner or later. <strong>ArchUnit</strong> lets you write architecture rules as tests that run in CI. The current version I found is <strong>1.5.1</strong>; the artifact is <code>archunit-junit5</code> (and, per the 1.5.1 guide, there is a separate artifact for JUnit 6; choose the artifact that matches the JUnit in your project).'),
        code(J`
<dependency>
  <groupId>com.tngtech.archunit</groupId>
  <artifactId>archunit-junit5</artifactId>
  <version>1.5.1</version>
  <scope>test</scope>
</dependency>
`, { lang: 'xml' }),
        code(J`
@AnalyzeClasses(packages = "com.acme.library.lending")
class LendingArchitectureTest {

    // Pattern from the ArchUnit guide: layer checks
    @ArchTest
    static final ArchRule layers = layeredArchitecture()
            .consideringAllDependencies()
            .layer("Adapter").definedBy("..adapter..")
            .layer("Application").definedBy("..application..")
            .layer("Domain").definedBy("..domain..")
            .whereLayer("Adapter").mayNotBeAccessedByAnyLayer()
            .whereLayer("Application").mayOnlyBeAccessedByLayers("Adapter")
            .whereLayer("Domain").mayOnlyBeAccessedByLayers("Application", "Adapter");

    // The domain must be "clean": it must not know Spring, JPA, or adapters
    @ArchTest
    static final ArchRule domainIsPure = noClasses().that().resideInAPackage("..domain..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "org.springframework..", "jakarta.persistence..", "com.fasterxml..", "tools.jackson..", "..adapter..");
}
`),
        note('In the report I read, the <code>layeredArchitecture().consideringAllDependencies()</code> part and <code>@AnalyzeClasses</code> are verbatim from the ArchUnit guide. The <code>noClasses()…dependOnClassesThat()</code> rule, the <code>import static</code> lines (<code>Architectures</code>, <code>ArchRuleDefinition</code>), and the <code>onionArchitecture()</code> API I wrote from general knowledge, because the guide page was truncated at that point. Cross-check the "Architectures" section of the ArchUnit guide when you set this up, and remember that the Jackson 3 package name is <code>tools.jackson</code> (lesson 34).'),

        h('7. Costs and staying sane'),
        table(['Cost', 'Consequence', 'Mitigation'], [
          ['<strong>Mapping</strong> domain ⇄ entity ⇄ DTO', 'Many classes and boilerplate; easy to get bored', 'Use records; only split out JPA entities when the domain is complex enough; MapStruct or simple hand-written mapping'],
          ['<strong>More files/interfaces</strong>', 'Hard for newcomers to follow', 'Name things by business meaning; put a package-structure diagram in the README'],
          ['<strong>"A port for everything"</strong>', 'Over-engineering: interfaces with a single implementation that never changes', 'Only create ports where there is a <em>reason</em>: a technology boundary, a need to test, a chance of change'],
          ['<strong>Excessive purity</strong>', 'Banning every Spring annotation from the core, wasting effort for nothing', 'Team convention: <code>domain</code> is absolutely clean; <code>application</code> may use <code>@Service</code>/<code>@Transactional</code>'],
        ]),
        warn('<strong>Do not apply hexagonal to everything.</strong> A thin CRUD service (receive JSON, save to DB, return JSON) wrapped in domain/application/adapter only adds friction. Use it when: business rules are complex, changing an external technology is a real risk, or you need fast business tests. You can apply it <em>only to complex modules</em> (lending) and leave simple modules (catalog with basic read-write) layered: the architecture does not need to be uniform across the whole system.'),
      ],
      summary: [
        'Layering is a reasonable default, but when the business is complex, dependencies flow toward the DB, logic leaks, and business rules become hard to test.',
        'Hexagonal: ports (purpose-based APIs) + adapters (conversion for a specific technology); distinguish primary (driving) from secondary (driven). Clean: the Dependency Rule, dependencies only point inward.',
        'Package structure <code>domain</code> / <code>application</code> (inbound port, outbound ports, service) / <code>adapter</code>; use cases return sealed results; adapters map across the boundary.',
        'The biggest benefit: test business logic with in-memory fakes, fast and independent of the implementation; protect the architecture with ArchUnit.',
        'It has costs (mapping, number of files): use it only for the complex parts; do not create ports for everything.',
      ],
      exercises: [
        { title: 'Refactor to hexagonal', desc: 'Take the current Library book-borrowing feature (controller → service → repository) and move the lending module to a <code>domain</code> / <code>application</code> / <code>adapter</code> structure. Keep behavior unchanged: the old integration tests must still pass.', hint: 'Go step by step: create the outbound port first, put the JPA adapter behind it, and finally move the logic into the domain.' },
        { title: 'Test with fakes', desc: 'Write <code>InMemoryLoanRepository</code>, <code>FakeCopyAvailability</code>, <code>FakeMemberDirectory</code>, and at least 5 tests for <code>BorrowBookService</code> that run in under 100 ms in total, without starting Spring.', hint: 'Measure the time with JUnit; compare with a <code>@SpringBootTest</code> for the same scenario.' },
        { title: 'ArchUnit rules', desc: 'Add ArchUnit tests: the domain does not depend on Spring/JPA/adapters; adapters do not access each other; there are no cycles between packages. Deliberately break a rule to see the test go red.', hint: '<code>slices().matching("com.acme.library.(*)..").should().beFreeOfCycles()</code> is the pattern for cycles.' },
        { title: 'Add a second adapter', desc: 'Add a second driving adapter for the same use case: a CLI command or a Kafka listener that receives borrow requests. Prove that <em>the use case did not have to change</em>.', hint: 'If you have to change the use case, the boundary is leaking.' },
        { title: 'Is it worth it?', desc: 'Pick the catalog module (simple CRUD) and estimate: if you applied hexagonal, how many extra files/mapping classes would it add, and what testing benefits would you gain? Write the decision (a short ADR) and the reasons.', hint: 'ADR = Architecture Decision Record: context, decision, consequences.' },
      ],
      quiz: [
        { q: 'According to the Clean Architecture Dependency Rule, what is the direction of source code dependencies?', options: ['From the core outward (the domain knows the controller)', 'Only inward: outer circles know inner circles, inner circles do not know outer circles', 'Depends on the framework', 'Both directions'], answer: 1, explain: 'The inner circle is policy and must not know the mechanisms in the outer circles (not even class/function names).' },
        { q: 'Where should an outbound (secondary/driven) port such as <code>LoanRepository</code> live?', options: ['In the adapter package because it uses JPA', 'In the core (application), with the outer adapter implementing it; this way the dependency points inward', 'In the web package', 'In tests'], answer: 1, explain: 'Dependency inversion: the core defines what it needs, and the infrastructure satisfies it.' },
        { q: 'Why prefer in-memory fakes over mocks for outbound ports when testing use cases?', options: ['Fakes are faster than mocks', 'Fakes have real behavior so tests describe the business and do not break when call patterns are refactored; mocks are tied to call details', 'Mocks cannot be used with interfaces', 'There is no difference'], answer: 1, explain: 'Behavior-based tests are more durable than interaction-based tests.' },
        { q: 'When should you consider NOT using hexagonal?', options: ['When there are many complex business rules', 'For a thin CRUD service, where mapping layers only add friction without protecting any rule', 'When using Spring Boot', 'When there is a database'], answer: 1, explain: 'Architecture is a trade-off; only pay the cost where there is a benefit.' },
      ],
    },

    /* ───────────────────────── LESSON 71 ───────────────────────── */
    71: {
      time: '150 min', level: 'Expert',
      goals: [
        'Understand strategic DDD: ubiquitous language, bounded context, context map',
        'Understand tactical DDD: entity, value object, aggregate, domain service, repository, domain event',
        'Model the lending module: small aggregates, protected invariants, references between aggregates by ID',
        'Use Java 25 records for value objects; publish domain events from an aggregate with Spring Data',
        'Recognize the anemic model and know when DDD is not worth it',
      ],
      blocks: [
        h('1. What DDD is and when it is worth using'),
        p('<strong>Domain-Driven Design</strong> (Eric Evans, 2003) puts the focus of development on a <em>domain model</em> that deeply understands the processes and rules of the domain. According to Martin Fowler, DDD is "particularly suited to complex domains", where there is a lot of messy logic that needs organizing. The central idea is the <strong>Ubiquitous Language</strong>: the terms of the domain are brought directly into the software. The model is built and evolved <em>in code</em> throughout the product lifecycle, not drawn once on paper.'),
        table(['', 'Strategic DDD', 'Tactical DDD'], [
          ['Question', 'How do we split the system into parts? Who owns which model?', 'Within one part, which building blocks do we write the model with?'],
          ['Concepts', 'Ubiquitous Language, Bounded Context, Context Map, integration between contexts', 'Entity, Value Object, Aggregate, Domain Service, Repository, Domain Event, Factory'],
          ['Level of use', 'Useful for any system with many parts/many teams', 'Only worth it when the domain is truly complex'],
        ]),
        note('Fowler notes that the core ideas of DDD are conceptual and apply to any way of programming, especially the <em>strategic</em> ones (Bounded Context). Many teams take the tactical building blocks and skip the ubiquitous language and boundaries, which means skipping the most valuable part. Start from language and boundaries.'),

        h('2. Strategic: ubiquitous language and bounded context'),
        h3('Ubiquitous Language'),
        ul([
          'A shared, rigorous language between developers and domain experts, based on the domain model itself in the software. It must be rigorous because software cannot tolerate ambiguity.',
          'Using it when talking with domain experts is also a way of <em>testing the model</em>: if they find a term awkward, the model is wrong.',
          'Example: librarians say "<strong>lend</strong>" and "<strong>renew</strong>", not "create a record" or "update the date". The method name should be <code>loan.renew()</code>, not <code>loan.setDueDate(...)</code>.',
        ]),
        h3('Bounded Context'),
        p('In a large domain, different teams use different vocabulary, and the same word means different things. According to Fowler (quoting Evans), unifying the entire model of a large domain is not feasible or not cost-effective; DDD splits it into <strong>Bounded Contexts</strong>, each with its own unified model. Boundaries are usually determined by <em>human culture</em> (where the language changes).'),
        table(['Term', 'In the Catalog context (cataloguing)', 'In the Lending context', 'In the Members context'], [
          ['<strong>Book</strong>', 'A work: title, author, ISBN, description, genre', 'No "Book" here; only cares about <code>Copy</code> (a physical copy with a barcode, condition, available or on loan)', '—'],
          ['<strong>Member</strong>', '—', '<code>Borrower</code>: who, how many books they may borrow, whether they owe fines', '<code>Member</code>: profile, contact details, card type, expiry date'],
          ['<strong>Status</strong>', 'Published / out of print', 'Available / on loan / lost / damaged', 'Active / suspended / expired'],
        ]),
        ul([
          'The same real-world thing appears in several contexts <strong>with different models</strong>, with mappings between them. That is why you do <em>not</em> build one giant <code>Book</code> class used everywhere.',
          'A <strong>Context Map</strong> describes the relationships between contexts: who depends on whom, who is upstream/downstream. Fowler: drawing a map is usually worth the effort.',
          '<strong>Anti-Corruption Layer (ACL)</strong>: a translation layer at the edge of a context so that an outside model (for example, the isbn-service response) does not "pollute" your own model. This is exactly the outbound adapter (lesson 70).',
          'These contexts become <strong>modules</strong> in a modular monolith (lesson 72), and may become <strong>services</strong> later (lesson 73).',
        ]),

        h('3. Tactical: the building blocks'),
        h3('Value Object: immutable, compared by value'),
        p('According to Fowler: objects that are equal because their <em>attribute values</em> are equal (points, money, date ranges) are value objects; they <strong>should be immutable</strong> to avoid aliasing bugs; to change one, create a new object. Replace primitive types (a phone number as a <code>String</code>) with value objects for explicitness, type checking, and a home for validation. <strong>Java records</strong> make this nearly free:'),
        code(J`
public record Isbn(String value) {
    public Isbn {                                   // compact constructor: validate RIGHT when created (lesson 9)
        Objects.requireNonNull(value);
        String digits = value.replace("-", "");
        if (!digits.matches("\\d{13}") || !validChecksum(digits)) {
            throw new IllegalArgumentException("Invalid ISBN: " + value);
        }
        value = digits;                             // normalize
    }
    private static boolean validChecksum(String d) { /* ISBN-13 */ return true; }
}

public record LoanId(UUID value) {
    public static LoanId newId() { return new LoanId(UUID.randomUUID()); }
}
public record MemberId(UUID value) {}

public record Money(BigDecimal amount, Currency currency) {
    public Money {
        Objects.requireNonNull(amount); Objects.requireNonNull(currency);
        if (amount.scale() > currency.getDefaultFractionDigits()) throw new IllegalArgumentException("Wrong number of decimal places");
    }
    public Money plus(Money other) {
        if (!currency.equals(other.currency)) throw new IllegalArgumentException("Different currency");
        return new Money(amount.add(other.amount), currency);       // returns a NEW instance
    }
}
`),
        tip('The practical benefit: once an <code>Isbn</code> exists, <em>everywhere that receives an <code>Isbn</code> knows it is valid</em>. There is no more scattered <code>validateIsbn(String)</code>, and you cannot mix up the parameter order of <code>(String memberId, String isbn)</code> because the two are different types (<code>MemberId</code>, <code>Isbn</code>).'),
        h3('Entity and Aggregate'),
        ul([
          '<strong>Entity</strong>: has an <em>identity</em> that persists over time and across different representations; two loans are different even for the same member and the same book. (Fowler: this term is overused, "entity" is often understood as a DB table; here it means Evans\'s sense.)',
          '<strong>Aggregate</strong>: a cluster of domain objects treated as <em>one unit</em> (for example an order plus its line items). One member is the <strong>aggregate root</strong>; outside code only holds references to the root, and the root guarantees the integrity of the whole cluster. Load and save <em>the whole aggregate</em>.',
          'Fowler: <strong>"transactions should not cross aggregate boundaries"</strong>. Spring Data JDBC likewise says references between aggregates are <em>not</em> guaranteed to be immediately consistent, only eventually consistent.',
          'Spring Data recommends <strong>one Repository per aggregate root</strong>; in Spring Data JDBC, every entity reachable from the root belongs to that aggregate.',
          'An aggregate is not a collection: Fowler stresses it is a domain concept (an order, a medical visit), not a generic collection class.',
        ]),
        code(J`
// domain/Loan.java — AGGREGATE ROOT: protects its own invariants, behavior named in business language
public class Loan {

    public enum Status { ACTIVE, RETURNED }

    private final LoanId id;
    private final MemberId memberId;              // reference to another aggregate BY ID, does not hold the object
    private final Isbn isbn;
    private final LocalDate borrowedOn;
    private LocalDate dueDate;
    private int renewals;
    private Status status = Status.ACTIVE;
    private LocalDate returnedOn;

    private final List<Object> domainEvents = new ArrayList<>();

    private Loan(LoanId id, MemberId memberId, Isbn isbn, LocalDate borrowedOn, LocalDate dueDate) {
        this.id = id; this.memberId = memberId; this.isbn = isbn;
        this.borrowedOn = borrowedOn; this.dueDate = dueDate;
    }

    /** Factory: named in the ubiquitous language, records an event */
    public static Loan start(MemberId memberId, Isbn isbn, LocalDate today, Period period) {
        Loan loan = new Loan(LoanId.newId(), memberId, isbn, today, today.plus(period));
        loan.domainEvents.add(new BookBorrowed(loan.id, memberId, isbn, loan.dueDate));
        return loan;
    }

    public void renew(LocalDate today, Period extension) {
        if (status != Status.ACTIVE)          throw new IllegalStateException("The loan is already closed");
        if (today.isAfter(dueDate))           throw new IllegalStateException("Overdue, cannot renew");
        if (renewals >= 2)                    throw new IllegalStateException("At most 2 renewals");
        dueDate = dueDate.plus(extension);
        renewals++;
    }

    public void giveBack(LocalDate today) {
        if (status == Status.RETURNED) return;                      // idempotent
        status = Status.RETURNED; returnedOn = today;
        domainEvents.add(new BookReturned(id, memberId, isbn, today, today.isAfter(dueDate)));
    }

    public LoanId id() { return id; }
    public LocalDate dueDate() { return dueDate; }
    // NO setDueDate(..), setStatus(..): state only changes through behavior that enforces rules

    @DomainEvents
    Collection<Object> domainEvents() { return List.copyOf(domainEvents); }

    @AfterDomainEventPublication
    void clearDomainEvents() { domainEvents.clear(); }
}
`),
        warn('<strong>Keep aggregates small.</strong> The biggest temptation is to stuff everything into one "Member" aggregate containing lists of <code>Loan</code>, <code>Fine</code>, <code>Reservation</code>… and then lazy-load thousands of loans just to add one. Above, <code>Loan</code> is its own aggregate that references <code>MemberId</code> by ID. The rule "at most 5 loans" involves <em>multiple</em> <code>Loan</code>s, so it is not an invariant of any single aggregate: put it in <code>LoanPolicy</code> (a domain service) checked in the use case and <em>accept eventual consistency</em>, or lock at the data layer if you need it strict (lessons 41, 75).'),
        h3('Domain Service, Repository, Factory'),
        ul([
          '<strong>Domain Service</strong>: a business operation that does not belong to a single entity/value object (like <code>LoanPolicy.limitReached(loans)</code>). It holds no state; it is not an "<code>XService</code> class that contains everything".',
          '<strong>Application Service</strong> (use case, lesson 70) is thin: load the aggregate, call behavior, save, publish events. Evans (quoted by Fowler): keep the application layer thin, it contains <em>no</em> business rules, only orchestration.',
          '<strong>Repository</strong>: like a "collection" of aggregates of the same type; the core\'s outbound port (lesson 70).',
          '<strong>Factory</strong>: creates an aggregate in a valid state (<code>Loan.start(...)</code>).',
        ]),

        h('4. Domain events and Spring Data'),
        p('A domain event records <em>something that has happened</em> in the domain, and is named in the past tense: <code>BookBorrowed</code>, <code>BookReturned</code>. They are <strong>business events</strong> (not technical messages) and are how contexts/modules talk to each other without knowing each other (lessons 72, 74).'),
        code(J`
public record BookBorrowed(LoanId loanId, MemberId memberId, Isbn isbn, LocalDate dueDate) {}
public record BookReturned(LoanId loanId, MemberId memberId, Isbn isbn, LocalDate returnedOn, boolean late) {}
`),
        ul([
          'Spring Data supports aggregate roots publishing events: a method annotated with <code>@DomainEvents</code> returns a single event or a collection of events and <strong>must take no parameters</strong>; a method annotated with <code>@AfterDomainEventPublication</code> is called after all events have been published, typically to clear the list (as in <code>Loan</code> above).',
          '<strong>When are events published?</strong> According to the Spring Data Commons documentation, those methods are called when you call the repository\'s <code>save(…)</code>, <code>saveAll(…)</code>, <code>delete(…)</code>, <code>deleteAll(…)</code>, <code>deleteAllInBatch(…)</code>, <code>deleteInBatch(…)</code>. <strong><code>deleteById(…)</code> is not on the list</strong> because the implementation may just issue a delete statement without an instance.',
          'The documentation page says <em>nothing</em> further about timing relative to the transaction. If you need an event to run only <em>after commit</em>, use <code>@TransactionalEventListener</code> (or Spring Modulith, lesson 72, which also gives durability). I could not find official documentation on the domain events page that describes this precisely, so verify it with a test in your own configuration.',
          'Spring Data also has a utility class <code>AbstractAggregateRoot</code> (with a <code>registerEvent</code> method) to avoid writing this by hand; the documentation page I read <em>does not mention</em> it, so check the Javadoc of your version before relying on it.',
        ]),

        h('5. Domain model and JPA'),
        ul([
          '<strong>Option 1: separate</strong> <code>Loan</code> (pure domain) and <code>LoanJpaEntity</code> (adapter) + mapping (lesson 70). The domain is absolutely clean, in exchange for the cost of mapping.',
          '<strong>Option 2: pragmatic merge</strong>: <code>Loan</code> is both the domain class and the <code>@Entity</code>. Less code, but the domain knows JPA (default constructor, non-final fields, lazy proxies). Acceptable if the team agrees and the domain is not "led by the nose" by JPA (do not let the model be distorted just because of the ORM).',
          '<strong>Spring Data JDBC</strong> fits DDD more naturally than JPA: it treats everything reachable from the root as one aggregate, loads/saves the whole aggregate, and has no implicit lazy loading (though it currently saves by deleting and recreating the referenced entities, per the documentation).',
          'Whatever you choose: <strong>reference between aggregates by ID</strong>, one repository per aggregate root, transactions contained within one aggregate.',
        ]),

        h('6. The anemic model: signs and consequences'),
        code(J`
// ANEMIC: the "domain" class is just a bag of getters/setters, all logic is in the service
@Entity class Loan { LocalDate dueDate; int renewals; String status; /* getters, setters */ }

@Service class LoanService {
    void renew(Long id) {
        Loan l = repo.findById(id).orElseThrow();
        if (!"ACTIVE".equals(l.getStatus())) throw new IllegalStateException();
        if (l.getRenewals() >= 2) throw new IllegalStateException();
        l.setDueDate(l.getDueDate().plusDays(14));
        l.setRenewals(l.getRenewals() + 1);
        repo.save(l);
    }
}
// Any code can call l.setStatus("RETURNED") or setRenewals(-5): the rules are not protected.
`, { lang: 'java', title: 'Anti-pattern (compare with Loan in section 3)' }),
        ul([
          'Fowler calls this the <strong>Anemic Domain Model</strong>, an anti-pattern: domain objects have domain names and rich relationships, but <em>almost no behavior</em>; all the logic is in services. You pay all the costs of a domain model (especially O/R mapping) without getting the benefits: it is really a Transaction Script.',
          'Fowler also notes (to be fair) that a domain model is not always the best tool, and <strong>Transaction Script is a valid choice</strong> for simple logic. The problem is <em>pretending</em> to have a domain model without behavior.',
          'His heuristic: the more behavior lives in services, the more easily you lose the benefits of a domain model.',
        ]),

        h('7. Do not overdo DDD'),
        table(['Sign you are overdoing it', 'What to do'], [
          ['A CRUD-only module (catalog add/edit/delete books) wrapped in aggregates, factories, domain services, domain events', 'Use Transaction Script + a Spring Data repository: simple and correct'],
          ['One huge aggregate containing half the system', 'Split it into small ones, reference by ID; eventual consistency between aggregates'],
          ['Language in code differs from the business language people speak (code: "record", "entry"; business: "loan")', 'Rename according to the ubiquitous language, ask the domain experts'],
          ['Drawing bounded contexts along technical layers (UI/Service/DB contexts)', 'Boundaries follow <em>business capabilities</em> and language, not technology'],
          ['Applying every tactical block to every context', 'Use them only for complex core contexts; supporting contexts can be simple'],
        ]),
        note('Library is a learning example, and its domain is <strong>not really complex</strong>; we use DDD here to learn how to do it. In a real project, ask yourself: does this domain have enough complex, changing rules to justify the cost? If it only stores and displays data, the answer is usually no.'),
      ],
      summary: [
        'DDD is most worthwhile in its strategic part: the ubiquitous language and bounded contexts (each context has its own model; the same concept can differ between contexts); the tactical parts are only worth it when the domain is complex.',
        'Value object (record, immutable, validated at creation), entity (has identity), aggregate (a cluster whose root protects invariants), domain service, repository (one per root), domain event (named in the past tense).',
        'Keep aggregates small; reference other aggregates by ID; transactions do not cross aggregates; eventual consistency between them.',
        'Spring Data: <code>@DomainEvents</code> + <code>@AfterDomainEventPublication</code> on <code>save/saveAll/delete/…</code> (not <code>deleteById</code>).',
        'Avoid the anemic model (a bag of getters/setters + a bloated service); but do not force DDD onto simple CRUD.',
      ],
      exercises: [
        { title: 'Context map for Library', desc: 'With teammates (or by role-playing), list the library\'s business terms and divide them into bounded contexts (for example Catalog, Lending, Members, Notifications, Fines). For each ambiguous word ("Book", "Member", "Status"), write its meaning in each context. Draw the context map: who is upstream, who is downstream.', hint: 'Boundaries follow language and business capability, not DB tables.' },
        { title: 'Value objects', desc: 'Replace every <code>String isbn</code>, <code>Long memberId</code>, <code>BigDecimal fine</code> in the lending module with validated value objects (records). Write tests for the invalid cases.', hint: 'After the replacement, the compiler will point out every place where parameters were mixed up.' },
        { title: 'The Loan aggregate', desc: 'Write <code>Loan</code> as in section 3 with <code>start</code>, <code>renew</code>, <code>giveBack</code>; no public setters. Write unit tests for each rule (overdue, more than 2 renewals, returning twice).', hint: 'The tests do not need Spring; if they do, a rule is in the wrong place.' },
        { title: 'Publish and capture domain events', desc: 'Make <code>Loan</code> publish <code>BookBorrowed</code>/<code>BookReturned</code> via <code>@DomainEvents</code>. Write an integration test: <code>save</code> publishes events, but <code>deleteById</code> does not. Record your observations about when events are published relative to commit.', hint: 'Use Spring Test\'s <code>@RecordApplicationEvents</code> to capture events.' },
        { title: 'Find and fix an anemic model', desc: 'Find a class in the old Library code that only has getters/setters while a service holds all the logic. Move the rules into the domain class (behavior named in the ubiquitous language) and remove unneeded setters. Note which tests became simpler.', hint: 'Start with the <code>if</code> statements in the service that only read the state of exactly one entity.' },
      ],
      quiz: [
        { q: 'Why does <code>Loan</code> hold a <code>MemberId</code> instead of a <code>Member</code> object?', options: ['To save memory', 'An aggregate references other aggregates by ID to keep boundaries small, avoid loading the whole graph, and avoid transactions that span aggregates', 'JPA requires it', 'Because Member is a value object'], answer: 1, explain: 'Keep aggregates small; relationships between aggregates are eventually consistent.' },
        { q: 'How does a value object differ from an entity?', options: ['A value object always has an ID', 'Value objects are equal when their attribute values are equal and should be immutable; an entity has an identity that persists over time', 'No difference', 'An entity is always a record'], answer: 1, explain: 'Two Isbns with the same value are the same; two different loans remain different even with identical content.' },
        { q: 'Which Spring Data repository method does NOT trigger <code>@DomainEvents</code> according to the documentation?', options: ['save', 'saveAll', 'delete', 'deleteById'], answer: 3, explain: 'deleteById does not receive an aggregate instance; the documentation explicitly lists the methods that trigger it.' },
        { q: 'What is the clearest sign of an anemic model?', options: ['Using records', 'Domain classes only have getters/setters, and all rules are in the service', 'Having too many tests', 'Using Spring Data'], answer: 1, explain: 'You pay the cost of a domain model without the benefit: it is really a Transaction Script.' },
      ],
    },

    /* ───────────────────────── LESSON 72 ───────────────────────── */
    72: {
      time: '170 min', level: 'Expert',
      goals: [
        'Understand the modular monolith and why it is often a better starting point than microservices',
        'Structure an application into application modules with Spring Modulith and verify boundaries with tests',
        'Communicate between modules with events: @ApplicationModuleListener, the Event Publication Registry',
        'Test each module (@ApplicationModuleTest, Scenario) and generate documentation from code (Documenter)',
        'Know the limits of "externalization" compared with a real Outbox, and how to prepare to split a module into a service',
      ],
      blocks: [
        h('1. The modular monolith'),
        p('A <strong>modular monolith</strong> is an application deployed as a single unit but internally divided into <em>modules with clear boundaries</em> (each module is a bounded context, lesson 71), communicating through public APIs and events and not poking into each other\'s internals. It gives you most of the design benefits of microservices without paying the "tax" of distributed operations.'),
        table(['', '"Spaghetti" monolith', 'Modular monolith', 'Microservices'], [
          ['Deployment', 'A single unit', 'A single unit', 'Many services'],
          ['Boundaries', 'None / nobody enforces them', 'Modules, <strong>automatically verified</strong>', 'The network, separate processes'],
          ['Calls between parts', 'Arbitrary calls', 'Function calls (module API) + in-process events', 'Network calls (can fail, slow)'],
          ['Transactions', 'One ACID transaction', 'One ACID transaction (or eventual consistency by design)', 'No cross-service ACID (Saga, lesson 74)'],
          ['Operations', 'Simple', 'Simple', 'Complex (K8s, tracing, discovery…)'],
          ['Ability to split later', 'Very hard', 'Much easier', '—'],
        ]),
        note('Fowler ("Monolith First", 2015): almost all successful microservice stories started with a monolith that was later split; systems built as microservices from scratch have almost always run into trouble. The main reasons: microservices have a high management cost (the "MicroservicePremium") that is only worth it for complex systems, and they need <em>stable boundaries</em> that even good architects find hard to guess right at the start. He notes this is not a unanimous opinion (some argue that starting with microservices builds a working rhythm and small independent teams, especially when replacing a legacy system), and the evidence is still thin. He also reminds us: you cannot assume any given system can be split; successful cases needed good modular design from the very beginning.'),

        h('2. Spring Modulith'),
        p('<strong>Spring Modulith</strong> is an opinionated toolkit for building domain-oriented modular applications with Spring Boot: it identifies modules by package, <em>verifies</em> boundaries, tests individual modules, communicates through durable events, and generates documentation.'),
        warn('<strong>Version:</strong> the reference documentation I read shows <strong>Spring Modulith 2.2.0</strong> as the current stable release. The compatibility matrix in the documentation is outdated (the newest row says 2.0 is built against Spring Boot 4.0), so the <strong>2.x line is the generation for Spring Boot 4</strong> while 1.x is for Boot 3.x; the documentation <em>does not state</em> the exact Boot version for 2.2.0 or the minimum Java version. Use the BOM and let Maven report conflicts.'),
        code(J`
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.modulith</groupId>
      <artifactId>spring-modulith-bom</artifactId>
      <version>2.2.0</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>

<dependencies>
  <dependency>   <!-- core: API, module model -->
    <groupId>org.springframework.modulith</groupId>
    <artifactId>spring-modulith-starter-core</artifactId>
  </dependency>
  <dependency>   <!-- durable events stored in the DB via JPA (there are also starter-jdbc, -mongodb, -neo4j) -->
    <groupId>org.springframework.modulith</groupId>
    <artifactId>spring-modulith-starter-jpa</artifactId>
  </dependency>
  <dependency>   <!-- module testing + Documenter -->
    <groupId>org.springframework.modulith</groupId>
    <artifactId>spring-modulith-starter-test</artifactId>
    <scope>test</scope>
  </dependency>
</dependencies>
`, { lang: 'xml' }),

        h('3. Application modules by package convention'),
        ul([
          'The <strong>main package</strong> is the package containing the <code>@SpringBootApplication</code> class. <strong>Each direct sub-package</strong> of the main package is an application module (by default, <code>spring.modulith.detection-strategy=direct-subpackages</code>).',
          '<strong>The root package of a module is its API:</strong> public types here are the public API; package-private types are hidden. Sub-packages (for example <code>lending.internal</code>) are <em>internal</em> and must not be referenced by other modules.',
          'The Java compiler cannot prevent referencing a public class in <code>internal</code>; the <strong>verification step</strong> (section 4) does that.',
        ]),
        code(J`
com.acme.library                       (LibraryApplication.java, @SpringBootApplication)
├── catalog                            module "catalog"   — API: BookCatalog, BookSummary
│   └── internal                       (BookEntity, BookRepository, ...)
├── members                            module "members"   — API: MemberDirectory, MemberStatus
│   └── internal
├── lending                            module "lending"   — API: BorrowBookUseCase, BookBorrowed, BookReturned
│   ├── internal
│   └── package-info.java              (declares allowedDependencies)
└── notification                       module "notification" — only listens to events, almost no API
    └── internal
`, { lang: 'text' }),
        code(J`
// lending/package-info.java: only allow lending to use the API of catalog and members
@org.springframework.modulith.ApplicationModule(allowedDependencies = { "catalog", "members" })
package com.acme.library.lending;
`),
        table(['<code>allowedDependencies</code> syntax', 'Meaning'], [
          ['<code>"order"</code>', 'Allows the root package (API) of the <code>order</code> module'],
          ['<code>"order :: spi"</code>', 'Only allows the <code>spi</code> <em>named interface</em> of order'],
          ['<code>"order :: *"</code>', 'All declared named interfaces, but not including the root package'],
          ['<code>"order :: **"</code>', 'Everything the module exposes'],
        ]),
        ul([
          '<strong>Named interface</strong>: <code>@NamedInterface("spi")</code> on the <code>package-info.java</code> of a sub-package exposes that package to other modules (by default, without <code>allowedDependencies</code>, both the root package and the <code>spi</code> package are accessible).',
          '<strong><code>@ApplicationModule(type = Type.OPEN)</code></strong>: opens up the internals; the documentation says it is mainly for legacy code that is gradually moving to the recommended structure.',
          'You can exclude packages from the model: <code>ApplicationModules.of(Application.class, JavaClass.Predicates.resideInAPackage("com.example.db"))</code>. There are <strong>nested modules</strong> (since 1.3) by putting <code>@ApplicationModule</code> on a sub-package.',
        ]),

        h('4. Verification and documentation'),
        code(J`
class ModularityTests {

    static ApplicationModules modules = ApplicationModules.of(LibraryApplication.class);

    @Test
    void verifiesModularStructure() {
        modules.verify();                                   // throws if there is a violation
    }

    @Test
    void printModules() {
        modules.forEach(System.out::println);               // prints the model: "+" = exposed bean, "o" = internal
    }

    @Test
    void writeDocumentation() {
        new Documenter(modules)
            .writeModulesAsPlantUml()                       // C4 diagram of all modules
            .writeIndividualModulesAsPlantUml();            // each module + its direct dependencies
    }
}
`),
        p('<code>verify()</code> applies the rules the documentation lists:'),
        ol([
          '<strong>No cycles</strong> at the module level (the dependency graph must be a DAG).',
          '<strong>Other modules are accessed only through the API package</strong>: references into an internal package are rejected.',
          '<strong>(Optional) only explicitly declared dependencies</strong> via <code>allowedDependencies</code>.',
        ]),
        ul([
          'If the jMolecules ArchUnit library is present, its DDD/architecture rules are activated automatically; you can add hexagonal checks via <code>VerificationOptions</code> + <code>JMoleculesArchitectureRules</code>.',
          'Filtering violations: <code>modules.detectViolations().filter(...).throwIfPresent()</code>.',
          '<code>Documenter.writeModuleCanvases()</code> generates a <em>canvas</em> for each module: the root package, beans by stereotype, aggregate roots, events published and listened to, configuration properties (needs <code>spring-modulith-apt</code> for Javadoc, <code>spring-boot-configuration-processor</code> for properties). Output goes to the <code>spring-modulith-docs</code> folder inside the build directory.',
          'Runtime verification (<code>spring.modulith.runtime.verification-enabled=true</code>) is off by default and requires <code>spring-modulith-runtime</code>; a verification test in CI is enough for most cases.',
        ]),
        tip('Put <code>ModularityTests.verifiesModularStructure()</code> in CI (lesson 66): boundaries are kept <em>automatically</em> by a test, in the spirit of what Cockburn said in lesson 70, instead of relying on promises.'),

        h('5. Communicating between modules with events'),
        p('When module A needs to tell B something without wanting to know who B is (loan finished → send a notification, update statistics), <strong>publish an event</strong>. According to the documentation, this keeps the originating module from needing to know every interested party and makes module integration testing easier.'),
        code(J`
// lending (publishes): the event lives in lending's API package
public record BookBorrowed(LoanId loanId, MemberId memberId, Isbn isbn, LocalDate dueDate) {}

@Service
class BorrowBookService implements BorrowBookUseCase {
    private final ApplicationEventPublisher events;
    // ...
    @Transactional
    public Result borrow(Command cmd) {
        // ... business logic as in lessons 70/71
        events.publishEvent(new BookBorrowed(loan.id(), cmd.memberId(), cmd.isbn(), loan.dueDate()));
        return new Result.Borrowed(loan.id(), loan.dueDate());
    }
}

// notification (listens): the notification module only depends on lending's event type
@Component
class LoanNotifications {

    @ApplicationModuleListener
    void on(BookBorrowed event) {
        // send a due-date reminder email...
    }
}
`),
        p('<code>@ApplicationModuleListener</code> is shorthand for the combination that the documentation spells out:'),
        code(J`
@Async
@Transactional(propagation = Propagation.REQUIRES_NEW)
@TransactionalEventListener
void on(BookBorrowed event) { /* … */ }
`),
        ul([
          'By default, event publication is <strong>synchronous</strong> within the publisher\'s own transaction. <code>@ApplicationModuleListener</code> runs <strong>asynchronously, after the original transaction commits, in its own transaction</strong>: a failure in the listener does <em>not</em> break the book borrowing.',
          'The consequence: <strong>eventual consistency</strong>. Right after <code>borrow()</code> returns, the email may not have been sent yet. UI/test design must accept this (use <code>Scenario</code>, section 6).',
        ]),
        h3('Event Publication Registry: durability for events'),
        p('The problem with plain <code>@TransactionalEventListener</code> + <code>@Async</code>: if the application crashes after commit but before the listener finishes, the event is <strong>lost</strong>. The <strong>Event Publication Registry</strong> solves this:'),
        ul([
          'When an event is published, the registry writes <em>one record for each transactional listener that will receive it</em>, <strong>within the same business transaction</strong> (so there can be no event without the data, or vice versa).',
          'The listener is wrapped by an aspect: on success the record is marked <em>completed</em>; on failure the record remains so it can be <strong>retried</strong>.',
          'Each record stores: the JSON-serialized event, listener ID, event type, publication date, completion date, status, number of attempts, and most recent resubmission date. The table is <code>EVENT_PUBLICATION</code> (lowercase on PostgreSQL).',
          'The table is created automatically by the JDBC version unless <code>spring.modulith.events.jdbc.schema-initialization.enabled=false</code>; it backs off if the table already exists (Flyway/Liquibase, lesson 45): <strong>in a project with Flyway, create the table with a migration</strong> using the schema in the documentation appendix.',
        ]),
        code(J`
-- PostgreSQL schema per the Spring Modulith 2.2.0 documentation (check against the documentation appendix before using)
CREATE TABLE IF NOT EXISTS event_publication
(
  id UUID NOT NULL,
  listener_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  serialized_event TEXT NOT NULL,
  publication_date TIMESTAMP WITH TIME ZONE NOT NULL,
  completion_date TIMESTAMP WITH TIME ZONE,
  status TEXT,
  completion_attempts INT,
  last_resubmission_date TIMESTAMP WITH TIME ZONE,
  PRIMARY KEY (id)
);
`, { lang: 'sql' }),
        table(['Problem / feature', 'How it is handled (per the documentation)'], [
          ['Record lifecycle (since 2.0)', 'Statuses: <code>PUBLISHED</code>, <code>PROCESSING</code>, <code>COMPLETED</code>, <code>FAILED</code>, <code>RESUBMITTED</code>; <code>ABANDONED</code> (since 2.2)'],
          ['Resubmitting incomplete records', 'The <code>IncompleteEventPublications</code> / <code>FailedEventPublications</code> beans (<code>resubmit(ResubmissionOptions)</code> with batch size, minimum age, filter)'],
          ['Resubmitting on restart', '<code>spring.modulith.events.republish-outstanding-events-on-restart</code> (default <code>false</code>; <strong>not recommended with multiple instances</strong>, because the instances compete to resubmit)'],
          ['Monitoring stuck records', 'Staleness Monitor: <code>spring.modulith.events.staleness.*</code> (default 0 means it does not run); <code>AbandonPolicy</code>; <code>spring.modulith.events.resubmission.abandon-after-attempts</code> (default <code>-1</code>)'],
          ['Cleaning up completed records', '<code>spring.modulith.events.completion-mode</code>: <code>update</code> (default, records <em>accumulate</em> so they must be cleaned periodically with <code>CompletedEventPublications</code>), <code>delete</code>, <code>archive</code> (move to an archive table)'],
        ]),
        warn('<strong>At-least-once delivery:</strong> a record is only marked complete <em>after</em> the listener succeeds. If the listener succeeds but the application crashes before marking, or you resubmit, the listener will run <strong>again</strong>. Listeners must be <strong>idempotent</strong> (lesson 74). With the default <code>update</code> records, remember to have a cleanup job so the table does not grow without bound.'),

        h('6. Testing modules'),
        code(J`
// Placed in the lending module's package (or a sub-package)
@ApplicationModuleTest                                   // starts only the lending module (STANDALONE by default)
class LendingModuleTests {

    @MockitoBean CopyAvailability copies;                // other modules: mock instead of pulling in the whole module
    @MockitoBean MemberDirectory members;

    @Test
    void borrowingPublishesBookBorrowed(Scenario scenario, BorrowBookUseCase borrowBook) {
        when(members.statusOf(MEMBER)).thenReturn(MemberStatus.ACTIVE);
        when(copies.reserveOne(ISBN)).thenReturn(true);

        scenario.stimulate(() -> borrowBook.borrow(new BorrowBookUseCase.Command(MEMBER, ISBN)))
                .andWaitForEventOfType(BookBorrowed.class)
                .matching(e -> e.memberId().equals(MEMBER))
                .toArriveAndVerify(e -> assertThat(e.isbn()).isEqualTo(ISBN));
    }
}
`),
        table(['Bootstrap mode', 'What runs'], [
          ['<code>STANDALONE</code> (default)', 'Only the current module'],
          ['<code>DIRECT_DEPENDENCIES</code>', 'The module + the modules it directly depends on'],
          ['<code>ALL_DEPENDENCIES</code>', 'The module + its whole dependency tree'],
        ]),
        ul([
          'The documentation recommends <strong>mocking beans of other modules with <code>@MockitoBean</code></strong> instead of widening the scope; if you have to mock too many beans of other modules, that is a sign of <em>high coupling</em> and you should replace it with domain events.',
          '<code>Scenario</code> is declared as a parameter of the test method. Stimulate with <code>scenario.publish(event)</code> or <code>scenario.stimulate(() -> ...)</code>; wait with <code>andWaitForEventOfType(...)</code> or <code>andWaitForStateChange(...)</code>. It uses Awaitility underneath. Each stimulus runs in a <em>new transaction</em> and is <strong>not rolled back</strong>, so clean up data with <code>.andCleanup(...)</code>.',
          '<code>PublishedEvents</code>/<code>AssertablePublishedEvents</code> can be injected into tests to assert that events were published.',
          '<strong>Change-aware test execution</strong> (since 1.3, <code>spring-modulith-junit</code>): only runs tests of modules affected by a change; enable it in CI to shorten build time.',
        ]),

        h('7. Publishing events externally (externalization) and the Outbox'),
        p('When an event needs to leave the application (to Kafka, RabbitMQ…), Modulith has <strong>event externalization</strong>: mark the event type with <code>@Externalized</code> and add the broker artifact.'),
        code(J`
@Externalized("library.loans::#{#this.loanId().value()}")      // $target::$key — both can be SpEL
public record BookBorrowed(LoanId loanId, MemberId memberId, Isbn isbn, LocalDate dueDate) {}
`),
        table(['Artifact', 'Broker', 'Notes'], [
          ['<code>spring-modulith-events-kafka</code>', 'Kafka', 'The routing key is used as the topic name and the message key'],
          ['<code>spring-modulith-events-amqp</code>', 'AMQP (RabbitMQ)', 'The routing key is used as the AMQP routing key; requires Spring Rabbit declarations'],
          ['<code>spring-modulith-events-jms</code>', 'JMS', 'Routing keys are not supported'],
          ['<code>spring-modulith-events-messaging</code>', 'Spring Messaging <code>MessageChannel</code>', 'The destination is resolved by bean name'],
        ]),
        ul([
          'By default only event types that are within Boot\'s auto-configuration packages <em>and</em> annotated with <code>@Externalized</code> are externalized. The default target is the application-local type name (<code>com.acme.app.sample.SampleEvent</code> → <code>sample.SampleEvent</code>).',
          'It can be configured with an <code>EventExternalizationConfiguration.externalizing()...</code> bean (selecting types, mapping, headers, keys).',
          '<code>spring.modulith.events.externalization.serialize-externalization=true</code> sends events one at a time to avoid reordering on resubmission.',
          'The documentation <strong>does not list SNS/SQS</strong> among the four supported brokers in 2.2.0.',
        ]),
        warn('<strong>This is not a true Outbox yet.</strong> The documentation itself admits it: the default approach (externalization is a transactional listener, protected by the Event Publication Registry) is a pragmatic, simple solution but "lacks important features that developers expect from a real outbox implementation". Since Modulith 2.1, you can delegate to <strong>Namastack Outbox</strong> (relational DBs only) or <strong>JobRunr</strong> using <code>spring-modulith-starter-namastack</code>/<code>-jobrunr</code> and <code>spring.modulith.events.externalization.mode=outbox</code>. Lesson 74 explains the Outbox, the relay, and why consumers still must be idempotent.'),

        h('8. Observability and operations'),
        ul([
          '<code>spring-modulith-starter-insight</code> (runtime) includes actuator and observability: the <code>/actuator/modulith</code> endpoint lists modules, base packages, and dependencies (types <code>DEFAULT</code>, <code>USES_COMPONENT</code>, <code>EVENT_LISTENER</code>).',
          '<code>spring-modulith-observability-core</code> creates <strong>Micrometer spans</strong> for calls into module APIs (tags <code>module.identifier</code>, <code>module.name</code>, <code>module.invocation-type</code>, <code>module.method</code>) and the metric <code>module.events.published</code>; it needs a tracing backend as in lessons 61–62.',
          '<code>spring-modulith-moments</code> publishes time-based events (<code>DayHasPassed</code>, <code>HourHasPassed</code>…) so you can schedule business logic without scattered cron jobs; there is a <code>TimeMachine</code> for tests.',
        ]),

        h('9. From modular monolith to microservices'),
        note('The Spring Modulith documentation I read has <em>no</em> section on when to choose modulith vs. microservices, or how to split a module into a service. The part below is general experience (for reference), combined with Fowler\'s "Monolith First", not an official Spring recommendation.'),
        ul([
          '<strong>Split when there is a real reason:</strong> you need to scale one part independently because its load is very different; a team needs its own release cadence; you need different technology or fault isolation; the boundary has proven stable over time.',
          '<strong>A module is easy to split when:</strong> it communicates with other modules mainly via <em>events</em> (no direct function calls), has its own data (its own tables/schema, no joins across modules), and has a small, stable module API. These are exactly what <code>verify()</code> + <code>allowedDependencies</code> + events force you to do from the start.',
          '<strong>Prepare from now:</strong> one schema per module (or at least a separate table prefix, no foreign keys across modules), reference other modules by ID, synchronize through events, avoid transactions that span modules.',
          '<strong>When splitting:</strong> replace function calls with HTTP calls (lesson 73), in-process events with events via a broker (<code>@Externalized</code> or a real Outbox, lesson 74), and accept eventual consistency.',
        ]),
      ],
      summary: [
        'Modular monolith: one deployment unit, many modules with automatically verified boundaries; often a better starting point than microservices (Fowler: Monolith First, with counterarguments).',
        'Spring Modulith (2.x for Boot 4): module = direct sub-package; the root package is the API, <code>internal</code> is internal; <code>allowedDependencies</code>, <code>@NamedInterface</code>; <code>ApplicationModules.verify()</code> catches cycles and internal access.',
        'Events between modules: <code>@ApplicationModuleListener</code> (async, after commit, own transaction); the Event Publication Registry stores records in the same transaction and retries on failure; at-least-once so listeners must be idempotent; records need cleaning up.',
        'Testing: <code>@ApplicationModuleTest</code> + <code>Scenario</code>, mock other modules; <code>Documenter</code> generates diagrams/canvases; observe through actuator and spans.',
        'Default <code>@Externalized</code> is not a real outbox (the documentation says so itself); a real outbox via Namastack/JobRunr since 2.1; prepare for splitting out services with separate data, events, and a small API.',
      ],
      exercises: [
        { title: 'Split Library into modules', desc: 'Add <code>spring-modulith-starter-core</code> and split Library into four modules <code>catalog</code>, <code>members</code>, <code>lending</code>, <code>notification</code> following the package structure in section 3. Write <code>ModularityTests.verify()</code> and fix every violation (usually direct access to another module\'s repository).', hint: 'Print the model with <code>modules.forEach(System.out::println)</code> to see which beans are exposed and which are internal.' },
        { title: 'Break it to see red', desc: 'Deliberately make <code>notification</code> import a class in <code>lending.internal</code>, then create a catalog ⇄ lending cycle. Run <code>verify()</code> and record the error messages. Add <code>allowedDependencies</code> to lending and prove that a dependency outside the list is blocked.', hint: 'Keep this test in CI to lock the boundaries.' },
        { title: 'From function calls to events', desc: 'Currently lending calls <code>NotificationService</code> directly. Change it to publish <code>BookBorrowed</code> and let notification listen with <code>@ApplicationModuleListener</code>. Use <code>@ApplicationModuleTest</code> + <code>Scenario</code> to verify the event arrives.', hint: 'Notification now depends on lending\'s event type, and no longer the other way around.' },
        { title: 'Event durability', desc: 'Enable the registry with JPA; create the <code>event_publication</code> table with Flyway. Make a listener throw an error, observe the record remaining with a failed status, then fix the listener and resubmit with <code>IncompleteEventPublications</code>. Try all of <code>completion-mode</code> <code>update</code>, <code>delete</code>, <code>archive</code> and record the differences.', hint: 'Make the listener succeed but simulate a crash before marking, to see the same event run twice.' },
        { title: 'Generate documentation and measure', desc: 'Use <code>Documenter</code> to generate the C4 diagram and canvases; commit them to <code>docs/</code>. Add <code>spring-modulith-starter-insight</code> and look at <code>/actuator/modulith</code> and the per-module spans in Zipkin/Tempo (lessons 61–62).', hint: 'The generated PlantUML is text: render it with a plugin or plantuml.com (do not send sensitive code to an external service).' },
      ],
      quiz: [
        { q: 'Under Spring Modulith\'s default convention, what is an application module?', options: ['Each @Service class', 'Each direct sub-package of the package containing @SpringBootApplication', 'Each Maven file', 'Each bean'], answer: 1, explain: 'The root package of a module is its API; its sub-packages are internal.' },
        { q: 'How does <code>@ApplicationModuleListener</code> differ from a regular <code>@EventListener</code>?', options: ['No difference', 'It runs asynchronously after the original transaction commits, in its own transaction, and is protected by the registry for retries', 'It only runs in tests', 'It only works with Kafka'], answer: 1, explain: 'It is the combination of @Async + @Transactional(REQUIRES_NEW) + @TransactionalEventListener, with a record in the Event Publication Registry.' },
        { q: 'Why must listeners be idempotent when using the Event Publication Registry?', options: ['To be faster', 'Because delivery is at-least-once: a crash or resubmission can run the listener again even if it succeeded last time', 'Because Spring requires it', 'Idempotency is not needed'], answer: 1, explain: 'A record is only marked complete after the listener succeeds; the gap in between makes duplicates likely.' },
        { q: 'What does the Spring Modulith documentation say about the default externalization approach compared with a real Outbox?', options: ['They are identical', 'It is a pragmatic, simple solution but lacks important features of a real outbox; since 2.1 you can delegate to Namastack Outbox or JobRunr', 'It is better than an outbox', 'They are unrelated'], answer: 1, explain: 'The documentation itself admits the limitations and provides an outbox mode.' },
      ],
    },

  });
})();

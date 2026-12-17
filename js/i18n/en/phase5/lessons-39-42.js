(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 39 ───────────────────────── */
    39: {
      time: '140 min', level: 'Intermediate',
      goals: [
        'Understand how ORM, JPA and Hibernate differ; configure Spring Data JPA with PostgreSQL',
        'Write entities correctly (constructor, equals/hashCode, @Version, enums, time types) and know the entity lifecycle',
        'Use JpaRepository: query methods, @Query, @Modifying, pagination, projections',
        'Understand dirty checking, the persistence context and the Hibernate 7 / Spring Data JPA 4 changes you need to know about',
      ],
      blocks: [
        h('1. JPA, Hibernate and Spring Data JPA'),
        table(['Layer', 'What it is', 'You use it to'], [
          ['<strong>JPA</strong> (Jakarta Persistence 3.2)', 'The standard specification: annotations (<code>@Entity</code>…), <code>EntityManager</code>, JPQL', 'Declare the object ⇄ table mapping'],
          ['<strong>Hibernate ORM 7.x</strong>', 'The most popular JPA implementation (Boot 4 ships with it)', 'Generate SQL, manage the persistence context, lazy loading'],
          ['<strong>Spring Data JPA 4.x</strong>', 'A convenience layer on top: you just declare repository interfaces', 'Write CRUD, queries and pagination with almost no code'],
        ]),
        p('<strong>ORM</strong> (Object-Relational Mapping) lets you work with Java objects instead of writing SQL for every ordinary read/write. It is convenient, but it does <em>not replace</em> understanding SQL: you learned the fundamentals in lesson 26 and you still need them to diagnose performance (lesson 40) and write reports (lesson 43).'),
        warn('Boot 4 / Hibernate 7 requires <strong>Jakarta Persistence 3.2</strong> and Java 17+. Many old articles use <code>javax.persistence.*</code> (removed long ago) or Hibernate 5/6 APIs. When searching, check the version of the article.'),

        h('2. Project configuration'),
        code(J`
<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-jpa</artifactId>
  </dependency>
  <dependency>
    <groupId>org.postgresql</groupId>
    <artifactId>postgresql</artifactId>
    <scope>runtime</scope>                      <!-- the driver is only needed at runtime (lesson 24) -->
  </dependency>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-jpa-test</artifactId>     <!-- Boot 4: per-technology test starter -->
    <scope>test</scope>
  </dependency>
</dependencies>
`, { lang: 'xml' }),
        code(J`
spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/library
    username: library
    password: §{DB_PASSWORD:dev}                # dev password for learning only; use an environment variable in real life
    hikari:
      maximum-pool-size: 10                     # connection pool (HikariCP, the default)
  jpa:
    open-in-view: false                         # see section 7
    hibernate:
      ddl-auto: validate                        # Hibernate only CHECKS that the schema matches the entities, it does not modify it
    properties:
      hibernate:
        format_sql: true

logging:
  level:
    org.hibernate.SQL: DEBUG                    # print the SQL Hibernate generates
`, { lang: 'yaml', title: 'application.yml' }),
        table(['<code>ddl-auto</code>', 'Behavior', 'Use when'], [
          ['<code>none</code>', 'Does nothing', 'Production (the schema is managed by Flyway)'],
          ['<code>validate</code>', 'Checks that the schema matches the entities; refuses to start if not', '<strong>Recommended</strong>, together with Flyway (lesson 42)'],
          ['<code>update</code>', 'Automatically adds missing tables/columns', 'Prototypes only; hard to control, never deletes or changes anything'],
          ['<code>create</code>, <code>create-drop</code>', 'Drops and recreates the schema', 'Tests with a throwaway DB; <strong>never</strong> on real data'],
        ]),
        tip('Lesson 42 will let Flyway manage the schema; Hibernate only runs <code>validate</code>. Do not let Hibernate modify the database on its own: you would lose control of the change history.'),

        h('3. Writing entities'),
        p('An entity is a class mapped to a table. <strong>Do not use a <code>record</code> as an entity</strong> (lesson 9): JPA needs a no-arg constructor and may need to change state or create lazy proxies.'),
        code(J`
@Entity
@Table(name = "members")
@EntityListeners(AuditingEntityListener.class)
public class Member {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)         // PostgreSQL GENERATED ... AS IDENTITY
    private Long id;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(nullable = false, length = 100)
    private String name;

    @Enumerated(EnumType.STRING)                                // do NOT use ORDINAL (lesson 8)
    @Column(nullable = false, length = 20)
    private MemberStatus status = MemberStatus.ACTIVE;

    @CreatedDate
    @Column(nullable = false, updatable = false)
    private Instant createdAt;                                  // timestamptz ⇄ Instant (lessons 16, 26)

    @Version
    private long version;                                       // optimistic locking (lesson 41)

    protected Member() { }                                      // required by JPA; protected so regular code does not use it

    public Member(String name, String email) {
        this.name = Objects.requireNonNull(name);
        this.email = Objects.requireNonNull(email).strip().toLowerCase();
    }

    public void rename(String newName) {                        // a meaningful behavior, not an arbitrary setter
        this.name = Objects.requireNonNull(newName);
    }

    public Long getId() { return id; }
    public String getEmail() { return email; }
    public String getName() { return name; }
    public MemberStatus getStatus() { return status; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Member other)) return false;         // instanceof is safe with lazy proxies
        return id != null && id.equals(other.id);               // compare ids only once they are assigned
    }

    @Override
    public int hashCode() { return getClass().hashCode(); }     // constant: does not change when id goes from null to a value
}
`, { title: 'Member.java' }),
        code(J`
@SpringBootApplication
@EnableJpaAuditing                              // enables @CreatedDate / @LastModifiedDate
@ConfigurationPropertiesScan
public class LibraryApplication { … }
`),
        ul([
          '<strong>A non-<code>final</code> class</strong> with a no-arg constructor (<code>protected</code> is enough): Hibernate needs to create a proxy subclass for lazy loading.',
          '<strong>Field access</strong> (annotations on fields): simple, and you are not forced to create getters/setters for everything.',
          '<strong>Do not generate setters for every field.</strong> Use the constructor to guarantee a valid state and business methods (<code>rename</code>, <code>markReturned</code>) to make changes.',
          '<strong><code>equals</code>/<code>hashCode</code></strong> based on the id (once assigned) and a per-class constant <code>hashCode</code>: a safe pattern when the id is assigned after <code>persist</code>. Do not use <code>@Data</code>/Lombok to generate equals over all fields (it triggers unintended lazy loading).',
          '<strong>Time:</strong> <code>Instant</code> ⇄ <code>timestamptz</code>; <code>LocalDate</code> ⇄ <code>date</code>; money: <code>BigDecimal</code> ⇄ <code>numeric</code>.',
          '<strong>Primary keys:</strong> <code>IDENTITY</code> is simple but disables batch inserts; <code>GenerationType.UUID</code> generates the key on the application side (no round trip, but random UUIDs give poor index locality); <code>SEQUENCE</code> + <code>@SequenceGenerator</code> for bulk-write performance.',
        ]),
        note('<strong>Hibernate 7 validates the model more strictly:</strong> invalid annotation combinations (for example <code>@Basic</code> + <code>@ManyToOne</code>), misplaced annotations, or <code>@Id</code> combined with an <code>AttributeConverter</code> now <em>fail at startup</em> instead of being silently ignored. If you hit model errors after upgrading an older project, this is usually why.'),

        h('4. Entity lifecycle and the persistence context'),
        code(J`
new Member(...)            persist()                    commit / flush
 TRANSIENT  ───────────►  MANAGED  ───────────────────►  (INSERT/UPDATE sent to the DB)
 (unknown to JPA)         (tracked in the persistence context)
                              │  ▲
                   remove()   │  │ merge()
                              ▼  │
                          REMOVED   DETACHED  (outside the transaction / EntityManager closed)
`, { lang: 'text' }),
        p('The <strong>persistence context</strong> (the first-level cache) holds the managed entities within a transaction. Two important things:'),
        ul([
          '<strong>Identity map:</strong> within the same transaction, calling <code>findById(1)</code> twice returns <em>the same object</em> and queries the DB only once.',
          '<strong>Dirty checking:</strong> on commit, Hibernate compares the entity state with the original snapshot and <em>automatically generates an <code>UPDATE</code></em> for any changes. You do not need to call <code>save()</code> for a managed entity.',
        ]),
        code(J`
@Service
class MemberService {
    private final MemberRepository members;
    MemberService(MemberRepository members) { this.members = members; }

    @Transactional
    public void rename(long id, String newName) {
        Member m = members.findById(id).orElseThrow(() -> new MemberNotFoundException(id));
        m.rename(newName);                    // NO need for members.save(m): dirty checking issues the UPDATE on commit
    }
}
`),
        warn('Outside a transaction, an entity is <strong>detached</strong>: modifying it is no longer saved automatically, and accessing a lazy relationship throws <code>LazyInitializationException</code> (lesson 40). In lesson 41 you will see <code>@Transactional</code> draw this boundary.'),

        h('5. Repository'),
        code(J`
public interface MemberRepository extends JpaRepository<Member, Long> {

    // 1) Query methods: Spring Data reads the method NAME to generate the query
    Optional<Member> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    List<Member> findByNameContainingIgnoreCaseOrderByNameAsc(String part);
    Page<Member> findByCreatedAtAfter(Instant since, Pageable pageable);
    long countByStatus(MemberStatus status);

    // 2) @Query with JPQL (an entity-based query language, not table-based)
    @Query("""
           select m from Member m
           where lower(m.name) like lower(concat('%', :q, '%'))
              or lower(m.email) like lower(concat('%', :q, '%'))
           """)
    Page<Member> search(@Param("q") String q, Pageable pageable);

    // 3) Bulk update: runs SQL directly, bypassing the persistence context
    @Modifying(clearAutomatically = true)
    @Query("update Member m set m.status = :status where m.createdAt < :before")
    int deactivateOlderThan(@Param("before") Instant before, @Param("status") MemberStatus status);
}
`, { title: 'MemberRepository.java' }),
        p('<code>JpaRepository</code> already provides: <code>save</code>, <code>saveAll</code>, <code>findById</code>, <code>findAll</code>, <code>findAll(Pageable)</code>, <code>existsById</code>, <code>count</code>, <code>deleteById</code>, <code>getReferenceById</code>, <code>flush</code>… You do not write an implementation class: Spring creates a proxy at startup (and with Spring Data JPA 4 it can be pre-generated at build time, see section 7).'),
        table(['Keyword in the method name', 'Meaning', 'Example'], [
          ['<code>findBy</code> / <code>existsBy</code> / <code>countBy</code> / <code>deleteBy</code>', 'Type of operation', '<code>countByStatus</code>'],
          ['<code>And</code>, <code>Or</code>', 'Combine conditions', '<code>findByNameAndStatus</code>'],
          ['<code>IgnoreCase</code>', 'Case-insensitive', '<code>findByEmailIgnoreCase</code>'],
          ['<code>Containing</code>, <code>StartingWith</code>, <code>EndingWith</code>, <code>Like</code>', 'String search', '<code>findByNameContaining</code>'],
          ['<code>GreaterThan</code>, <code>LessThan</code>, <code>Between</code>, <code>After</code>, <code>Before</code>', 'Comparison', '<code>findByCreatedAtAfter</code>'],
          ['<code>In</code>, <code>IsNull</code>, <code>True</code>/<code>False</code>', 'Collections, null, boolean', '<code>findByStatusIn</code>'],
          ['<code>OrderBy…Asc/Desc</code>, <code>Top</code>/<code>First</code>', 'Sorting, limiting', '<code>findTop5ByOrderByCreatedAtDesc</code>'],
          ['<code>Address_ZipCode</code>', 'Nested property (underscore for clarity)', '<code>findByAddress_ZipCode</code>'],
        ]),
        tip('If a method name grows beyond 3 conditions, switch to <code>@Query</code> or a Specification: it is easier to read and does not depend on naming conventions. A wrong property name will <em>fail at startup</em> rather than at runtime: one benefit of early validation.'),
        h3('Pagination and sorting'),
        code(J`
Pageable pageable = PageRequest.of(page, size, Sort.by("name").ascending());     // pages are 0-based
Page<Member> result = members.search("an", pageable);

result.getContent();          // the data of the page
result.getTotalElements();    // total number of records (requires an extra COUNT query)
result.getTotalPages();
result.hasNext();

// The controller returns the PageResponse from lesson 33
return new PageResponse<>(result.map(this::toResponse).getContent(), page, size, result.getTotalElements());
`),
        table(['Return type', 'Cost', 'Use when'], [
          ['<code>List&lt;T&gt;</code>', 'No COUNT', 'You do not need the total'],
          ['<code>Slice&lt;T&gt;</code>', 'Fetches one extra row to know whether there is a next page', '"Load more" / infinite scroll'],
          ['<code>Page&lt;T&gt;</code>', 'An extra COUNT query (expensive on large tables)', 'You need the total count and number of pages'],
          ['<code>Window&lt;T&gt;</code> (<code>ScrollPosition</code>)', 'Offset-based or <strong>keyset</strong> (stable, fast on large data)', 'Very long lists; keyset is not yet available with string-based <code>@Query</code>'],
        ]),
        warn('<code>offset</code> pagination gets slower the deeper the page (the DB must skip every preceding row), and can duplicate or miss rows if data changes between two calls. For large lists consider <code>Window</code> + <code>ScrollPosition.keyset()</code> (lesson 27: cursor pagination).'),
        h3('Projections: fetch only the columns you need'),
        code(J`
public record MemberSummary(Long id, String name) { }                      // DTO projection (record)

public interface MemberRepository extends JpaRepository<Member, Long> {
    List<MemberSummary> findByStatus(MemberStatus status);                  // only SELECTs id, name
    <T> List<T> findByNameStartingWith(String prefix, Class<T> type);       // choose the projection at call time
}

var names = members.findByNameStartingWith("An", MemberSummary.class);
var full  = members.findByNameStartingWith("An", Member.class);
`),
        note('Projections avoid pulling in the whole entity (and its relationships) when you only need a few columns for a list or report. With record DTOs the results are <em>not</em> tracked by the persistence context, so they are cheaper.'),

        h('6. Changes to know about when reading older material (Hibernate 7)'),
        table(['Old (Hibernate 5/6)', 'Hibernate 7'], [
          ['<code>@Where("deleted = false")</code>', '<code>@SQLRestriction("deleted = false")</code>'],
          ['<code>session.save()</code>, <code>update()</code>, <code>delete()</code>', 'Removed: use <code>persist</code>, <code>merge</code>, <code>remove</code> (and through <code>JpaRepository</code> you rarely touch them)'],
          ['<code>@Id</code>/<code>@MapsId</code> relationships cascaded PERSIST automatically', 'No longer cascade automatically; write <code>cascade = PERSIST</code> explicitly'],
          ['Persisting an entity whose relationship cascades to a <em>detached</em> instance', 'Throws <code>EntityExistsException</code>; use <code>merge()</code>/<code>getReference()</code>'],
          ['<code>char</code>/<code>Character</code> → <code>char(1)</code>', 'Mapped to <code>varchar(1)</code>'],
          ['Native queries returned <code>java.sql.Date/Timestamp</code>', 'Return <code>java.time</code> types by default'],
          ['<code>hibernate-jpamodelgen</code>', 'Replaced by <code>hibernate-processor</code> (if you use the <code>Entity_</code> metamodel)'],
        ]),
        note('Spring Data JPA 4 also changes how queries are executed: <strong>derived queries now generate JPQL strings</strong> instead of a <code>CriteriaQuery</code> (noticeably faster), use <code>getSingleResultOrNull()</code> instead of catching <code>NoResultException</code>, and support <strong>AOT repositories</strong> (repository implementations pre-generated at build time, enabled by default; disable with <code>spring.aot.repositories.enabled=false</code>). For ordinary users everything still "just works"; report it or read the release notes if you notice a difference in query behavior.'),

        h('7. Open Session in View and how to see the SQL'),
        ul([
          '<code>spring.jpa.open-in-view</code> is <strong>on by default</strong> (Boot warns at startup): it keeps the EntityManager open for the whole request so lazy loading works even in the controller/serializer. Convenient, but it hides N+1 problems and holds a DB connection for a long time. <strong>Recommended: turn it off</strong> (<code>false</code>) and return DTOs from the service layer inside a transaction.',
          'To see the SQL: <code>logging.level.org.hibernate.SQL=DEBUG</code>; to see bind parameters: <code>logging.level.org.hibernate.orm.jdbc.bind=TRACE</code>.',
          'Statistics: <code>spring.jpa.properties.hibernate.generate_statistics=true</code> (used to count queries in tests, lesson 46).',
        ]),
      ],
      summary: [
        'JPA = specification, Hibernate = implementation, Spring Data JPA = auto-generated repositories. Boot 4: Hibernate 7 + Jakarta Persistence 3.2.',
        'An entity is a regular class (not a record) with a protected constructor, <code>@Version</code>, id-based equals/hashCode and <code>STRING</code> enums.',
        'Managed entities get dirty checking: modifying them in a transaction triggers an automatic UPDATE; outside a transaction they are detached.',
        'Query methods / <code>@Query</code> / <code>@Modifying</code> / projections / <code>Page</code>-<code>Slice</code>-<code>Window</code>; <code>ddl-auto: validate</code> + Flyway.',
        'Turn off <code>open-in-view</code> and always look at the generated SQL.',
      ],
      exercises: [
        { title: 'Connection and your first entity', desc: 'Run PostgreSQL with Docker (lesson 1/26), configure the datasource, create the <code>members</code> table with SQL, and write the <code>Member</code> entity and <code>MemberRepository</code>. Use a <code>CommandLineRunner</code> to save 3 members and then find one by email.', hint: 'Startup will fail if <code>ddl-auto: validate</code> finds the schema does not match the entity: read the message carefully.' },
        { title: 'Dirty checking', desc: 'Write a <code>@Transactional</code> method that renames a member <em>without</em> calling <code>save()</code>. Observe the <code>UPDATE</code> SQL in the log. Then remove <code>@Transactional</code> and observe the difference.', hint: 'Enable <code>org.hibernate.SQL=DEBUG</code>.' },
        { title: 'Query methods and @Query', desc: 'Write 5 queries: find by email (case-insensitive), count by status, members created within a time range, search by name or email with <code>@Query</code> + pagination, and a <code>@Modifying</code> query that deactivates old members.', hint: '<code>clearAutomatically = true</code> avoids reading stale data from the persistence context after a bulk update.' },
        { title: 'Projections and pagination', desc: 'Add <code>MemberSummary</code> (a record) and verify from the SQL log that only 2 columns are selected. Compare the number of queries / SQL length between <code>Page</code> and <code>Slice</code>.', hint: '<code>Page</code> issues an extra <code>select count(*)</code> statement.' },
      ],
      quiz: [
        { q: 'Inside a <code>@Transactional</code> method, you modify an entity loaded with <code>findById</code> without calling <code>save()</code>. What happens on commit?', options: ['Nothing', 'Hibernate detects the change (dirty checking) and generates an UPDATE', 'An exception is thrown', 'Only the cache is updated'], answer: 1, explain: 'Managed entities are tracked; on flush/commit Hibernate compares them with the snapshot and issues the UPDATE automatically.' },
        { q: 'Why is a <code>record</code> unsuitable as a JPA entity?', options: ['Because records are too slow', 'JPA needs a no-arg constructor, a non-final class and the ability to change state / create proxies', 'Because records have no <code>equals</code>', 'Because records are only for JSON'], answer: 1, explain: 'Entities need lazy proxies and mutable state; records are immutable and final. Use records for DTOs/projections.' },
        { q: 'What does <code>ddl-auto: validate</code> do?', options: ['Creates missing tables', 'Drops and recreates the schema', 'Only checks that the schema matches the entities, refusing to start if not', 'Turns Hibernate off'], answer: 2, explain: 'Combined with Flyway: the schema is managed by migrations and Hibernate only confirms that everything matches.' },
        { q: 'When should you use <code>Slice</code> instead of <code>Page</code>?', options: ['When you need the total number of pages', 'When you only need to know whether there is a next page ("load more") and want to avoid the expensive COUNT query', 'When using projections', 'Never'], answer: 1, explain: '<code>Slice</code> does not run COUNT; it just fetches one extra row to know whether more data exists.' },
      ],
    },

    /* ───────────────────────── LESSON 40 ───────────────────────── */
    40: {
      time: '130 min', level: 'Advanced',
      goals: [
        'Map 1-1, N-1, 1-N and N-N relationships on the correct owning side; understand cascade and orphanRemoval',
        'Understand lazy/eager fetching and the defaults; avoid LazyInitializationException',
        'Recognize, measure and fix the N+1 problem with join fetch, EntityGraph, batch fetching and DTOs',
        'Know the pitfalls: MultipleBagFetchException, pagination with fetch join, large collections',
      ],
      blocks: [
        h('1. Mapping relationships'),
        p('A relationship in the database is a <strong>foreign key</strong>. In JPA, the side that holds the foreign key column is the <strong>owning</strong> side: the other side (<code>mappedBy</code>) is just the inverse view.'),
        table(['Relationship', 'Annotation', 'The foreign key column lives in'], [
          ['Many-to-one (most common)', '<code>@ManyToOne</code>', 'The "many" table (loans.member_id)'],
          ['One-to-many', '<code>@OneToMany(mappedBy = …)</code>', 'The "many" table (already declared on the <code>@ManyToOne</code> side)'],
          ['One-to-one', '<code>@OneToOne</code>', 'One of the two tables'],
          ['Many-to-many', '<code>@ManyToMany</code> + <code>@JoinTable</code>', 'The join table (item_authors)'],
        ]),
        code(J`
@Entity @Table(name = "items")
public class Item {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false) private String title;
    private int loanDays;

    @ManyToMany                                              // LAZY by default
    @JoinTable(name = "item_authors",
               joinColumns = @JoinColumn(name = "item_id"),
               inverseJoinColumns = @JoinColumn(name = "author_id"))
    private Set<Author> authors = new LinkedHashSet<>();     // Set avoids MultipleBagFetchException (section 5)
    …
}

@Entity @Table(name = "loans")
public class Loan {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)     // ← ALWAYS set LAZY explicitly
    @JoinColumn(name = "member_id")
    private Member member;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id")
    private Item item;

    private LocalDate borrowedOn;
    private LocalDate dueOn;
    private LocalDate returnedOn;                            // null = not returned yet
}
`, { title: 'Relationships in the Library project' }),
        warn('Defaults: <code>@ManyToOne</code> and <code>@OneToOne</code> are <strong>EAGER</strong> (always loaded immediately); <code>@OneToMany</code> and <code>@ManyToMany</code> are <strong>LAZY</strong>. The EAGER default is the source of countless performance problems: set <code>fetch = FetchType.LAZY</code> on every <code>@ManyToOne</code>/<code>@OneToOne</code> and load what you need explicitly (sections 3-4).'),
        h3('Bidirectional relationships: keep both sides in sync'),
        code(J`
@Entity @Table(name = "orders")
public class Order {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderLine> lines = new ArrayList<>();

    public void addLine(OrderLine line) {          // helper method keeps both sides consistent
        lines.add(line);
        line.setOrder(this);
    }
    public void removeLine(OrderLine line) {
        lines.remove(line);
        line.setOrder(null);
    }
}

@Entity @Table(name = "order_lines")
public class OrderLine {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id")
    private Order order;                           // the OWNING side (has the foreign key column)
    …
}
`, { title: 'Aggregate: Order and its lines' }),
        table(['Option', 'Meaning', 'When to use'], [
          ['<code>cascade = ALL / PERSIST / REMOVE</code>', 'Operations on the parent propagate to the children', 'The child is <strong>owned</strong> by the parent and their lifecycles are tied (Order → OrderLine)'],
          ['<code>orphanRemoval = true</code>', 'Removing a child from the collection deletes it from the DB', 'Same conditions as above'],
          ['<em>(no cascade)</em>', 'Each entity has its own lifecycle', 'Member ⇄ Loan, Item ⇄ Author: <strong>do not</strong> cascade deletes!'],
        ]),
        warn('<code>cascade = REMOVE</code> on a <code>@ManyToMany</code>, or on a relationship pointing to a <em>shared</em> entity, will delete other people\'s data (deleting one Item also deletes an Author who is attached to other books). Only cascade within an <strong>aggregate</strong> where the parent truly owns the children.'),
        tip('Do not model every relationship in both directions. Add <code>@OneToMany</code> on <code>Member</code> (<code>loans</code>) only when you really need to navigate from Member to Loan; an explicit <code>loanRepository.findByMember…</code> query is usually clearer and safer (you will not accidentally load a huge collection).'),
        note('For an N-N relationship whose join table has extra columns (date added, order, role…), model that table as its <strong>own entity</strong> (like <code>Loan</code> linking Member and Item) instead of using <code>@ManyToMany</code>. Hibernate 7 also no longer cascades <code>PERSIST</code> automatically on <code>@Id</code>/<code>@MapsId</code> relationships: write the cascade explicitly if you need it.'),

        h('2. Lazy loading and LazyInitializationException'),
        p('<strong>LAZY</strong> means Hibernate returns an empty <em>proxy</em> and only runs the query when you actually use the data. It can only do this while the <strong>persistence context</strong> is alive (that is, inside a transaction):'),
        code(J`
Loan loan = loanRepository.findById(id).orElseThrow();   // the transaction closed when the repository method returned
String name = loan.getMember().getName();                // LazyInitializationException: could not initialize proxy - no Session
`),
        table(['Approach', 'Assessment'], [
          ['Enable <code>open-in-view</code>', 'Hides the error instead of solving it; holds a DB connection for the whole request. <strong>Avoid.</strong>'],
          ['Switch the relationship to EAGER', 'Makes every query heavy. <strong>Avoid.</strong>'],
          ['Put <code>@Transactional</code> on the service and <strong>return a DTO</strong> (everything has been read inside)', '<strong>Recommended.</strong> Keeps the boundary clear.'],
          ['Load what you need with <code>join fetch</code> / <code>@EntityGraph</code> / projection', '<strong>Recommended</strong> for each use case.'],
        ]),
        code(J`
@Transactional(readOnly = true)
public LoanResponse get(UUID id) {
    Loan loan = loanRepository.findWithDetailsById(id).orElseThrow(() -> new LoanNotFoundException(id));
    return new LoanResponse(loan.getId(), loan.getMember().getName(), loan.getItem().getTitle(), loan.getDueOn());
}   // returns a DTO: the entity does not "leak" outside the transaction
`),

        h('3. The N+1 problem'),
        p('The classic scenario: fetch 100 unreturned loans and print the member name and item title of each one.'),
        code(J`
List<Loan> loans = loanRepository.findByReturnedOnIsNull();            // 1 query → 100 Loans
for (Loan l : loans) {
    log.info("{} borrowed {}", l.getMember().getName(), l.getItem().getTitle());
}
`),
        code(J`
select … from loans where returned_on is null                    -- 1  (fetch 100 loans)
select … from members where id = ?                                -- ┐
select … from items   where id = ?                                -- │ repeated for EACH loan
select … from members where id = ?                                -- │ → 1 + 100 + 100 = 201 queries!
select … from items   where id = ?                                -- ┘
…
`, { lang: 'sql', title: 'SQL log: 1 + N + N queries' }),
        note('N+1 <strong>does not cause an error</strong>: the program is correct, it just gets slower as data grows, and usually only shows up in production. That is why you must <strong>read the SQL log</strong> and <strong>count queries in tests</strong> (lesson 46).'),
        h3('Fix 1: join fetch (JPQL)'),
        code(J`
@Query("""
       select l from Loan l
       join fetch l.member
       join fetch l.item
       where l.returnedOn is null
       """)
List<Loan> findOpenWithDetails();                  // exactly 1 query, with JOINs
`),
        h3('Fix 2: @EntityGraph — declare what to load'),
        code(J`
@EntityGraph(attributePaths = {"member", "item"})
List<Loan> findByReturnedOnIsNull();               // still a query method, with a graph added

@EntityGraph(attributePaths = {"member", "item", "item.authors"})
Optional<Loan> findWithDetailsById(UUID id);
`),
        h3('Fix 3: batch fetching — collapse many lazy loads into a few queries'),
        code(J`
spring:
  jpa:
    properties:
      hibernate:
        default_batch_fetch_size: 50               # load 50 proxies of the same type with one "where id in (…)" query
`, { lang: 'yaml' }),
        p('With 100 loans: instead of 200 lazy queries, you get about 1 + 2 + 2 = 5. Not as perfect as <code>join fetch</code>, but it is a cheap safety net that does not touch your code.'),
        h3('Fix 4: DTO / projection — the best option for lists and reports'),
        code(J`
public record OpenLoanRow(UUID id, String memberName, String itemTitle, LocalDate dueOn) { }

@Query("""
       select new com.example.library.loan.OpenLoanRow(l.id, m.name, i.title, l.dueOn)
       from Loan l join l.member m join l.item i
       where l.returnedOn is null
       """)
List<OpenLoanRow> findOpenRows();                  // 1 query, only 4 columns, no managed entities
`),
        table(['Approach', 'Pros', 'Cons'], [
          ['<code>join fetch</code> / <code>@EntityGraph</code>', 'Returns full entities, 1 query', 'One query per use case; see the pitfalls in section 4'],
          ['Batch fetching', 'Configure once, no code changes', 'Still more queries than the minimum'],
          ['<strong>DTO / projection</strong>', 'Lightest, exactly the columns needed, no lazy loading', 'Read-only; you must write the DTO/query'],
        ]),

        h('4. Fetching pitfalls'),
        ul([
          '<strong>Pagination + fetch join on a collection:</strong> a <code>join fetch</code> of a <em>collection</em> (OneToMany/ManyToMany) combined with <code>Pageable</code> makes Hibernate load the <em>entire</em> result set into memory and then slice the page (warning HHH000104 in the log). Fix: paginate on ids first and then load the details with a second query; or use batch fetching/DTOs.',
          '<strong><code>MultipleBagFetchException</code>:</strong> you cannot <code>join fetch</code> two <code>List</code>s (bags) at once. Use a <code>Set</code> for to-many relationships, or load each collection with its own query.',
          '<strong>Cartesian product:</strong> fetching several collections in parallel multiplies the number of result rows (3 authors × 5 genres = 15 rows per book). Load them separately instead of in one query.',
          '<strong>Huge collections:</strong> <code>member.getLoans()</code> for a member who has borrowed 10,000 times will load everything. Do not map unbounded collections; use paginated queries.',
          '<strong><code>getReferenceById(id)</code></strong> returns a proxy without querying: useful for assigning a foreign key (<code>loan.setMember(members.getReferenceById(id))</code>) without reading the whole entity.',
          '<strong><code>toString()</code>, <code>equals</code>, JSON serializers</strong> that touch lazy relationships will trigger loading by accident. Do not include relationships in <code>toString</code>; and do not serialize entities to JSON (use DTOs, lesson 33).',
        ]),
        tip('A pragmatic rule: <strong>keep the default LAZY, and for each use case decide explicitly what to load</strong> (graph, join fetch or DTO). After writing it, <em>look at the SQL log</em>: if you see the same query repeated, you have N+1.'),
      ],
      summary: [
        'The side with the foreign key column is the owning side; <code>mappedBy</code> is the inverse side. Keep both directions in sync with helper methods.',
        'Cascade/orphanRemoval only within an aggregate owned by the parent; never cascade REMOVE on shared data.',
        'Make every <code>@ManyToOne</code>/<code>@OneToOne</code> LAZY; return DTOs inside the transaction; turn off open-in-view.',
        'N+1: detect it through the SQL log; fix it with <code>join fetch</code>, <code>@EntityGraph</code>, batch fetching, or best of all, DTOs.',
        'Be careful with pagination on a fetch-joined collection, <code>MultipleBagFetchException</code>, and large collections.',
      ],
      exercises: [
        { title: 'Model the Library', desc: 'Write the <code>Item</code>, <code>Author</code>, <code>Member</code>, <code>Loan</code> entities with the right relationship types (N-N Item–Author, N-1 Loan→Member and Loan→Item). Make every <code>@ManyToOne</code> LAZY. Verify with <code>ddl-auto: validate</code> against the schema from lesson 42.', hint: 'The owning side of an N-N relationship is where <code>@JoinTable</code> is declared.' },
        { title: 'Reproduce N+1', desc: 'Create 50 unreturned loans, call <code>findByReturnedOnIsNull()</code> and print the member and item names. Count the SQL statements in the log. Then fix it with <code>@EntityGraph</code> and count again.', hint: 'Expect: 1 + 50 + 50 = 101 versus 1.' },
        { title: 'Four fixes', desc: 'For the same scenario, try each in turn: <code>join fetch</code>, <code>@EntityGraph</code>, <code>default_batch_fetch_size=50</code>, DTO projection. Build a table of the query count and SQL length for each.', hint: 'The DTO usually has the shortest SQL because it selects only 4 columns.' },
        { title: 'LazyInitializationException', desc: 'Deliberately return the <code>Loan</code> entity from a controller with <code>open-in-view: false</code> and observe the error. Fix it properly by returning a <code>LoanResponse</code> built inside <code>@Transactional(readOnly = true)</code>.', hint: 'Do not fix it by enabling open-in-view or switching to EAGER.' },
      ],
      quiz: [
        { q: 'What is the default <code>fetch</code> value for <code>@ManyToOne</code>, and what should you do?', options: ['LAZY, leave it as is', 'EAGER; set LAZY explicitly and load what you need on purpose', 'Not loaded', 'Depends on the database'], answer: 1, explain: '<code>@ManyToOne</code>/<code>@OneToOne</code> default to EAGER, which easily causes extra queries. Set LAZY and then decide per use case.' },
        { q: 'What is the clearest sign of the N+1 problem in the SQL log?', options: ['There is a single SELECT', 'The same query (with different parameters) repeats many times', 'There is an UPDATE statement', 'There is a COUNT statement'], answer: 1, explain: 'One query fetches the list, then N individual queries fetch the relationship for each element.' },
        { q: 'Why should you not use <code>cascade = REMOVE</code> on the <code>@ManyToMany</code> between Item and Author?', options: ['It runs slowly', 'Deleting one Item would also delete an Author shared with other books', 'JPA forbids it', 'It has no effect'], answer: 1, explain: 'Cascade is only appropriate when the child is owned by the parent and not shared.' },
        { q: 'What is the recommended way to resolve <code>LazyInitializationException</code>?', options: ['Enable open-in-view', 'Switch every relationship to EAGER', 'Read all the data inside the transaction in the service and return a DTO', 'Catch the exception and ignore it'], answer: 2, explain: 'Keep a clear transaction boundary, load exactly what you need, and package it into a DTO.' },
      ],
    },

    /* ───────────────────────── LESSON 41 ───────────────────────── */
    41: {
      time: '120 min', level: 'Advanced',
      goals: [
        'Understand that @Transactional works through a proxy and where transaction boundaries belong',
        'Learn the rules for rollback, readOnly, propagation, isolation and timeout',
        'Avoid the traps: self-invocation, private methods, checked exceptions, transactions that are too long',
        'Handle concurrency: optimistic locking (@Version), pessimistic locking, DB constraints; map errors to 409',
        'Use after-commit events and TransactionTemplate in the right places',
      ],
      blocks: [
        h('1. What does @Transactional do?'),
        p('In lesson 26 you wrote transactions by hand with JDBC (<code>setAutoCommit(false)</code>, <code>commit</code>, <code>rollback</code>). <code>@Transactional</code> does this automatically using a <strong>proxy</strong> (lesson 22): it wraps your bean.'),
        code(J`
Controller ─► [PROXY of LoanService]             the real LoanService
                 1. open a transaction (get a connection, disable autocommit)
                 2. call ────────────────────────► borrow(...)
                                                    … repository.save …
                 3a. normal return        → COMMIT
                 3b. throws RuntimeException → ROLLBACK
`, { lang: 'text' }),
        code(J`
@Service
class LoanService {
    private final LoanRepository loans;
    private final ItemRepository items;
    …

    @Transactional                                   // everything in the method is ONE transaction
    public LoanResponse borrow(UUID memberId, UUID itemId) {
        Member member = members.findById(memberId).orElseThrow(…);
        Item item = items.findById(itemId).orElseThrow(…);
        if (loans.countByMemberAndReturnedOnIsNull(member) >= props.loan().maxItems()) {
            throw new LoanLimitExceededException(member.getId());          // → ROLLBACK
        }
        Loan loan = loans.save(new Loan(member, item, today, today.plusDays(item.getLoanDays())));
        return LoanResponse.from(loan);
    }
}
`),
        ul([
          'A transaction is bound to the <strong>current thread</strong> (the connection is held in a ThreadLocal) and works normally with virtual threads.',
          '<strong>Put <code>@Transactional</code> on the service layer</strong>, on methods that represent a <em>business unit of work</em>. Not on the controller (it mixes in HTTP) or the repository (too small: each call would be its own transaction).',
          '<code>JpaRepository</code> already has its own transaction per method; when the service has <code>@Transactional</code>, the repository calls join <em>that same</em> transaction.',
        ]),

        h('2. Important attributes'),
        table(['Attribute', 'Meaning'], [
          ['<code>readOnly = true</code>', 'A read-only hint: Hibernate skips dirty checking, and some drivers/DBs optimize further. Use it for every query-only method.'],
          ['<code>rollbackFor = Exception.class</code>', 'By default only <code>RuntimeException</code> and <code>Error</code> trigger a rollback. Declare this to roll back on checked exceptions too.'],
          ['<code>noRollbackFor</code>', 'Specific exceptions that do not cause a rollback'],
          ['<code>timeout = 5</code> (seconds)', 'Rolls back when the time is exceeded; avoids hung transactions'],
          ['<code>propagation</code>', 'How to join/create a transaction (section 3)'],
          ['<code>isolation</code>', 'The isolation level (section 4)'],
        ]),
        warn('<strong>Checked exceptions do not roll back by default!</strong> If a method throws an <code>IOException</code> (checked) after already writing to the DB, the data is still <em>committed</em>. Prefer unchecked business exceptions (lessons 11, 34), or add <code>rollbackFor</code>.'),

        h('3. Propagation'),
        p('What happens when a <code>@Transactional</code> method A calls a <code>@Transactional</code> method B (in another bean)?'),
        table(['Propagation', 'Behavior', 'Use when'], [
          ['<code>REQUIRED</code> (default)', 'Joins the existing transaction; creates a new one if none exists', 'Almost all cases'],
          ['<code>REQUIRES_NEW</code>', 'Always creates a <strong>new</strong> transaction, suspending the old one', 'Audit/log writes that must commit even if the main transaction rolls back'],
          ['<code>NESTED</code>', 'A savepoint within the current transaction (needs driver/transaction manager support)', 'Try a step and roll back to the savepoint on failure'],
          ['<code>SUPPORTS</code>', 'Uses a transaction if there is one, otherwise runs without', 'Rare'],
          ['<code>MANDATORY</code>', 'A transaction must exist, otherwise throws', 'Methods that must only be called from within a transaction'],
          ['<code>NOT_SUPPORTED</code>, <code>NEVER</code>', 'Run outside a transaction / forbid a transaction', 'Very rare'],
        ]),
        code(J`
@Service
class AuditService {
    @Transactional(propagation = Propagation.REQUIRES_NEW)    // commits on its own, independent of the calling transaction
    public void record(String event) { auditRepo.save(new AuditEntry(event)); }
}

// LoanService.borrow(): if it throws later and rolls back, the audit record "failed borrow attempt" is STILL there
`),
        warn('With <code>REQUIRED</code> (the default), if a nested method throws a <code>RuntimeException</code>, the shared transaction is marked <em>rollback-only</em>; even if the outer code catches that exception, commit will still throw <code>UnexpectedRollbackException</code>. If you need to "try and ignore the failure", use <code>REQUIRES_NEW</code> or <code>NESTED</code> for the part that might fail.'),

        h('4. Isolation and concurrency'),
        p('Lesson 26 introduced the isolation levels. The default (<code>DEFAULT</code>) uses the database default (PostgreSQL: <code>READ COMMITTED</code>). For typical applications, instead of raising the isolation level globally, handle concurrency <strong>exactly where it is needed</strong>:'),
        h3('The problem: lost update'),
        code(J`
Transaction A: reads Item (version 5, available = true)
Transaction B: reads Item (version 5, available = true)
A: writes available = false  → UPDATE … WHERE id = ? AND version = 5   → version becomes 6   ✔
B: writes available = false  → UPDATE … WHERE id = ? AND version = 5   → 0 rows affected ✘
                               → throws ObjectOptimisticLockingFailureException
`, { lang: 'text', title: 'Optimistic locking with @Version' }),
        table(['Strategy', 'How', 'When'], [
          ['<strong>Optimistic locking</strong>', '<code>@Version</code> on the entity: UPDATE carries a version condition; on conflict → exception, the caller retries/returns 409', 'Conflicts are rare; no lock is held while a user is editing (web forms). <strong>The default choice</strong>'],
          ['<strong>Pessimistic locking</strong>', '<code>@Lock(LockModeType.PESSIMISTIC_WRITE)</code> on a query → <code>SELECT … FOR UPDATE</code>', 'Frequent conflicts, high contention (e.g. inventory)'],
          ['<strong>Database constraints</strong>', '<code>UNIQUE</code>, partial unique index, <code>CHECK</code>', '<strong>Always have them</strong> for integrity rules; the strongest because they cannot be bypassed'],
        ]),
        code(J`
// Pessimistic lock: prevent two people from borrowing the same book
public interface ItemRepository extends JpaRepository<Item, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))   // wait at most 3s
    @Query("select i from Item i where i.id = :id")
    Optional<Item> findByIdForUpdate(@Param("id") UUID id);
}
`),
        h3('The rule "each item has at most one open loan": let the database enforce it'),
        code(J`
-- Flyway migration (lesson 42)
CREATE UNIQUE INDEX uq_open_loan_per_item ON loans (item_id) WHERE returned_on IS NULL;
`, { lang: 'sql' }),
        code(J`
@Transactional
public LoanResponse borrow(UUID memberId, UUID itemId) {
    …
    try {
        Loan loan = loans.saveAndFlush(new Loan(member, item, …));      // flush so the constraint violation surfaces RIGHT HERE
        return LoanResponse.from(loan);
    } catch (DataIntegrityViolationException ex) {                       // Spring translates DB constraint violations
        throw new ItemUnavailableException(itemId);                      // → 409 (lesson 34)
    }
}
`),
        note('Two requests borrow the same item at once: both may pass the <code>if (item is free)</code> check in the code, but <strong>only one</strong> INSERT succeeds; the other is rejected by the partial unique index. This is why lesson 26 called DB constraints the "last line of defense". <code>saveAndFlush</code> pushes the INSERT down immediately so the error is caught in the <code>try/catch</code> instead of at commit time.'),
        code(J`
// Map the concurrency error to HTTP in ApiExceptionHandler (lesson 34)
@ExceptionHandler(ObjectOptimisticLockingFailureException.class)
ProblemDetail optimisticLock(ObjectOptimisticLockingFailureException ex) {
    var pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "The data was changed by someone else, please reload and try again");
    pd.setTitle("Version conflict");
    return pd;
}
`),
        tip('Spring Framework 7 brings <code>@Retryable</code> into the core (lesson 52). For optimistic-lock conflicts on short operations that are safe to repeat, automatic retry 1-3 times is reasonable. <strong>Each attempt must be a new transaction</strong>: put the retry outside the <code>@Transactional</code> method.'),

        h('5. Common pitfalls'),
        ul([
          '<strong>Self-invocation</strong> (lesson 22): <code>this.other()</code> within the same bean bypasses the proxy, so the <code>@Transactional</code> on <code>other()</code> has no effect. Move it to another bean, or make the outermost method the one with <code>@Transactional</code>.',
          '<strong><code>private</code>/<code>final</code>/<code>static</code> methods</strong> or beans not created by Spring: the proxy cannot intercept them so the annotation is ineffective. Use <code>public</code> methods of Spring beans.',
          '<strong>Transactions that are too long:</strong> they hold the DB connection and locks the whole time. <em>Do not</em> call external HTTP/APIs, send email, or wait for the user inside a transaction. Do the DB work, commit, then call the outside world (or use after-commit events, below).',
          '<strong>Swallowed exceptions:</strong> a <code>try/catch</code> that catches <code>RuntimeException</code> and does not rethrow makes the transaction <em>commit</em> despite the error (unless it was already marked rollback-only).',
          '<strong><code>readOnly = true</code></strong> on a method that writes: may be ignored or fail depending on configuration. Use it for its true meaning.',
          '<strong>Lazy access after the transaction</strong> (lesson 40) and <strong>tests with <code>@Transactional</code></strong> that hide commit errors (lesson 46).',
        ]),
        code(J`
// Self-invocation: the transaction on saveOne() has NO effect when called from importAll()
@Service
class ImportService {
    public void importAll(List<Row> rows) {
        for (Row r : rows) this.saveOne(r);          // internal call → bypasses the proxy
    }
    @Transactional
    public void saveOne(Row r) { … }
}
// Fix: move saveOne to a RowSaver bean and inject it into ImportService
`),

        h('6. After-commit events and TransactionTemplate'),
        code(J`
@Service
class LoanService {
    private final ApplicationEventPublisher events;
    …
    @Transactional
    public LoanResponse borrow(...) {
        …
        events.publishEvent(new LoanCreated(loan.getId(), memberId));     // only "published" inside the transaction
        return …;
    }
}

@Component
class LoanNotifications {
    // Runs AFTER a successful commit: no email is sent for a loan that was rolled back
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void on(LoanCreated e) { emailService.sendLoanConfirmation(e.loanId()); }
}
`),
        code(J`
// When you need to control the transaction in code (part of a method, or outside a Spring bean)
@Service
class BatchImporter {
    private final TransactionTemplate tx;
    BatchImporter(PlatformTransactionManager tm) { this.tx = new TransactionTemplate(tm); }

    void importChunk(List<Row> chunk) {
        tx.executeWithoutResult(status -> chunk.forEach(this::save));      // one short transaction per chunk
    }
}
`),
        tip('For large imports, split the work into <strong>small batches</strong> (a few hundred records per transaction) instead of one huge transaction: it avoids long locks and a bloated persistence context in memory (call <code>flush()</code> + <code>clear()</code> per batch).'),
      ],
      summary: [
        '<code>@Transactional</code> works through a proxy; put it on service methods that represent a unit of work.',
        'By default only unchecked exceptions roll back; use <code>readOnly = true</code> for queries.',
        '<code>REQUIRED</code> is the default; <code>REQUIRES_NEW</code> for work that must commit independently; understand rollback-only.',
        'Concurrency: <code>@Version</code> (optimistic) as the default, pessimistic locks when needed, and <strong>DB constraints</strong> for integrity rules; map errors to 409.',
        'Avoid self-invocation, private methods, long transactions and outside calls inside transactions; use <code>@TransactionalEventListener(AFTER_COMMIT)</code>.',
      ],
      exercises: [
        { title: 'Rollback or not?', desc: 'Write 3 <code>@Transactional</code> methods that each write one row and then throw, respectively: a <code>RuntimeException</code>, a checked exception, and a checked exception with <code>rollbackFor</code>. Check in the DB which rows remain. Explain the result.', hint: 'A classic interview question: checked exceptions do not roll back by default.' },
        { title: 'Self-invocation', desc: 'Reproduce the <code>ImportService</code> snippet above: prove that <code>saveOne</code> does not run in its own transaction (log <code>TransactionSynchronizationManager.isActualTransactionActive()</code>). Fix it by splitting out a bean.', hint: 'Put the log in <code>saveOne</code> to compare before and after the fix.' },
        { title: 'Two people borrow the same book', desc: 'With the partial unique index and <code>saveAndFlush</code>, write a test that runs 20 threads (virtual threads, lesson 19) all borrowing the same item. Prove that exactly 1 succeeds and 19 get <code>ItemUnavailableException</code> (409).', hint: 'Use a <code>CountDownLatch</code> so the threads start at the same time.' },
        { title: 'Optimistic locking', desc: 'Add <code>@Version</code> to <code>Item</code>. Simulate two transactions editing the title of the same book and observe <code>ObjectOptimisticLockingFailureException</code>; map it to a 409 Problem Details response.', hint: 'Use <code>TransactionTemplate</code> with two interleaved transactions in the same test.' },
      ],
      quiz: [
        { q: 'A <code>@Transactional</code> method throws an <code>IOException</code> (checked) after already writing to the DB. What happens by default?', options: ['Rollback', 'Commit (checked exceptions do not cause a rollback by default)', 'Nothing is written', 'A compile error'], answer: 1, explain: 'Only <code>RuntimeException</code> and <code>Error</code> cause a rollback by default; use <code>rollbackFor</code> if you want otherwise.' },
        { q: 'Why does <code>this.saveOne()</code> with <code>@Transactional</code> in the same class not get its own transaction?', options: ['Because saveOne is public', 'Because an internal call does not go through the Spring proxy', 'Because readOnly is missing', 'Because Hibernate forbids it'], answer: 1, explain: 'The proxy only intercepts calls coming from outside the bean (lesson 22).' },
        { q: 'What is the strongest protection for the rule "each book has at most one open loan" under concurrent load?', options: ['An <code>if</code> check in the service', 'A DB constraint (partial unique index) and catching <code>DataIntegrityViolationException</code>', 'A static variable', 'Raising isolation to SERIALIZABLE everywhere'], answer: 1, explain: 'A check in code can be passed by two requests at once; a DB constraint cannot be bypassed.' },
        { q: 'What is <code>@TransactionalEventListener(phase = AFTER_COMMIT)</code> for?', options: ['Running before the commit', 'Running after the transaction commits successfully, for example sending a confirmation email', 'Rolling back the transaction', 'Opening a new transaction'], answer: 1, explain: 'It avoids sending notifications for a transaction that ends up rolled back.' },
      ],
    },

    /* ───────────────────────── LESSON 42 ───────────────────────── */
    42: {
      time: '90 min', level: 'Intermediate',
      goals: [
        'Understand why the schema must be managed with versioned migrations instead of ddl-auto',
        'Configure Flyway with Spring Boot 4 (its dedicated starter) and write migrations following the conventions',
        'Know the rules you must not break: never edit an applied migration, checksums, forward-only',
        'Design migrations that are safe for zero-downtime deployment (expand/contract)',
        'Compare Flyway and Liquibase',
      ],
      blocks: [
        h('1. Why migrations?'),
        p('Your code is versioned (Git). The database must be versioned too, otherwise: your machine, your colleague\'s machine, the test environment and production each have a different schema and nobody knows which is right. A <strong>migration</strong> tool applies change files <em>in order, exactly once</em> per database, and records what has run.'),
        code(J`
V1__init.sql  ──► V2__add_isbn.sql  ──► V3__unique_open_loan.sql  ──► …
   │                  │                        │
   └── the flyway_schema_history table records: version, description, checksum, time, success/failure
`, { lang: 'text' }),
        table(['', '<code>ddl-auto: update</code>', 'Migrations (Flyway/Liquibase)'],  [
          ['Change history', 'None', 'Yes, in Git and in the database'],
          ['Renaming/dropping columns, changing types', 'Cannot do it, or does it wrong', 'Possible, under control'],
          ['Data (backfill, transformation)', 'No', 'Yes (SQL or code)'],
          ['Recreating an environment', 'Not guaranteed', 'Apply everything from scratch → an identical schema'],
          ['Review in a PR', 'No', 'Yes: anyone can read the SQL that is about to run'],
        ]),

        h('2. Configuring Flyway with Spring Boot 4'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-flyway</artifactId>        <!-- Boot 4: the starter is REQUIRED, the flyway-core library alone is not enough -->
</dependency>
<dependency>
  <groupId>org.flywaydb</groupId>
  <artifactId>flyway-database-postgresql</artifactId>        <!-- Flyway splits per-DB support into modules; add it if it reports a missing PostgreSQL module -->
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-flyway-test</artifactId>   <!-- if you test migrations -->
  <scope>test</scope>
</dependency>
`, { lang: 'xml' }),
        note('In Boot 4, if you only declare the <code>flyway-core</code> library as before, <strong>Flyway will not run automatically</strong>: you must use <code>spring-boot-starter-flyway</code> (likewise <code>spring-boot-starter-liquibase</code>). This is a consequence of modularizing auto-configuration (lesson 31). If Flyway says it does not support PostgreSQL, add the <code>flyway-database-postgresql</code> module as above.'),
        code(J`
spring:
  flyway:
    enabled: true
    locations: classpath:db/migration         # the default
  jpa:
    hibernate:
      ddl-auto: validate                       # Hibernate only checks; Flyway is the one that changes the schema
`, { lang: 'yaml' }),
        p('When the application starts, Flyway runs <strong>before</strong> JPA: it applies any missing migrations and only then lets Hibernate <code>validate</code>.'),

        h('3. Writing migrations'),
        code(J`
src/main/resources/db/migration/
├── V1__init_schema.sql
├── V2__add_item_isbn.sql
├── V3__unique_open_loan_per_item.sql
└── R__report_views.sql                       # R = repeatable: re-runs whenever its content (checksum) changes
`, { lang: 'text' }),
        p('Naming convention: <code>V</code> + <strong>version</strong> + <strong>two underscores</strong> + description: <code>V1__init_schema.sql</code>, <code>V2.1__add_index.sql</code>. Versions are compared <em>numerically</em> (V10 comes after V2), not alphabetically.'),
        code(J`
-- V1__init_schema.sql
CREATE TABLE members (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email       VARCHAR(255) NOT NULL UNIQUE,
    name        VARCHAR(100) NOT NULL,
    status      VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    version     BIGINT       NOT NULL DEFAULT 0
);

CREATE TABLE authors (
    id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name  VARCHAR(200) NOT NULL
);

CREATE TABLE items (
    id         UUID PRIMARY KEY,
    title      VARCHAR(200) NOT NULL,
    loan_days  INT NOT NULL CHECK (loan_days BETWEEN 1 AND 90),
    version    BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE item_authors (
    item_id    UUID   NOT NULL REFERENCES items(id)   ON DELETE CASCADE,
    author_id  BIGINT NOT NULL REFERENCES authors(id),
    PRIMARY KEY (item_id, author_id)
);

CREATE TABLE loans (
    id           UUID PRIMARY KEY,
    member_id    BIGINT NOT NULL REFERENCES members(id),
    item_id      UUID   NOT NULL REFERENCES items(id),
    borrowed_on  DATE   NOT NULL,
    due_on       DATE   NOT NULL,
    returned_on  DATE
);

CREATE INDEX idx_loans_member ON loans (member_id);          -- foreign keys: PostgreSQL does not create an index automatically (lesson 26)
CREATE INDEX idx_loans_item   ON loans (item_id);
`, { lang: 'sql' }),
        code(J`
-- V2__add_item_isbn.sql
ALTER TABLE items ADD COLUMN isbn VARCHAR(20);
CREATE UNIQUE INDEX uq_items_isbn ON items (isbn) WHERE isbn IS NOT NULL;
`, { lang: 'sql' }),
        code(J`
-- V3__unique_open_loan_per_item.sql
CREATE UNIQUE INDEX uq_open_loan_per_item ON loans (item_id) WHERE returned_on IS NULL;
`, { lang: 'sql' }),

        h('4. Rules you must not break'),
        warn('<strong>Never edit a migration file that has been applied in any environment.</strong> Flyway stores a <em>checksum</em> of each file; editing a file makes the checksum differ and the next startup is rejected (<code>Migration checksum mismatch</code>). Need a change? Write a <strong>new</strong> migration (V4…) that fixes it going forward.'),
        ul([
          '<strong>Forward-only:</strong> there is no "undo". To reverse a change that has already run, write a new migration that inverts it. Plan a backup before risky changes.',
          '<strong>One purpose per migration</strong>, small and easy to review; DDL (structure changes) and large data changes should be kept separate.',
          '<strong>PostgreSQL runs each migration in a transaction</strong>: if it fails midway the whole file is rolled back. Some statements (for example <code>CREATE INDEX CONCURRENTLY</code>) cannot run inside a transaction: that script needs separate configuration (see the Flyway docs on <code>executeInTransaction</code>).',
          '<strong>Two branches that both add migrations</strong> with duplicate/interleaved version numbers cause conflicts on merge. Agree on a numbering rule (for example timestamps <code>V20261204_1530__…</code>) or run a migration check in CI.',
          '<strong>An environment that already has data</strong> (an old database that never used Flyway)? Use <code>spring.flyway.baseline-on-migrate=true</code> with <code>baseline-version</code> to mark "already at version X".',
        ]),

        h('5. Migrations that are safe for zero-downtime deployment'),
        p('During a deployment, <strong>old code and new code run side by side for a while</strong> (rolling update, lesson 67), and both share one database. Migrations must be <em>backward compatible</em> with the old code. The <strong>expand → migrate → contract</strong> pattern splits a breaking change into safe steps:'),
        table(['Step', 'Migration', 'Code'], [
          ['1. <strong>Expand</strong>', 'Add the new column <code>full_name</code> (nullable)', 'Old code keeps working normally (it does not know about the new column)'],
          ['2. <strong>Dual write</strong>', 'Backfill old data into the new column in batches', 'Deploy new code that writes both columns and reads the new one'],
          ['3. <strong>Contract</strong>', 'Once every instance runs the new code and it is verified: set <code>NOT NULL</code>, drop the old column <code>name</code>', 'Code uses only the new column'],
        ]),
        ul([
          '<strong>Renaming a column/table</strong> directly breaks old code immediately: replace it with add new → copy → drop old across multiple releases.',
          '<strong>Adding a <code>NOT NULL</code> column without a default value</strong> to a table that already has data fails; add a nullable column, backfill, and only then set <code>NOT NULL</code>.',
          '<strong>Large tables:</strong> <code>ALTER TABLE</code> and index creation can lock the table for a long time. Create indexes with <code>CONCURRENTLY</code>, backfill in small batches, and try it on a copy of real data first.',
        ]),

        h('6. Liquibase and a comparison'),
        code(J`
# db/changelog/db.changelog-master.yaml
databaseChangeLog:
  - changeSet:
      id: 1-create-members
      author: an
      changes:
        - createTable:
            tableName: members
            columns:
              - column: { name: id,    type: BIGINT, autoIncrement: true, constraints: { primaryKey: true } }
              - column: { name: email, type: VARCHAR(255), constraints: { nullable: false, unique: true } }
      rollback:
        - dropTable: { tableName: members }
`, { lang: 'yaml', title: 'Liquibase: a YAML changelog' }),
        table(['', 'Flyway', 'Liquibase'], [
          ['How you write it', 'Plain SQL files (or Java)', 'YAML/XML/JSON/SQL changelogs describing changes abstractly'],
          ['Learning curve', 'Low: anyone who knows SQL can use it', 'Higher'],
          ['Rollback', 'The free edition has no automatic undo', 'You can declare <code>rollback</code> for each changeset'],
          ['Database independence', 'Write SQL per DB', 'Abstracted: one changelog for many DBs'],
          ['Boot 4', '<code>spring-boot-starter-flyway</code>', '<code>spring-boot-starter-liquibase</code>'],
        ]),
        tip('For most projects that use a single type of database, <strong>Flyway + plain SQL</strong> is the simplest and most readable choice. Pick Liquibase when you need to support several DBs from one source or want declarative rollback built in.'),
        note('Migrations must also be <strong>tested</strong>: run all migrations on a real PostgreSQL and then let Hibernate <code>validate</code> (lesson 46 does this with Testcontainers). This step catches "entity does not match schema" errors in CI instead of at deployment time.'),
      ],
      summary: [
        'The schema must be versioned like code: migrations run in order, exactly once, with a history.',
        'Boot 4: use <code>spring-boot-starter-flyway</code> (not just <code>flyway-core</code>); <code>ddl-auto: validate</code>.',
        'File names <code>V&lt;number&gt;__description.sql</code>; never edit an applied migration; forward-only.',
        'Expand → migrate → contract for breaking changes without downtime; be careful with large tables.',
        'Flyway (plain SQL) for simplicity; Liquibase when you need abstraction/declarative rollback.',
      ],
      exercises: [
        { title: 'Your first migration', desc: 'Add <code>spring-boot-starter-flyway</code>, create <code>V1__init_schema.sql</code> as above for an empty database, and enable <code>ddl-auto: validate</code>. Start the app and look at the <code>flyway_schema_history</code> table.', hint: 'If you created the tables by hand earlier, drop the database or use a baseline.' },
        { title: 'Edit an applied migration', desc: 'Change a single character in <code>V1__init_schema.sql</code> after it has been applied, restart and read the checksum error. Revert the file and add <code>V2</code> to achieve the same goal the right way.', hint: 'Every team hits this error at least once.' },
        { title: 'Rename a column safely', desc: 'On the <code>members</code> table, rename the column <code>name</code> to <code>full_name</code> using the expand → migrate → contract pattern across 3 migrations, and describe the Java code that must change at each step.', hint: 'Between steps 1 and 3, both the old and new code must work against the same database.' },
        { title: 'Large data', desc: 'Generate 1 million rows into <code>loans</code>. Add a column <code>fine_cents INT NOT NULL DEFAULT 0</code> and an index in a safe way; measure the time and compare regular index creation with <code>CONCURRENTLY</code> (a script run outside a transaction).', hint: 'Use <code>generate_series(1, 1000000)</code> to generate the data (lesson 26).' },
      ],
      quiz: [
        { q: 'You edit the contents of <code>V1__init.sql</code>, which has already run in the test environment. What happens on the next startup?', options: ['Flyway re-runs the file automatically', 'Flyway reports a checksum mismatch and refuses to start', 'Nothing', 'Flyway drops the database'], answer: 1, explain: 'The checksum of an applied migration is stored. To change something, add a new migration.' },
        { q: 'In Spring Boot 4, why can adding only <code>flyway-core</code> cause migrations not to run?', options: ['Flyway was removed', 'Auto-configuration is modularized: you need <code>spring-boot-starter-flyway</code>', 'It needs Gradle', 'It needs Java 25'], answer: 1, explain: 'Flyway\'s auto-configuration lives in its own module, which is pulled in through the starter.' },
        { q: 'What is the "expand → migrate → contract" pattern used for?', options: ['Speeding up queries', 'Making breaking schema changes while old and new code run side by side during deployment', 'Backing up the database', 'Creating indexes'], answer: 1, explain: 'It splits the change into backward-compatible steps, so deployment has no downtime.' },
        { q: 'Which value of <code>spring.jpa.hibernate.ddl-auto</code> is appropriate when Flyway manages the schema?', options: ['<code>create-drop</code>', '<code>update</code>', '<code>validate</code> (or <code>none</code>)', '<code>create</code>'], answer: 2, explain: 'Hibernate only checks that the schema matches the entities and does not change the database.' },
      ],
    },

  });
})();

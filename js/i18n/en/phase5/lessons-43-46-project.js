(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 43 ───────────────────────── */
    43: {
      time: '90 min', level: 'Intermediate',
      goals: [
        'Use JdbcClient to run SQL directly, with parameters and result mapping to records',
        'Understand the philosophy of Spring Data JDBC (aggregates, simplicity, no lazy loading) and when to choose it',
        'Pick the right tool among JPA, Spring Data JDBC, and JdbcClient for each kind of task',
        'Combine JPA (writes) with JdbcClient (reports) in the same transaction and avoid the pitfalls',
      ],
      blocks: [
        h('1. When JPA is not the best tool'),
        p('JPA is very convenient for CRUD on an object model. But for <strong>reports, statistics, and queries with many JOINs/window functions</strong> (lesson 26), JPQL is restrictive and you still have to "translate" back to SQL to understand what it does. In that case the simplest approach is to write <strong>the SQL itself</strong>, with safe parameter binding and concise result mapping. That is the job of <code>JdbcClient</code>.'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-jdbc</artifactId>            <!-- only needed if you do NOT use the data-jpa starter; the JPA starter already pulls in JDBC -->
</dependency>
`, { lang: 'xml' }),

        h('2. JdbcClient'),
        p('<code>JdbcClient</code> (Spring Framework 6.1+) is a modern <em>fluent</em> API that replaces most of what you would write with <code>JdbcTemplate</code>/<code>NamedParameterJdbcTemplate</code>. Boot auto-configures a <code>JdbcClient</code> bean for you to inject.'),
        code(J`
public record TopItem(UUID id, String title, long loanCount) { }

@Repository
class ReportRepository {
    private final JdbcClient jdbc;

    ReportRepository(JdbcClient jdbc) { this.jdbc = jdbc; }

    List<TopItem> topItems(int limit) {
        return jdbc.sql("""
                SELECT i.id, i.title, COUNT(*) AS loan_count
                FROM loans l
                JOIN items i ON i.id = l.item_id
                GROUP BY i.id, i.title
                ORDER BY loan_count DESC
                LIMIT :limit
                """)
            .param("limit", limit)                  // named parameter: safe against SQL injection (lesson 26)
            .query(TopItem.class)                   // maps by column name: loan_count → loanCount
            .list();
    }
}
`, { title: 'ReportRepository.java' }),
        table(['Method', 'Meaning'], [
          ['<code>.sql("…")</code>', 'Start with a SQL statement (text blocks fit well, lesson 5)'],
          ['<code>.param("name", value)</code> / <code>.params(Map)</code>', 'Named parameters (<code>:name</code>) or positional ones (<code>?</code>)'],
          ['<code>.query(Record.class)</code> / <code>.query(rowMapper)</code>', 'Choose how each result row is mapped'],
          ['<code>.list()</code>, <code>.set()</code>, <code>.stream()</code>', 'Return a list, a set, or a stream (must be closed)'],
          ['<code>.single()</code>, <code>.optional()</code>', 'Exactly one result / possibly none (<code>Optional</code>)'],
          ['<code>.update()</code>', 'INSERT/UPDATE/DELETE, returns the number of affected rows'],
        ]),
        code(J`
// A single value
long overdue = jdbc.sql("SELECT COUNT(*) FROM loans WHERE returned_on IS NULL AND due_on < :today")
        .param("today", LocalDate.now(clock))
        .query(Long.class).single();

// Possibly absent
Optional<Member> m = jdbc.sql("SELECT id, name, email FROM members WHERE email = :email")
        .param("email", email)
        .query(MemberRow.class).optional();

// Write
int rows = jdbc.sql("UPDATE items SET loan_days = :days WHERE id = :id")
        .param("days", 21).param("id", itemId)
        .update();

// Retrieve the auto-generated key
var keys = new GeneratedKeyHolder();
jdbc.sql("INSERT INTO authors (name) VALUES (:name)").param("name", "Robert Martin").update(keys, "id");
long newId = keys.getKey().longValue();
`),
        warn('For bulk INSERT/UPDATE/DELETE (thousands of rows), use <code>JdbcTemplate.batchUpdate</code> or <code>NamedParameterJdbcTemplate.batchUpdate</code> to send them in batches; <code>JdbcClient</code> is meant for individual statements. Always <strong>parameterize</strong>; never concatenate strings into SQL.'),
        tip('<code>query(Record.class)</code> maps columns by <em>name</em> and understands the <code>snake_case</code> → <code>camelCase</code> convention. If a column name does not match the record component name, set an alias in the SQL (<code>COUNT(*) AS loan_count</code>) instead of writing a manual <code>RowMapper</code>.'),
        code(J`
// Advanced report with a window function (lesson 26): loans per month and the running total
public record MonthlyLoans(LocalDate month, long loans, long cumulative) { }

List<MonthlyLoans> monthly() {
    return jdbc.sql("""
            WITH per_month AS (
                SELECT date_trunc('month', borrowed_on)::date AS month, COUNT(*) AS loans
                FROM loans GROUP BY 1
            )
            SELECT month, loans, SUM(loans) OVER (ORDER BY month) AS cumulative
            FROM per_month
            ORDER BY month
            """)
        .query(MonthlyLoans.class).list();
}
`),

        h('3. Spring Data JDBC'),
        p('<strong>Spring Data JDBC</strong> gives you repositories similar to Spring Data JPA but with a <em>deliberately simple</em> model: no persistence context, no dirty checking, no lazy loading, no first-level cache. Every operation is a predictable SQL statement.'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-data-jdbc</artifactId>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-data-jdbc-test</artifactId>
  <scope>test</scope>
</dependency>
`, { lang: 'xml' }),
        code(J`
@Table("authors")
public record Author(@Id Long id, String name) { }                  // an entity can be an immutable record

public interface AuthorRepository extends ListCrudRepository<Author, Long> {
    List<Author> findByNameContainingIgnoreCase(String part);

    @Query("SELECT * FROM authors WHERE name ILIKE :q ORDER BY name")
    List<Author> search(@Param("q") String q);
}

Author saved = authors.save(new Author(null, "Robert Martin"));      // null id → INSERT; returns a NEW instance with the id
`),
        p('The biggest difference is the concept of an <strong>aggregate</strong> (lesson 23, DDD in lesson 71): you save and load <em>the whole cluster</em> through the <em>aggregate root</em>:'),
        code(J`
@Table("orders")
public record Order(@Id Long id,
                    Long customerId,
                    @MappedCollection(idColumn = "order_id") Set<OrderLine> lines) { }

@Table("order_lines")
public record OrderLine(String productName, int quantity) { }        // has no repository of its own

// save(order) → saves the Order and ALL of its OrderLines; on update, the child rows are deleted and re-inserted
`),
        ul([
          'There is no object-style <code>@ManyToOne</code> between aggregates: reference by <strong>id</strong> (<code>Long customerId</code>) or <code>AggregateReference</code>. This forces clear boundaries.',
          'Every <code>save</code> on an aggregate writes the whole cluster: aggregates should be <em>small</em>; do not put large collections inside.',
          'Everything is explicit: if you want related data, you query for it. There is no "hidden" N+1 because there is no lazy loading.',
        ]),
        note('Spring Data JDBC also has AOT repositories and shares the same transaction system (<code>@Transactional</code>, lesson 41) with JPA.'),

        h('4. Which tool to choose?'),
        table(['', 'Spring Data JPA (Hibernate)', 'Spring Data JDBC', 'JdbcClient'], [
          ['Model', 'Object graph, persistence context', 'Aggregates, simple SQL', 'No model: SQL + mapping'],
          ['Lazy loading / dirty checking', 'Yes (powerful but prone to N+1, complex)', 'No', 'No'],
          ['First-level cache', 'Yes', 'No', 'No'],
          ['SQL predictability', 'Medium (you need to read the logs)', 'High', 'Absolute (you write it)'],
          ['Best suited for', 'Rich CRUD, complex domain models, leveraging the ecosystem', 'Clear aggregates, teams that want simplicity', 'Reports, complex queries, batches, specific optimizations'],
          ['Learning curve', 'Steep', 'Low', 'Lowest'],
        ]),
        tip('In practice you often combine them: <strong>JPA</strong> for writes and for reads that follow the domain model, <strong>JdbcClient</strong> for reporting and complex read queries. There is no rule that forces one tool for the whole application.'),
        h3('Mixing JPA and JdbcClient in the same transaction'),
        p('With JPA, <code>JpaTransactionManager</code> shares the connection with <code>JdbcClient</code> within the same transaction, so both see the same committed data. But there are two pitfalls:'),
        code(J`
@Transactional
public void borrowAndReport(…) {
    loans.save(new Loan(…));                         // JPA: the change is still in the persistence context, the INSERT has NOT run yet

    entityManager.flush();                           // force JPA to push the INSERT first…
    long open = jdbcReports.countOpenLoans();        // …so that JdbcClient can see the newly added row

    jdbc.sql("UPDATE items SET … WHERE …").update();  // a JDBC write bypasses the persistence context
    entityManager.clear();                           // …so already-loaded entities may be "stale": clear the first-level cache if you will read them again
}
`),
        warn('<strong>JPA writes lazily (flush at commit or before a query)</strong> and <strong>JdbcClient knows nothing about the persistence context</strong>: writing with one and reading with the other inside the same transaction can give "stale" results. Call <code>flush()</code> before querying with JDBC and <code>clear()</code> after writing with JDBC, or simply use JdbcClient only for <strong>reading reports</strong>.'),
      ],
      summary: [
        '<code>JdbcClient</code>: parameterized SQL + record mapping; great for reports and complex queries.',
        'Spring Data JDBC: aggregates, no lazy loading, no dirty checking; predictable SQL.',
        'Choose by task: JPA for CRUD with a rich model, JDBC/JdbcClient for reports and SQL control.',
        'Mixing JPA + JDBC: remember <code>flush()</code>/<code>clear()</code> around the boundary between the two.',
      ],
      exercises: [
        { title: 'Reports with JdbcClient', desc: 'Use JdbcClient to write three reports for the Library: the top 5 most borrowed items, the list of overdue loans per member (with days late), and loans per month with a running total. Map each report to a <code>record</code>.', hint: 'Days late: <code>(:today - due_on)</code> with the <code>date</code> type gives an integer result in PostgreSQL.' },
        { title: 'Spring Data JDBC for an aggregate', desc: 'Add the tables <code>reading_lists</code> and <code>reading_list_items</code> and model them with Spring Data JDBC (aggregate root + <code>@MappedCollection</code>). Observe the SQL when updating a list (delete and re-insert).', hint: 'Enable the log <code>org.springframework.jdbc.core=DEBUG</code> to see the SQL.' },
        { title: 'The flush trap', desc: 'In one transaction: <code>save</code> a Loan with JPA and then count loans with JdbcClient <em>without</em> flushing, then repeat with <code>flush()</code>. Explain the difference.', hint: 'The first result is missing one row because the INSERT has not been sent yet.' },
        { title: 'Compare the three tools', desc: 'Implement the same query, "member name and the number of items currently borrowed", with a JPQL DTO, with a Spring Data JDBC <code>@Query</code>, and with JdbcClient. Compare code length, the generated SQL, and how easy each is to optimize.', hint: 'Note that JPQL does not support some advanced window function syntax.' },
      ],
      quiz: [
        { q: 'Which situation suits <code>JdbcClient</code> best?', options: ['Simple CRUD for one entity', 'Reports with many JOINs/window functions using SQL you control', 'Lazy loading of relationships', 'Optimistic locking'], answer: 1, explain: 'JdbcClient lets you write plain SQL with safe parameter binding and concise result mapping.' },
        { q: 'What is the defining characteristic of Spring Data JDBC compared with JPA?', options: ['Stronger lazy loading', 'No persistence context, no dirty checking, no lazy loading: every operation is predictable SQL', 'It only runs with H2', 'It does not support records'], answer: 1, explain: 'Deliberate simplicity: an aggregate is saved/loaded as a whole through the aggregate root.' },
        { q: 'Within the same transaction, why might <code>JdbcClient</code> sometimes not see a row you just <code>save()</code>d with JPA?', options: ['Because it is a different database', 'Because JPA has not yet flushed the INSERT to the database', 'Because JdbcClient only reads the cache', 'Because a restart is required'], answer: 1, explain: 'JPA writes lazily; call <code>flush()</code> before querying with JDBC.' },
      ],
    },

    /* ───────────────────────── LESSON 44 ───────────────────────── */
    44: {
      time: '110 min', level: 'Advanced',
      goals: [
        'Understand the role of caching and when NOT to cache',
        'Use the Spring Cache abstraction: @Cacheable, @CachePut, @CacheEvict, key, conditions, sync',
        'Configure Redis as a cache (TTL, key prefix, serializer) and use Redis directly for other problems',
        'Recognize and handle: invalidation, cache stampede, cache penetration, stale data, proxy pitfalls',
      ],
      blocks: [
        h('1. What caching is for, and what it costs'),
        p('A <strong>cache</strong> stores expensive results (DB queries, API calls) in a fast-access place so they can be reused next time. In exchange you take on the hardest problem in the system: <strong>stale data</strong>.'),
        table(['Worth caching', 'Not worth caching (or be careful)'], [
          ['Read-heavy, rarely changing data (catalogs, configuration, product info)', 'Constantly changing data or data that must be absolutely accurate (balances, final stock counts)'],
          ['Expensive computation/query results', 'Per-user data stored under a shared key (data leak!)'],
          ['Responses from external APIs with rate limits', 'When you have not yet measured a performance problem: premature optimization adds complexity'],
        ]),
        tip('Rule of thumb: <strong>measure first, cache second</strong>. Often a proper index or fixing N+1 (lesson 40) gives you more than a cache, with no stale-data risk.'),

        h('2. The Spring Cache abstraction'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-cache</artifactId>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-data-redis</artifactId>        <!-- where the cache is stored: Redis -->
</dependency>
`, { lang: 'xml' }),
        code(J`
@Configuration
@EnableCaching                                         // enables cache annotation processing (via proxies, lesson 22)
class CacheConfig { }

@Service
class ItemQueryService {

    @Cacheable(cacheNames = "items", key = "#id", unless = "#result == null")
    @Transactional(readOnly = true)
    public ItemResponse get(UUID id) {                 // first call: runs the method; later calls: served from the cache, the method does NOT run
        return repo.findById(id).map(this::toResponse).orElseThrow(() -> new ItemNotFoundException(id));
    }

    @CachePut(cacheNames = "items", key = "#result.id()")
    @Transactional
    public ItemResponse update(UUID id, UpdateItemRequest req) {     // always runs, then WRITES the new result into the cache
        …
    }

    @CacheEvict(cacheNames = "items", key = "#id")
    @Transactional
    public void delete(UUID id) { … }                  // removes the entry from the cache

    @CacheEvict(cacheNames = "items", allEntries = true)
    public void clearAll() { }
}
`, { title: 'ItemQueryService.java' }),
        table(['Annotation', 'Behavior'], [
          ['<code>@Cacheable</code>', 'If the entry is in the cache, return it right away and <strong>skip the method</strong>; otherwise run the method and store the result'],
          ['<code>@CachePut</code>', 'Always run the method and update the cache with the result'],
          ['<code>@CacheEvict</code>', 'Remove one entry (or all with <code>allEntries = true</code>)'],
          ['<code>@Caching</code>', 'Combine several cache operations on one method'],
          ['<code>@CacheConfig(cacheNames = …)</code>', 'Class-level defaults'],
        ]),
        ul([
          '<code>key</code>: a SpEL expression, for example <code>"#id"</code>, <code>"#req.memberId + \':\' + #req.itemId"</code>. By default the method parameters are used; set it explicitly when there are several parameters.',
          '<code>condition</code>: cache only when true (evaluated <em>before</em> the call); <code>unless</code>: do not cache when true (evaluated <em>after</em>, with access to <code>#result</code>).',
          '<code>sync = true</code>: when many threads miss the cache at once, only <strong>one</strong> thread computes and the others wait (guards against a <em>cache stampede</em>).',
        ]),
        warn('The cache works through a <strong>proxy</strong>, so it hits the same pitfall as in lessons 22/41: <code>this.get(id)</code> inside the same class <em>does not go through the cache</em>; <code>private</code> methods are ineffective too. Call from another bean.'),

        h('3. Configuring Redis'),
        code(J`
docker run --name redis -p 6379:6379 -d redis:7-alpine
docker exec -it redis redis-cli ping            # → PONG
`, { lang: 'bash' }),
        code(J`
spring:
  data:
    redis:
      host: localhost
      port: 6379
      # password: §{REDIS_PASSWORD}           # production: set a password/TLS, do not expose the port to the Internet
  cache:
    type: redis
    redis:
      time-to-live: 10m                       # every entry expires automatically after 10 minutes
      cache-null-values: false                # do not store null (see cache penetration)
      key-prefix: "library::"
      use-key-prefix: true
`, { lang: 'yaml' }),
        note('Boot uses the <strong>Lettuce</strong> client by default. The connection properties are still <code>spring.data.redis.*</code>; in Boot 4 the starter is named <code>spring-boot-starter-data-redis</code> with the test starter <code>spring-boot-starter-data-redis-test</code>, and <code>spring-boot-starter-cache</code> comes with <code>spring-boot-starter-cache-test</code>.'),
        h3('Serialization'),
        p('Redis stores bytes. By default <code>RedisCacheManager</code> uses <strong>JDK serialization</strong>: DTOs must <code>implements Serializable</code>, the data in Redis is hard to read, and <em>changing a class structure breaks reads of old cache entries</em> when you deploy a new version. It is usually better to switch to <strong>JSON</strong> and set a separate TTL per cache:'),
        code(J`
@Bean
RedisCacheManagerBuilderCustomizer cacheCustomizer() {
    var defaults = RedisCacheConfiguration.defaultCacheConfig()
            .entryTtl(Duration.ofMinutes(10))
            .disableCachingNullValues()
            .serializeValuesWith(RedisSerializationContext.SerializationPair.fromSerializer(RedisSerializer.json()));

    return builder -> builder
            .cacheDefaults(defaults)
            .withCacheConfiguration("items", defaults.entryTtl(Duration.ofMinutes(5)))      // separate TTL
            .withCacheConfiguration("reports", defaults.entryTtl(Duration.ofHours(1)));
}
`),
        warn('The exact names and packages of the JSON serializer classes change between Spring Data Redis / Jackson versions (Boot 4 uses Jackson 3, lesson 36), and the import of <code>RedisCacheManagerBuilderCustomizer</code> may also differ from Boot 3: let the IDE suggest it and cross-check the Spring Data Redis documentation. Also do not enable "default typing", which lets arbitrary class names be embedded in cached data, when Redis could be tampered with (lesson 36).'),

        h('4. Using Redis directly'),
        p('Redis is not just a cache: it is an in-memory data structure store with atomic operations and high speed.'),
        table(['Structure', 'Example use'], [
          ['String (<code>opsForValue</code>)', 'Single values, counters (<code>INCR</code>), flags, temporary tokens with a TTL'],
          ['Hash (<code>opsForHash</code>)', 'Small objects with many fields'],
          ['List (<code>opsForList</code>)', 'Simple queues'],
          ['Set (<code>opsForSet</code>)', 'Unique sets (who has seen it), intersection/union'],
          ['Sorted Set (<code>opsForZSet</code>)', 'Leaderboards, time-ordered priority queues'],
          ['Pub/Sub, Streams', 'Real-time notifications (covered further in lessons 54–55)'],
        ]),
        code(J`
@Service
class RateLimiter {
    private final StringRedisTemplate redis;
    private final Clock clock;
    RateLimiter(StringRedisTemplate redis, Clock clock) { this.redis = redis; this.clock = clock; }

    /** Allows at most 100 requests/minute per client. */
    boolean allow(String clientId) {
        long minute = clock.instant().getEpochSecond() / 60;
        String key = "rate:" + clientId + ":" + minute;
        Long count = redis.opsForValue().increment(key);           // atomic: safe across multiple instances
        if (count != null && count == 1) {
            redis.expire(key, Duration.ofSeconds(70));              // clean up old keys
        }
        return count != null && count <= 100;
    }
}
`, { title: 'Rate limiting with INCR + EXPIRE' }),
        note('The example above is enough to understand the principle. In production, <code>increment</code> followed by <code>expire</code> are two separate commands (if the process dies in between, the key may end up without a TTL); combine them with a Lua script or use a dedicated library. Redis is also used for <strong>shared sessions</strong> across multiple instances (<code>spring-boot-starter-session-data-redis</code>) and for <strong>distributed locks</strong>: distributed locks are very easy to get wrong, so use a proven library (Redisson…) and always set a TTL.'),

        h('5. Cache pitfalls'),
        table(['Problem', 'Description', 'How to handle it'], [
          ['<strong>Stale data</strong>', 'The DB is updated but the cache still holds the old copy', 'Short TTL; <code>@CacheEvict</code>/<code>@CachePut</code> on writes; deliberately accept some delay'],
          ['<strong>Evict before commit</strong>', 'The cache is cleared before the transaction commits; another thread reads the DB (old copy) and reloads the cache', 'Evict <em>after commit</em> (<code>@TransactionalEventListener(AFTER_COMMIT)</code>, lesson 41); use TTL as a safety net'],
          ['<strong>Cache stampede</strong>', 'A hot entry expires and thousands of requests recompute it at once', '<code>sync = true</code>; TTL with random "jitter"; warm the cache'],
          ['<strong>Cache penetration</strong>', 'Repeated queries for a nonexistent key hit the DB every time', 'Cache the "not found" result with a very short TTL, or use a Bloom filter; rate limiting'],
          ['<strong>Wrong key/data leak</strong>', 'The key does not include the tenant/user, so one person sees another\'s data', 'Design keys carefully; test'],
          ['<strong>Mutable objects</strong>', 'Modifying an object taken from the cache (local cache) changes the shared data for everyone', 'Cache immutable DTOs (records)'],
          ['<strong>Redis full</strong>', 'Out of memory', 'Set <code>maxmemory</code> + an eviction policy (<code>allkeys-lru</code>); TTL on every key'],
        ]),
        h3('Local cache with Caffeine'),
        code(J`
spring:
  cache:
    type: caffeine
    caffeine:
      spec: maximumSize=1000,expireAfterWrite=5m          # requires the extra library com.github.ben-manes.caffeine:caffeine
`, { lang: 'yaml' }),
        p('A cache in the memory of <em>the JVM itself</em>: the fastest (no network) but <strong>each instance has its own copy</strong>, so multiple instances may briefly see different data. A two-level model (a small Caffeine cache right in front of Redis) balances speed and sharing.'),
        tip('Verify that the cache actually helps: Actuator/Micrometer exposes cache metrics (lesson 61: look for the metric <code>cache.gets</code> with the tag <code>result=hit/miss</code>). A cache with a low hit rate only makes the code more complicated.'),
      ],
      summary: [
        'A cache trades stale data for speed: measure first, cache second; fix N+1/indexes before caching.',
        '<code>@Cacheable</code>/<code>@CachePut</code>/<code>@CacheEvict</code> + <code>@EnableCaching</code>; watch the key, TTL, and <code>sync</code>; it works through proxies.',
        'Redis: TTL, key prefix, no nulls; JSON serializer instead of JDK; can be used directly for counting, rate limiting, sessions.',
        'The pitfalls: stale data, evict before commit, stampede, penetration, wrong keys, mutable objects, full Redis.',
      ],
      exercises: [
        { title: 'Cache item details', desc: 'Run Redis with Docker, cache <code>GET /api/items/{id}</code> with a 5-minute TTL, and evict on update/delete. Prove with the SQL log that the second call does not hit the DB, and use <code>redis-cli keys "*"</code> to view the keys.', hint: 'Use <code>redis-cli ttl "library::items::&lt;id&gt;"</code> to see the remaining time.' },
        { title: 'The cache self-invocation trap', desc: 'Call a <code>@Cacheable</code> method from another method in the same class and prove the cache does not work; fix it by extracting a separate bean.', hint: 'Same root cause as <code>@Transactional</code> (lesson 41).' },
        { title: 'Stampede', desc: 'Write a test that runs 200 virtual threads all calling the same key that is not yet cached (the method simulates a 500 ms delay). Count how many times the real method runs with <code>sync = false</code> and with <code>sync = true</code>.', hint: 'Use an <code>AtomicInteger</code> to count executions inside the method.' },
        { title: 'Rate limiter', desc: 'Implement <code>RateLimiter</code> with Redis and apply it with a <code>Filter</code> for <code>/api/**</code>: more than 100 requests/minute returns <code>429</code> with <code>Retry-After</code> (Problem Details).', hint: 'Test it with a curl loop; lesson 27 covers 429 and Retry-After.' },
      ],
      quiz: [
        { q: 'What happens to a <code>@Cacheable</code> method when the entry is already in the cache?', options: ['The method still runs and then updates the cache', 'The method is skipped and the cached value is returned', 'It throws an exception', 'It clears the cache'], answer: 1, explain: '<code>@Cacheable</code> intercepts the call and returns the stored result; only <code>@CachePut</code> always runs the method.' },
        { q: 'Why should you set a TTL on a cache?', options: ['To make Redis faster', 'As a safety net that bounds how long stale data lives and prevents running out of memory', 'It is required by Spring', 'To generate keys'], answer: 1, explain: 'Even with eviction, bugs or races can still leave stale data; a TTL limits the damage.' },
        { q: 'What problem does <code>sync = true</code> on <code>@Cacheable</code> help prevent?', options: ['Cache penetration', 'Cache stampede: only one thread computes on a cache miss and the others wait', 'Serialization', 'Memory leaks'], answer: 1, explain: 'It prevents many requests from recomputing a hot entry that has just expired.' },
        { q: 'Why can the default JDK serializer of the Redis cache cause problems when deploying a new version?', options: ['It is slow', 'Changing the class structure makes old cached data unreadable', 'It does not support records', 'It has no TTL'], answer: 1, explain: 'Serialized data is tied to the class structure; use stable JSON and/or flush the cache on major changes.' },
      ],
    },

    /* ───────────────────────── LESSON 45 ───────────────────────── */
    45: {
      time: '80 min', level: 'Advanced (optional)',
      goals: [
        'Understand "polyglot persistence" and when NoSQL is genuinely justified; the default is still PostgreSQL',
        'Use Spring Data MongoDB: documents, repositories, indexes/TTL, and the Boot 4 notes',
        'Understand the role of Elasticsearch (full-text search) and how to keep it in sync with the primary database',
        'Know the search options inside PostgreSQL before adding a new system',
      ],
      blocks: [
        h('1. When do you need NoSQL?'),
        p('Every new storage system is one more thing to operate, back up, secure, monitor, and synchronize. <strong>Default to PostgreSQL</strong>: it handles relations, JSON (<code>jsonb</code>), full-text search, simple queues… far better than many people think. Add another system only when there is a clear, measured need.'),
        table(['Need', 'Commonly used tool', 'Notes'], [
          ['Relations, transactions, integrity constraints', '<strong>PostgreSQL</strong>', 'The default for core business data'],
          ['Cache, counters, sessions, lightweight queues', 'Redis (lesson 44)', 'Temporary, fast data'],
          ['Flexible documents, heavy writes, constantly changing schema', 'MongoDB', 'Event logs, content, configuration'],
          ['Full-text search, ranking, suggestions', 'Elasticsearch / OpenSearch', 'It is a search index, <em>not</em> the source of truth'],
          ['Large time series, analytics', 'TimescaleDB, ClickHouse…', 'Outside the scope of this course'],
        ]),
        warn('<strong>Do not choose NoSQL just because it is "fast" or "modern".</strong> You will lose JOINs, multi-document transactions (with conditions), foreign key constraints, and the SQL reporting tools your whole team knows. The right question is: <em>which query can PostgreSQL not satisfy?</em>'),

        h('2. MongoDB'),
        p('MongoDB stores JSON-like (BSON) <strong>documents</strong> in <em>collections</em>. Each document can have a different, nested structure.'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-data-mongodb</artifactId>
</dependency>
`, { lang: 'xml' }),
        code(J`
spring:
  mongodb:                                    # Boot 4: the connection now lives under spring.mongodb.* (previously spring.data.mongodb.*)
    uri: mongodb://localhost:27017/library
    representation:
      uuid: standard                          # Boot 4/Spring Data MongoDB no longer default the UUID representation: set it explicitly
  data:
    mongodb:
      auto-index-creation: true               # automatically create indexes declared by annotations (off by default)
`, { lang: 'yaml' }),
        code(J`
docker run --name mongo -p 27017:27017 -d mongo:8
`, { lang: 'bash' }),
        code(J`
@Document("audit_events")
public record AuditEvent(
        @Id String id,
        @Indexed String type,                                   // regular index
        @Indexed(expireAfter = "30d") Instant at,               // TTL index: automatically deleted after 30 days
        Map<String, Object> data) { }                           // free-form payload

public interface AuditEventRepository extends MongoRepository<AuditEvent, String> {
    List<AuditEvent> findByTypeAndAtAfterOrderByAtDesc(String type, Instant since);
}

auditEvents.save(new AuditEvent(null, "LOAN_CREATED", Instant.now(clock), Map.of("loanId", id.toString())));
`, { title: 'Event log: a typical MongoDB candidate' }),
        ul([
          '<strong>Modeling:</strong> <em>embed</em> data that is always read together (an address inside a member); <em>reference</em> by id when the data is shared or unboundedly large. Design around <em>how you query</em>, not around relationships.',
          '<code>MongoTemplate</code> and the <code>Aggregation</code> pipeline for advanced queries; multi-document transactions require a <em>replica set</em>.',
          'Apply the same encryption/security as any database: enable authentication, and do not expose port 27017 to the Internet.',
        ]),
        note('In Boot 4, the MongoDB connection properties moved from <code>spring.data.mongodb.*</code> to <code>spring.mongodb.*</code>, and UUID/BigDecimal are no longer mapped by an implicit default: set the representation explicitly so data written by different versions stays consistent. If you are upgrading from Boot 3, <code>spring-boot-properties-migrator</code> will report the renamed keys (lesson 31).'),

        h('3. Elasticsearch'),
        p('<strong>Elasticsearch</strong> (and its OpenSearch fork) is a <em>search engine</em> built on an inverted index: keyword search, accent folding, fuzzy matching, relevance ranking, suggestions, and aggregations (facets). It <strong>does not replace</strong> your database: use it as a copy dedicated to search.'),
        code(J`
spring:
  elasticsearch:
    uris: http://localhost:9200
    # api-key: §{ES_API_KEY}                  # Boot 4 adds spring.elasticsearch.api-key
`, { lang: 'yaml' }),
        code(J`
@Document(indexName = "items")                                  // Spring Data Elasticsearch
public class ItemDocument {
    @Id private String id;
    @Field(type = FieldType.Text, analyzer = "standard") private String title;
    @Field(type = FieldType.Keyword) private List<String> authors;
    …
}

public interface ItemSearchRepository extends ElasticsearchRepository<ItemDocument, String> {
    List<ItemDocument> findByTitle(String text);                // full-text (text) search on title
}
`, { title: 'Search index for items' }),
        warn('The classes, data types, and clients of Elasticsearch/Spring Data Elasticsearch change a lot between major versions: use the exact version managed by Boot 4 and cross-check the Spring Data Elasticsearch documentation before writing real code. The snippet above only illustrates the idea.'),
        h3('Keeping it in sync with the primary database'),
        p('This is the hardest part and the most common mistake: <strong>writing to both places in code</strong> (dual write) easily leaves the data inconsistent when one side fails. Better approaches:'),
        table(['Approach', 'Idea'], [
          ['<strong>Outbox pattern</strong>', 'Write an event to an <code>outbox</code> table <em>in the same transaction</em> as the data; a separate process reads the outbox and updates the index (lesson 74)'],
          ['<strong>Change Data Capture (CDC)</strong>', 'A tool (Debezium) reads the database log and pushes changes to the index'],
          ['<strong>Periodic/full reindex</strong>', 'Simple: rebuild the index from the database; accept the delay'],
        ]),
        tip('A search index can <strong>always be rebuilt</strong> from the source database. Design so that a full reindex is a normal operation: it is your safety net when things drift apart.'),

        h('4. Before adding Elasticsearch: search in PostgreSQL'),
        code(J`
-- Full-text search in PostgreSQL with tsvector + a GIN index
CREATE EXTENSION IF NOT EXISTS unaccent;                       -- strips diacritics (e.g. Vietnamese accents)
CREATE EXTENSION IF NOT EXISTS pg_trgm;                        -- fuzzy matching via trigrams

ALTER TABLE items ADD COLUMN search tsvector
    GENERATED ALWAYS AS (to_tsvector('simple', unaccent(title))) STORED;
CREATE INDEX idx_items_search ON items USING GIN (search);

SELECT id, title
FROM items
WHERE search @@ plainto_tsquery('simple', unaccent('clean code'))
ORDER BY ts_rank(search, plainto_tsquery('simple', unaccent('clean code'))) DESC
LIMIT 20;

-- Find "misspelled" text / fast substring matching thanks to trigrams
CREATE INDEX idx_items_title_trgm ON items USING GIN (title gin_trgm_ops);
SELECT title FROM items WHERE title % 'clen code';               -- similar by trigram
`, { lang: 'sql' }),
        note('With a few hundred thousand records and moderate search needs, PostgreSQL is usually enough and is <strong>immediately consistent</strong> with the source data (no sync delay). Move to Elasticsearch only when you need complex ranking, facets, suggestions, or a scale that PostgreSQL cannot handle.'),
      ],
      summary: [
        'Default to PostgreSQL; add another system only when a query truly cannot be satisfied.',
        'MongoDB fits flexible documents and event logs; Boot 4: <code>spring.mongodb.*</code>, set the UUID representation explicitly.',
        'Elasticsearch is a rebuildable search index, not the source of truth; sync with outbox/CDC, not dual write.',
        'PostgreSQL full-text search and trigrams are enough for many cases.',
      ],
      exercises: [
        { title: 'Audit log with MongoDB', desc: 'Run MongoDB with Docker, store an <code>AuditEvent</code> every time a loan is made, query by type and time, and verify that the TTL index works (use a short TTL for testing).', hint: 'MongoDB\'s TTL monitor runs about every 60 seconds, so you need to wait.' },
        { title: 'Search in PostgreSQL', desc: 'Add the <code>search</code> column and GIN index to <code>items</code> as shown above (via a Flyway migration), implement <code>GET /api/items?query=</code> using it, and compare it with <code>ILIKE</code> on 100,000 rows using <code>EXPLAIN ANALYZE</code>.', hint: 'Extensions must be created by an account with the right privileges; the official <code>postgres</code> image has them ready.' },
        { title: 'Design the sync', desc: 'Draw a diagram and describe in words how to keep the Elasticsearch index in sync with the <code>items</code> table using the outbox pattern: the outbox table, the publishing process, and handling failures and duplicates (idempotency).', hint: 'Read lesson 74 first. Each event needs an id so that replays are safe.' },
        { title: 'Architecture decision', desc: 'Given three requirements: (a) store an event log of 10 million records/day, (b) search books by keyword with ranking, (c) track who is currently online; choose a storage tool for each and explain why (and the price you pay).', hint: 'Do not forget the "PostgreSQL only" option and why you reject or accept it.' },
      ],
      quiz: [
        { q: 'What is the right question to ask when considering adding a NoSQL database?', options: ['Which one is the fastest?', 'Which query/requirement can PostgreSQL not satisfy, and have you measured it?', 'Which one is the newest?', 'Which one has the nicest logo?'], answer: 1, explain: 'Every additional system is an operational and synchronization burden; you need a concrete reason.' },
        { q: 'Why is "dual write" (writing to both the database and Elasticsearch in code) dangerous?', options: ['It is slow', 'If one side fails the two stores diverge, and there is no shared transaction', 'Elasticsearch forbids it', 'It causes compile errors'], answer: 1, explain: 'Use an outbox or CDC so the change is recorded consistently first and only then propagates to the index.' },
        { q: 'In Boot 4, where do the MongoDB connection properties live?', options: ['<code>spring.data.mongodb.*</code> as before', '<code>spring.mongodb.*</code>', '<code>mongo.*</code>', '<code>spring.nosql.*</code>'], answer: 1, explain: 'The connection properties moved to <code>spring.mongodb.*</code>; some Spring Data properties remain under <code>spring.data.mongodb.*</code>.' },
      ],
    },

    /* ───────────────────────── LESSON 46 ───────────────────────── */
    46: {
      time: '120 min', level: 'Advanced',
      goals: [
        'Understand why data-layer tests need a real database (not an H2 substitute) and use Testcontainers for it',
        'Write repository tests with @DataJpaTest + PostgreSQL in a container, which also verifies the Flyway migrations',
        'Test constraints, optimistic locking, and concurrency, and detect N+1 with Hibernate statistics',
        'Share containers across tests for speed; understand the @Transactional trap in tests',
      ],
      blocks: [
        h('1. Why not H2?'),
        p('H2 (an in-memory database) used to be a popular choice because it is fast and needs no installation. But it is <strong>not PostgreSQL</strong>: the syntax differs (<code>ILIKE</code>, <code>RETURNING</code>, partial indexes, <code>jsonb</code>, window functions), as do locking and transaction behavior and data types. Tests that are green on H2 and red in production are common.'),
        table(['', 'H2 / in-memory', 'Testcontainers + real PostgreSQL'], [
          ['Reliability', 'Low: differs from the real database', '<strong>High</strong>: same engine as production'],
          ['Flyway migrations', 'You must write SQL compatible with both', 'Runs the real migrations as they are'],
          ['Partial unique index (lesson 41)', 'Not supported the same way', 'Yes: you can test the "one open loan" rule'],
          ['Startup speed', 'Very fast', 'A few seconds once (share the container across tests)'],
          ['Needs Docker', 'No', 'Yes'],
        ]),
        note('<strong>Testcontainers</strong> starts real Docker containers right while the tests run and cleans them up afterward. Boot 4 uses <strong>Testcontainers 2.x</strong>.'),

        h('2. Setup'),
        code(J`
<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-jpa-test</artifactId>        <!-- @DataJpaTest, TestEntityManager… -->
    <scope>test</scope>
  </dependency>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-testcontainers</artifactId>               <!-- @ServiceConnection (Boot ↔ Testcontainers) -->
    <scope>test</scope>
  </dependency>
  <dependency>
    <groupId>org.testcontainers</groupId>
    <artifactId>testcontainers-junit-jupiter</artifactId>             <!-- Testcontainers 2.x: the "testcontainers-" prefix -->
    <scope>test</scope>
  </dependency>
  <dependency>
    <groupId>org.testcontainers</groupId>
    <artifactId>testcontainers-postgresql</artifactId>
    <scope>test</scope>
  </dependency>
</dependencies>
`, { lang: 'xml' }),
        warn('<strong>Testcontainers 2.0 renamed artifacts and packages</strong> compared with 1.x: every module has the <code>testcontainers-</code> prefix (for example <code>testcontainers-postgresql</code>, <code>testcontainers-junit-jupiter</code>), and the container classes moved to <code>org.testcontainers.&lt;module&gt;</code> (<code>PostgreSQLContainer</code> is in <code>org.testcontainers.postgresql</code>, with no generic type parameter and no default constructor). JUnit 4 support has been removed. Older articles that use <code>org.testcontainers.containers.PostgreSQLContainer&lt;?&gt;</code> will not run verbatim.'),
        note('The Testcontainers artifact/starter names in Boot 4 and the exact packages of <code>@ServiceConnection</code>, <code>@DataJpaTest</code>, and <code>TestEntityManager</code> under the modularization convention (<code>org.springframework.boot.&lt;technology&gt;.test…</code>) may differ from Boot 3: <strong>let the IDE suggest the imports</strong> and check the Boot 4 documentation for Testcontainers.'),

        h('3. A container shared across tests'),
        code(J`
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfig {

    @Bean
    @ServiceConnection                                       // Boot auto-configures a DataSource pointing at this container
    PostgreSQLContainer postgres() {
        return new PostgreSQLContainer("postgres:17");        // same version as production
    }
}
`, { title: 'src/test/java/…/TestcontainersConfig.java' }),
        p('<code>@ServiceConnection</code> wires the container to <code>spring.datasource.*</code> so you do not write the configuration by hand. The old way still works and is useful for understanding what is underneath:'),
        code(J`
@Testcontainers
class PostgresIT {

    @Container
    static final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17");     // static: shared by the whole test class

    @DynamicPropertySource                                                                   // sets properties at runtime
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }
}
`),
        ul([
          'A <strong>static</strong> container is started once before all tests and stopped after the last test; an <em>instance</em> container is restarted for every test (slow).',
          'Spring <strong>caches the context</strong> across test classes with the same configuration. Sharing a single <code>TestcontainersConfig</code> (via <code>@Import</code>) lets the whole suite start just <strong>one</strong> PostgreSQL.',
          'To reuse containers between command runs (local development): enable <code>testcontainers.reuse.enable=true</code> in <code>~/.testcontainers.properties</code> and call <code>.withReuse(true)</code>; do <strong>not</strong> use it on CI.',
          '<code>@Testcontainers(disabledWithoutDocker = true)</code> skips the tests instead of failing them when the machine has no Docker.',
        ]),

        h('4. @DataJpaTest'),
        p('<code>@DataJpaTest</code> is a <strong>test slice</strong>: it loads only the JPA part (entities, repositories, Flyway, DataSource) and not controllers or services, so it is fast. Each test runs in a transaction that is <strong>rolled back</strong> afterward, so data does not leak between tests.'),
        code(J`
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)    // do NOT replace with H2: use the container's PostgreSQL
@Import(TestcontainersConfig.class)
class LoanRepositoryTest {

    @Autowired LoanRepository loans;
    @Autowired MemberRepository members;
    @Autowired ItemRepository items;
    @Autowired TestEntityManager em;

    @Test
    void rejectsSecondOpenLoanForSameItem() {
        Member an = members.save(new Member("An", "an@example.com"));
        Member binh = members.save(new Member("Bình", "binh@example.com"));
        Item book = items.save(new Item("Clean Code", 14));

        loans.saveAndFlush(new Loan(an, book, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 15)));

        assertThatThrownBy(() ->
                loans.saveAndFlush(new Loan(binh, book, LocalDate.of(2026, 12, 2), LocalDate.of(2026, 12, 16))))
            .isInstanceOf(DataIntegrityViolationException.class);                  // partial unique index (lessons 41, 42)
    }

    @Test
    void findsOverdueLoans() {
        …
        List<Loan> overdue = loans.findOverdue(LocalDate.of(2026, 12, 20));
        assertThat(overdue).extracting(l -> l.getMember().getName()).containsExactly("An");
    }
}
`, { title: 'LoanRepositoryTest.java' }),
        note('When the context starts, Flyway runs <strong>all migrations</strong> against the PostgreSQL in the container and then Hibernate runs <code>validate</code>: if an entity drifts from the schema or a migration is broken, <em>all of these tests turn red immediately</em>. That is the free migration test promised in lesson 42.'),
        h3('Testing optimistic locking'),
        code(J`
@Test
void detectsConcurrentModification() {
    UUID id = items.saveAndFlush(new Item("Clean Code", 14)).getId();
    em.clear();

    Item first = items.findById(id).orElseThrow();
    em.detach(first);                                            // "user A"'s copy
    Item second = items.findById(id).orElseThrow();              // "user B"'s copy

    second.rename("Clean Code 2nd");
    items.saveAndFlush(second);                                  // B saves first → version is incremented

    first.rename("Clean Code (A)");
    assertThatThrownBy(() -> items.saveAndFlush(first))          // A saves with the old version
        .isInstanceOf(ObjectOptimisticLockingFailureException.class);
}
`),

        h('5. Detecting N+1 with tests'),
        p('If you rely on <em>eyeballing logs</em>, N+1 will come back. Turn it into an <strong>automated test</strong> using Hibernate statistics:'),
        code(J`
spring:
  jpa:
    properties:
      hibernate:
        generate_statistics: true                # enable only in the test configuration (src/test/resources/application.yml)
`, { lang: 'yaml' }),
        code(J`
@Autowired EntityManagerFactory emf;

@Test
void listingOpenLoansUsesAtMostTwoQueries() {
    // Arrange: 30 loans
    …
    em.flush();
    em.clear();                                               // important: clear the first-level cache so the queries really hit the DB

    Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
    stats.clear();

    List<OpenLoanRow> rows = loans.findOpenRows();           // the use case being measured

    assertThat(rows).hasSize(30);
    assertThat(stats.getPrepareStatementCount())             // number of prepared SQL statements
        .as("number of SQL queries").isLessThanOrEqualTo(2);  // if someone accidentally introduces N+1 → 31 → the test turns red
}
`),
        tip('Set query limits for hot use cases (lists, reports). When someone changes a relationship to EAGER or removes an <code>@EntityGraph</code>, the test flags it right in the PR instead of waiting for production to slow down.'),

        h('6. Pitfalls when testing with transactions'),
        ul([
          '<strong>Rollback hides commit-time errors.</strong> DB constraints (UNIQUE, FK, CHECK) are only checked when the INSERT/UPDATE is <em>actually sent</em> (flush). Tests never commit, so these are easy to miss: use <code>saveAndFlush</code>/<code>em.flush()</code> as in the example above.',
          '<strong>In a test transaction lazy loading always works</strong>, hiding the <code>LazyInitializationException</code> that would occur in production. For service-layer use cases, test through the service (outside the test transaction) or set <code>@Transactional(propagation = NOT_SUPPORTED)</code> on that test.',
          '<strong>The first-level cache</strong> makes <code>findById</code> after <code>save</code> return the same object without touching the DB: call <code>em.flush(); em.clear();</code> before re-reading if you want to verify what is really in the database.',
          '<strong>Concurrency tests</strong> (two requests borrowing the same book) need <em>several real transactions</em>, so you cannot use a <code>@Transactional</code> test: write them as <code>@SpringBootTest</code> integration tests that clean up data manually (<code>@Sql</code> or truncating tables).',
        ]),
        code(J`
// A full integration test: Spring context + real PostgreSQL + MockMvc, with NO surrounding transaction
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class BorrowConcurrencyIT {

    @Autowired LoanService loanService;
    @Autowired JdbcClient jdbc;

    @BeforeEach
    void clean() { jdbc.sql("TRUNCATE loans, item_authors, items, members, authors CASCADE").update(); }

    @Test
    void onlyOneOfManyConcurrentBorrowersSucceeds() throws Exception {
        UUID itemId = …; var memberIds = …;                          // 20 pre-created members
        var success = new AtomicInteger();
        var conflicts = new AtomicInteger();

        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {       // lesson 19
            var start = new CountDownLatch(1);
            for (UUID memberId : memberIds) {
                executor.submit(() -> {
                    start.await();
                    try { loanService.borrow(memberId, itemId); success.incrementAndGet(); }
                    catch (ItemUnavailableException e) { conflicts.incrementAndGet(); }
                    return null;
                });
            }
            start.countDown();
        }
        assertThat(success).hasValue(1);
        assertThat(conflicts).hasValue(19);
    }
}
`),

        h('7. Redis in tests'),
        code(J`
@TestConfiguration(proxyBeanMethods = false)
class RedisTestConfig {
    @Bean
    @ServiceConnection(name = "redis")                       // Boot recognizes this as Redis and configures spring.data.redis.*
    GenericContainer<?> redis() {
        return new GenericContainer<>(DockerImageName.parse("redis:7-alpine")).withExposedPorts(6379);
    }
}
`),
        p('With Redis, test the <em>cache behavior</em>, not Redis itself: the second call does not touch the repository (<code>verify(repo, times(1))</code> with <code>@MockitoBean</code>, lesson 59), and after an update the cache is refreshed.'),
        note('In Boot 4, <code>@MockBean</code>/<code>@SpyBean</code> have been replaced by <code>@MockitoBean</code>/<code>@MockitoSpyBean</code> (placed only on fields of the test class). Lesson 59 covers this in full.'),
        tip('Running tests in CI requires Docker: GitHub Actions Linux runners ship with Docker, so Testcontainers works out of the box (lesson 66). Keep <strong>one shared PostgreSQL</strong> for the whole suite to save time; clean up data with rollback (<code>@DataJpaTest</code>) or <code>TRUNCATE</code> (integration tests).'),
      ],
      summary: [
        'Test the data layer against real PostgreSQL (Testcontainers), not H2: it catches SQL differences and verifies the real migrations.',
        'Boot 4 + Testcontainers 2.x: artifacts with the <code>testcontainers-</code> prefix, <code>org.testcontainers.postgresql.PostgreSQLContainer</code>; <code>@ServiceConnection</code> or <code>@DynamicPropertySource</code>.',
        '<code>@DataJpaTest</code> + <code>Replace.NONE</code> + <code>@Import(TestcontainersConfig)</code>; static/shared containers for speed.',
        'Test constraints, optimistic locking, and count queries with Hibernate Statistics to block N+1.',
        'Watch for the traps: rollback hides commit errors, lazy loading always works in tests, the first-level cache; concurrency tests need several real transactions.',
      ],
      exercises: [
        { title: 'Your first container', desc: 'Add <code>TestcontainersConfig</code> and write a <code>@DataJpaTest</code> that saves and reads a <code>Member</code>. Check in the logs that Flyway runs the migrations in the container before the test runs.', hint: 'If an import is not found, let the IDE suggest it based on the Boot 4 package structure (modularized).' },
        { title: 'Real constraints', desc: 'Write tests proving that: a duplicate email is rejected, two open loans for the same item are rejected (partial unique index), and <code>loan_days = 0</code> violates the <code>CHECK</code>. Use <code>saveAndFlush</code>.', hint: 'Each case expects a <code>DataIntegrityViolationException</code>.' },
        { title: 'The transaction trap in tests', desc: 'Remove <code>flush</code> from the constraint tests above and observe that the tests stay green even though they violate the constraint (because no SQL was sent). Explain why and fix it.', hint: 'A <code>@Transactional</code> test rolls back by default, so it never commits/flushes unless you ask it to.' },
        { title: 'N+1 guardrail', desc: 'Write a query-count test for <code>GET /api/items</code> (a list with authors) using 50 books × 3 authors. Deliberately remove the <code>@EntityGraph</code> to see the test turn red, then restore it.', hint: 'Check a limit such as <code>isLessThanOrEqualTo(3)</code>; remember <code>em.clear()</code> before measuring.' },
      ],
      quiz: [
        { q: 'Why should you test repositories against real PostgreSQL instead of H2?', options: ['Because H2 is forbidden', 'Because H2 differs from PostgreSQL in syntax, constraints, and behavior, so green tests can still fail in production', 'Because PostgreSQL is faster', 'Because Docker is mandatory'], answer: 1, explain: 'The same engine as production gives high reliability and lets you test migrations, partial indexes, and more.' },
        { q: 'Why does testing a UNIQUE constraint in <code>@DataJpaTest</code> need <code>saveAndFlush</code>?', options: ['To run faster', 'Because the test is rolled back and the INSERT is only sent on flush; without a flush there is no constraint error', 'Because H2 requires it', 'It is not needed'], answer: 1, explain: 'DB constraints are only checked when the SQL statement really runs.' },
        { q: 'How do you make the PostgreSQL container start only once for the whole test suite?', options: ['Declare an instance container in every test', 'Use a single shared static configuration/container and let Spring cache the context', 'Restart Docker for every test', 'It is not possible'], answer: 1, explain: 'A static container (or a shared imported configuration) starts once and is reused.' },
        { q: 'Why can a concurrency test of "20 people borrowing the same book" not use a <code>@Transactional</code> test?', options: ['Because it is too slow', 'Because it needs several real transactions running in parallel; a <code>@Transactional</code> test has a single outer transaction that is rolled back', 'Because Docker is missing', 'Because Testcontainers forbids it'], answer: 1, explain: 'Write an integration test with no surrounding transaction and clean up the data yourself.' },
      ],
    },

    /* ─────────────────────── PHASE 5 PROJECT ─────────────────────── */
    p5: {
      time: '14–18 hours', level: 'Capstone',
      project: true,
      goals: [
        'Replace the in-memory storage of the Library API (Phase 4) with PostgreSQL via Spring Data JPA, with the schema managed by Flyway',
        'Apply relationships, avoid N+1, transactions, optimistic locking, DB constraints, reports with JdbcClient, and Redis caching',
        'Test everything with Testcontainers (PostgreSQL and Redis), including concurrency scenarios and the N+1 guardrail',
      ],
      blocks: [
        h('1. The brief'),
        p('Upgrade the <strong>Library API</strong> from the Phase 4 project: move the data into <strong>PostgreSQL</strong> while keeping the API contract unchanged (paths, DTOs, Problem Details, versioning). Controllers and DTOs <strong>must not change</strong> just because the storage changed: that is the proof you separated the layers correctly (Controller → Service → Repository).'),

        h('2. Requirements'),
        h3('A. Schema and migrations'),
        ul([
          '<code>spring-boot-starter-flyway</code>; <code>ddl-auto: validate</code>; migration <code>V1</code> creates <code>members</code>, <code>authors</code>, <code>items</code>, <code>item_authors</code>, <code>loans</code> exactly as in lesson 42 (PK, FK, UNIQUE, CHECK, indexes for foreign keys).',
          '<code>V2</code>: add <code>isbn</code> (unique when not null). <code>V3</code>: the partial unique index <code>uq_open_loan_per_item</code>. Every later change is a new migration; never edit old files.',
          'Docker Compose for PostgreSQL (and Redis) in the dev environment; configure through environment variables, with no secrets in the repo.',
        ]),
        h3('B. Entities and repositories'),
        ul([
          'Entities <code>Member</code>, <code>Author</code>, <code>Item</code>, <code>Loan</code> (regular classes, <code>protected</code> constructor, equals/hashCode based on id, <code>@Version</code> on <code>Item</code> and <code>Member</code>, <code>STRING</code> enums, <code>Instant</code>/<code>LocalDate</code>). The <code>Item</code>/<code>Loan</code> ids are <code>UUID</code> so the API ids stay strings.',
          'Relationships: many-to-many <code>Item</code>–<code>Author</code>; many-to-one <code>Loan</code> → <code>Member</code>, <code>Item</code> (every <code>@ManyToOne</code> is <strong>LAZY</strong>). No cascade REMOVE on shared data. Do not map unbounded collections.',
          'Repositories: query methods, <code>@Query</code>, <code>Page</code> for <code>GET /api/items</code>, projections/DTOs for lists, <code>@EntityGraph</code> or <code>join fetch</code> to load authors. <code>spring.jpa.open-in-view: false</code>.',
          'API versioning (lesson 35): v1.0 returns <code>author</code> (the first author), v1.1+ returns <code>authors</code> (a list) from the many-to-many relationship.',
        ]),
        h3('C. Business logic, transactions, concurrency'),
        ul([
          '<code>LoanService.borrow</code> and <code>returnLoan</code> are <code>@Transactional</code>; handle the borrowing limit (from <code>LibraryProperties</code>) and late fees using <code>Clock</code>.',
          '<strong>Two people borrowing the same item concurrently: exactly one succeeds</strong> and the other gets 409 — thanks to the partial unique index and <code>saveAndFlush</code> + catching <code>DataIntegrityViolationException</code>, not an <code>if</code> in the code.',
          '<code>@Version</code> + mapping <code>ObjectOptimisticLockingFailureException</code> → 409 Problem Details when an item is edited concurrently.',
          'Notification emails (if you build them) are sent with <code>@TransactionalEventListener(AFTER_COMMIT)</code>.',
        ]),
        h3('D. Reports and caching'),
        ul([
          'Three reports with <code>JdbcClient</code> + records: the top 5 most borrowed items, overdue loans per member, and loans per month with a running total (window function). Endpoints <code>GET /api/reports/…</code>.',
          'Redis cache for <code>GET /api/items/{id}</code> (5-minute TTL, JSON serializer, no null caching, evict on update/delete). Cache the heavy reports (longer TTL). Evict after commit or rely on TTL, and explain your choice.',
        ]),
        h3('E. Testing (Testcontainers)'),
        ul([
          'A shared <code>TestcontainersConfig</code> (<code>@ServiceConnection</code>): PostgreSQL 17 (and Redis); the whole suite starts each container only once.',
          '<code>@DataJpaTest</code> with real PostgreSQL: query methods, constraints (duplicate email, one open loan, CHECK), optimistic locking, pagination, projections.',
          '<strong>N+1 tests</strong> with Hibernate Statistics for the item list and the open-loan list (limit ≤ 3 queries).',
          '<strong>Concurrency integration test</strong>: 20 virtual threads borrow the same item at once → 1 succeeds, 19 get 409.',
          'Cache test: the second call does not touch the repository; after an update the new data is returned.',
          'Migration test: the context starting successfully with <code>validate</code> on an empty database is enough to prove the migrations are complete.',
        ]),

        h('3. Suggested structure'),
        code(J`
library/
├── compose.yaml                               postgres + redis (dev)
├── src/main/resources/
│   ├── application.yml, application-dev.yml
│   └── db/migration/  V1__init_schema.sql  V2__add_item_isbn.sql  V3__unique_open_loan_per_item.sql
├── src/main/java/com/example/library/
│   ├── item/    Item, Author, ItemRepository, ItemService, ItemController, DTO…
│   ├── member/  Member, MemberRepository, …
│   ├── loan/    Loan, LoanRepository, LoanService, …
│   ├── report/  ReportRepository (JdbcClient), ReportService, ReportController
│   └── common/  CacheConfig, ApiExceptionHandler, …
└── src/test/java/…
    ├── TestcontainersConfig.java
    ├── item/ItemRepositoryTest.java
    ├── loan/LoanRepositoryTest.java, BorrowConcurrencyIT.java
    └── report/ReportRepositoryTest.java
`, { lang: 'text' }),

        h('4. Roadmap'),
        table(['Stage', 'What to do', 'Suggested time'], [
          ['1', 'Compose + Flyway V1–V3 + entities + repositories; replace <code>InMemory…</code> with JPA; the API works as before', '4 hours'],
          ['2', 'Many-to-many authors, v1.0/v1.1 versioning, <code>@EntityGraph</code>, pagination, <code>open-in-view=false</code>', '3 hours'],
          ['3', 'Transactions, concurrency (partial index, <code>@Version</code>), mapping errors → 409', '3 hours'],
          ['4', 'Reports with JdbcClient; Redis cache + serializer/TTL configuration', '3 hours'],
          ['5', 'Testcontainers: repositories, constraints, N+1, concurrency, cache; README, tag', '4 hours'],
        ]),

        h('5. Self-assessment criteria'),
        ul([
          'Clone the repo, <code>docker compose up -d</code>, <code>./mvnw clean verify</code> is green; every old call in the Phase 4 <code>requests.http</code> still gives the same result.',
          'Controllers and DTOs are unchanged (or changed minimally with a reason) compared with the in-memory version.',
          'No repeated SQL statements remain in the item list and the open-loan list (the N+1 tests prove it).',
          'No <code>LazyInitializationException</code>; no entities returned through the API; <code>open-in-view</code> is off.',
          'Two requests borrowing the same book concurrently: exactly one succeeds (a test proves it, not hope).',
          'Flyway: no migration was edited after being committed; <code>ddl-auto: validate</code> reports no errors.',
          'The cache has a measurable hit rate and the data is not stale after updates (or there is a TTL you can explain).',
          'No passwords/keys in Git; <code>docker-compose</code> contains only dev passwords that are clearly for learning.',
        ]),
        h3('Extensions'),
        ul([
          'Switch the item list pagination to keyset using <code>Window</code>/<code>ScrollPosition.keyset()</code> and compare it with offset on 1 million rows.',
          'Full-text search with PostgreSQL (<code>tsvector</code> + GIN + <code>unaccent</code>) via a migration; compare with <code>ILIKE</code> using <code>EXPLAIN ANALYZE</code>.',
          'Dynamic filtering with Specifications (<code>PredicateSpecification</code> in Spring Data JPA 4) for <code>GET /api/items?author=&available=</code>.',
          'Write an audit log to MongoDB (TTL index) every time a loan is created/returned.',
          'Try Liquibase instead of Flyway on a separate branch and compare the experience.',
          'Caffeine (L1) + Redis (L2) for item details.',
        ]),
      ],
      summary: [
        'You now have a Spring Boot 4 application with real data: a versioned schema, correct relationships, performance guarded by tests, and concurrency protected by DB constraints.',
        'The Testcontainers suite is an asset: it will protect you when you upgrade Boot/Hibernate/PostgreSQL.',
        'Phase 6 will add security (Spring Security, JWT, OAuth2) on top of this very API.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

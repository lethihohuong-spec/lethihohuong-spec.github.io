(function () {
  window.BLOG_LANG = 'en';
  try {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;
  const { file, where } = window.BLOG;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ═════════════════════════ STEP 1 ═════════════════════════ */
    '78-1': {
      time: '90 min', level: 'Capstone', project: true,
      goals: [
        'Generate a Spring Boot 4.2 (Java 25) project skeleton from start.spring.io and understand the starters that were renamed in Boot 4',
        'Set up test infrastructure that runs on REAL PostgreSQL 17: Testcontainers when Docker is available, embedded PostgreSQL when it is not',
        'Configure the application with no secrets in it; run the app on a dev machine without installing PostgreSQL',
        'Finish the step with 1 green test and the first commit tagged step-01',
      ],
      blocks: [
        where('step-01', 'After this step: 1 green test.'),
        ...window.BLOG.handsOn('step-01'),

        h('1. Why start with the test infrastructure?'),
        p('Most serious API bugs live in <strong>data and security</strong>, not in pure logic. To trust the tests for them, the tests must run on the same kind of database as production. So before writing a single line of business code, we build a foundation so that every test from here on runs on <strong>real PostgreSQL</strong>.'),
        table(['Option', 'Pros', 'Cons'], [
          ['H2 in PostgreSQL mode', 'Fast, nothing to install', '<strong>Not PostgreSQL</strong>: <code>CHECK</code>, triggers, indexes and <code>timestamptz</code> precision all differ; bugs only show up in production'],
          ['Testcontainers (Docker)', 'Industry standard, closest to production', 'Needs Docker'],
          ['Embedded PostgreSQL (Zonky)', 'A real PostgreSQL binary runs as a local process, no Docker needed', 'Downloads the binary the first time; test/dev only'],
        ]),
        p('We use <strong>both of the last two</strong>, chosen at runtime: Testcontainers if Docker is available, Zonky otherwise. Both are PostgreSQL <strong>17</strong>. (This decision is recorded as ADR-0005 in step 11.)'),

        h('2. Generate the project skeleton'),
        p('Spring Initializr has an HTTP API; use it instead of typing <code>pom.xml</code> from scratch so you get the correct Boot 4.2.0 starter names:'),
        code(J`
curl -s https://start.spring.io/starter.zip -o blog.zip \
  -d type=maven-project -d language=java -d bootVersion=4.2.0 \
  -d baseDir=blog-api -d groupId=com.acme -d artifactId=blog-api -d name=blog-api \
  -d packageName=com.acme.blog -d javaVersion=25 \
  -d dependencies=web,data-jpa,security,oauth2-resource-server,validation,flyway,actuator,postgresql,configuration-processor,testcontainers
unzip -q blog.zip && cd blog-api
`, { lang: 'bash' }),
        note('I checked the version list at start.spring.io directly: <strong>Spring Boot 4.2.0 is a GA release</strong> (not an RC) and Java 25 is supported.'),
        warn('<strong>What changed in Boot 4 that you will see in <code>pom.xml</code>:</strong> web is <code>spring-boot-starter-<strong>webmvc</strong></code>; the OAuth2 resource server is <code>spring-boot-starter-security-oauth2-resource-server</code>; Flyway needs both <code>spring-boot-starter-flyway</code> and <code>flyway-database-postgresql</code>; and <strong>each module has its own test starter</strong> (<code>…-webmvc-test</code>, <code>…-data-jpa-test</code>, <code>…-security-test</code>…) instead of a single <code>spring-boot-starter-test</code>. Test annotations also moved packages (for example <code>org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc</code>, <code>org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest</code>). Do not copy old Boot 3 examples.'),

        h('3. Adjust <code>pom.xml</code>'),
        p('The generated file uses <code>postgres:latest</code> (unpinned) and has no no-Docker option. We (1) pin PostgreSQL 17 for both branches, (2) add Zonky, and (3) run Mockito as a Java agent. The important parts:'),
        file('step-01', 'pom.xml', { from: '<properties>', to: '</dependencyManagement>' }),
        file('step-01', 'pom.xml', { from: 'Cách A (khuyến nghị)', to: '</dependencies>' }),
        file('step-01', 'pom.xml', { from: 'Mockito như một Java agent', to: '</plugin>' }),
        warn('<strong>A real error I hit here:</strong> after adding surefire\'s <code>argLine</code> as <code>@{argLine} -javaagent:…</code>, the test JVM failed to start: <code>Error: could not open `{argLine}\'</code>. The reason: <code>@{argLine}</code> is only substituted when another plugin (such as JaCoCo) <em>defines</em> the <code>argLine</code> property; otherwise the JVM receives the literal string <code>@{argLine}</code>. The standard fix: declare an empty <code>&lt;argLine&gt;&lt;/argLine&gt;</code> in <code>&lt;properties&gt;</code> (already present in the excerpt above). Mockito must run as an agent because newer JDKs no longer let it attach itself.'),

        h('4. Application configuration: no secrets in the repo'),
        file('step-01', 'src/main/resources/application.yaml'),
        ul([
          '<strong><code>open-in-view: false</code></strong>: do not keep the Hibernate session open for the whole request. The default (true) hides lazy queries in the web layer and causes N+1 problems that are hard to spot. We load data deliberately in the service layer.',
          '<strong><code>ddl-auto: validate</code></strong>: the schema is managed by Flyway; Hibernate only <em>checks that it matches</em> and never changes it. A mismatch between entity and schema stops the app from starting: better to see the error immediately than at runtime.',
          'The <strong>database password</strong> comes from <code>DB_PASSWORD</code>, default empty: there is no secret that could be committed by accident.',
          '<strong>Only <code>health,info</code></strong> are exposed from Actuator; every other endpoint (<code>env</code>, <code>beans</code>…) does not exist.',
        ]),

        h('5. One real PostgreSQL shared by the whole test suite'),
        p('The <code>TestPostgres</code> class starts <strong>once per JVM</strong> and picks the branch automatically:'),
        file('step-01', 'src/test/java/com/acme/blog/support/TestPostgres.java'),
        p('A configuration class points the application at that PostgreSQL, and one annotation bundles everything integration tests need:'),
        file('step-01', 'src/test/java/com/acme/blog/support/TestPostgresConfiguration.java'),
        file('step-01', 'src/test/java/com/acme/blog/support/IntegrationTest.java'),
        p('<code>DevApplication</code> lets you <strong>run the real application on a dev machine without installing PostgreSQL</strong> (same mechanism, for development):'),
        file('step-01', 'src/test/java/com/acme/blog/DevApplication.java'),
        file('step-01', 'src/test/resources/application-test.yaml'),

        h('6. The first test: a smoke test'),
        file('step-01', 'src/test/java/com/acme/blog/ApplicationSmokeTest.java'),
        code(J`
./mvnw verify
`, { lang: 'bash' }),
        p('Actual result on the machine that built the project (no Docker, so the Zonky branch was used):'),
        code(J`
ERROR ... o.t.d.DockerClientProviderStrategy : Could not find a valid Docker environment. ...
>>> PostgreSQL dựng bằng: Zonky embedded PostgreSQL | PostgreSQL 17.12 on x86_64-windows, compiled by msvc-19.44.35229, 64-bit
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
`, { lang: 'text', title: 'Real output' }),
        note('The <code>ERROR … Could not find a valid Docker environment</code> line is written by Testcontainers when it cannot find Docker, <strong>before</strong> our code catches the exception and falls back to embedded PostgreSQL. It is noisy but harmless. If your machine <em>does</em> have Docker, you will see the line "Testcontainers (postgres:17-alpine)" instead of "Zonky": that is the branch I <strong>have not been able to run</strong>.'),

        h('7. Commit and tag'),
        code(J`
git init -b main && git add -A
git commit -m "step-01: khởi tạo dự án Spring Boot 4.2 và hạ tầng test trên PostgreSQL thật"
git tag step-01
`, { lang: 'bash' }),

        h('8. What happened when I did this step'),
        table(['Symptom', 'Cause', 'Fix'], [
          ['<code>Error: could not open `{argLine}\'</code>, test JVM does not start', '<code>@{argLine}</code> is not substituted when nobody has defined the <code>argLine</code> property', 'Declare an empty <code>&lt;argLine&gt;&lt;/argLine&gt;</code> in <code>properties</code>'],
          ['Warning "Mockito is currently self-attaching…"', 'Newer JDKs are about to forbid self-attaching agents', 'Run Mockito as <code>-javaagent</code> via <code>maven-dependency-plugin:properties</code> + <code>argLine</code>'],
          ['Testcontainers <code>ERROR</code> line when there is no Docker', 'The Docker branch is tried first, then it falls back to the embedded one', 'Harmless; the exception is caught in <code>dockerAvailable()</code>'],
          ['<code>java -version</code> says 20, Maven uses 25', '<code>PATH</code> and <code>JAVA_HOME</code> point to two different JDKs', 'Trust the "Java version" line of <code>mvn -v</code>; fix <code>JAVA_HOME</code>'],
          ['401 warnings from <code>maven.pkg.github.com</code> and <code>pkgs.visualstudio.com</code>', 'Flyway declares extra Maven repositories that need a login in its POM', 'Harmless for our build'],
        ]),

        h('9. Checkpoint'),
        ul([
          '<code>mvn verify</code> is green, 1 test, and you see the line "PostgreSQL 17" in the output.',
          'The repo has exactly 1 commit and the tag <code>step-01</code>; <code>git status</code> is clean; <code>.env</code> is in <code>.gitignore</code>.',
          'You can explain why the tests use real PostgreSQL 17 rather than H2.',
        ]),
      ],
      summary: [
        'Boot 4.2.0 is GA; start.spring.io generates a skeleton with renamed starters and per-module test starters.',
        'Tests run on real PostgreSQL 17: Testcontainers if Docker is available, Zonky if not; one database shared by the whole suite.',
        '<code>@{argLine}</code> needs the <code>argLine</code> property to be declared; <code>open-in-view=false</code> and <code>ddl-auto=validate</code> are good defaults.',
      ],
      exercises: [
        { title: 'Build step 1 from scratch', desc: 'Generate the skeleton with the <code>curl</code> command in section 2, rewrite <code>TestPostgres</code>, <code>IntegrationTest</code> and <code>ApplicationSmokeTest</code> yourself, and run <code>mvn verify</code> until it is green. Write down every error you hit.', hint: 'If you hit an error that the table in section 8 does not list, add a row to your own table.' },
        { title: 'Run the application on a dev machine', desc: 'Run <code>DevApplication</code> (from the IDE or <code>./mvnw spring-boot:test-run</code>) and call <code>/actuator/health</code>. Stop it with Ctrl+C and prove there is no orphaned <code>postgres</code> process left.', hint: 'Hard-killing the JVM (kill -9) leaves embedded PostgreSQL processes behind; with Ctrl+C the shutdown hook cleans up.' },
        { title: 'Change the PostgreSQL version', desc: 'Change <code>postgres.major</code> and the Zonky/image version to 18 at the same time. Is the smoke test still green? What does that tell you about pinning versions?', hint: 'The smoke test asserts that the string starts with "PostgreSQL 17": it must go red.' },
      ],
      quiz: [
        { q: 'Why do the tests in this project not use H2?', options: ['H2 is too slow', 'H2 is not PostgreSQL: constraints, triggers, indexes and time precision differ, so bugs only show up in production', 'H2 does not support Spring Boot 4', 'H2 requires a license'], answer: 1, explain: 'Tests are only trustworthy when they run on the same kind of database as production.' },
        { q: 'Why is <code>spring.jpa.open-in-view</code> set to <code>false</code>?', options: ['To make Hibernate faster', 'So lazy queries do not silently happen in the web layer (hiding N+1); data should be loaded deliberately in the service layer', 'Because Boot 4 forbids it', 'To reduce heap memory'], answer: 1, explain: 'The default (true) keeps the session open for the whole request and allows lazy loading anywhere, hiding the problem.' },
        { q: 'Why is <code>ddl-auto</code> set to <code>validate</code> rather than <code>update</code>?', options: ['<code>update</code> is slow', 'The schema is managed by Flyway with versions and control; Hibernate changing the schema on its own would break that. <code>validate</code> only checks the match and fails early', 'validate is faster', 'There is no difference'], answer: 1, explain: 'Versioned migrations are the single source of truth for the schema.' },
      ],
    },

    /* ═════════════════════════ STEP 2 ═════════════════════════ */
    '78-2': {
      time: '120 min', level: 'Capstone', project: true,
      goals: [
        'Design a PostgreSQL schema with constraints at the database layer, managed by Flyway',
        'Write JPA entities with no public setters, with optimistic locking, avoiding N+1 for tags',
        'Test the constraints directly with plain SQL, and the JPA mapping on real PostgreSQL',
        'Understand why an index on <code>lower(email)</code> cannot be used for <code>email = ?</code>',
      ],
      blocks: [
        where('step-02', 'After this step: 17 green tests.'),
        ...window.BLOG.handsOn('step-02'),

        h('1. Principle: the database is the last line of defense'),
        p('Every important invariant is declared <strong>in the database</strong> (<code>NOT NULL</code>, <code>UNIQUE</code>, <code>CHECK</code>, foreign keys), not only in Java. The reasons: code has bugs, there are many write paths (migrations, scripts, admin tools, other applications), and the database is the only place that <em>cannot be bypassed</em>. Validation in Java gives nice messages; database constraints give guarantees.'),

        h('2. Schema V1'),
        file('step-02', 'src/main/resources/db/migration/V1__init_schema.sql'),
        h3('Notable decisions'),
        ul([
          '<strong>UUID primary keys</strong>: not guessable and not enumerable sequentially (<code>/posts/1</code>, <code>/posts/2</code>…), which reduces the risk of id probing. The trade-off is larger indexes and no time ordering.',
          '<strong>Email is always lowercase, enforced by <code>CHECK (email = lower(email))</code></strong> plus a plain unique index. See section 3: this is the result of a design fix.',
          '<strong><code>CHECK ((status = \'PUBLISHED\') = (published_at IS NOT NULL))</code></strong>: a published post must have a publish date, a draft must not. A cross-column invariant that Java code easily forgets.',
          '<strong><code>version BIGINT</code></strong>: the column for optimistic locking (step 5).',
          '<strong><code>ON DELETE CASCADE</code></strong> only on "belongs to" relations (comments, a post\'s tag links); tags and authors are <em>not</em> deleted along with it.',
          '<strong>Indexes driven by real queries</strong>: <code>(status, published_at DESC)</code> for the public list; <code>(author_id, created_at DESC)</code> for "my posts"; <code>(post_id, created_at)</code> for comments.',
        ]),
        warn('<strong>The unbreakable rule of migrations:</strong> never edit a file that has already run in any environment. Flyway stores a checksum and refuses to start if an applied file has changed. Every later schema change is a new <code>V3__…</code> file. (In step 11 we turn this rule into a test.)'),

        h('3. What happened: the <code>lower(email)</code> index'),
        p('My first draft used <code>CREATE UNIQUE INDEX … ON app_user (lower(email))</code> to make email case-insensitive. It sounds reasonable but has a design flaw: the login query is <code>where email = ?</code>, and <strong>PostgreSQL does not use an expression index on <code>lower(email)</code> for an <code>email = ?</code> condition</strong>. The right approach is:'),
        ol([
          'Normalize email to lowercase <em>before saving and before lookup</em> (in <code>User.normalizeEmail</code>);',
          'Enforce that invariant in the database with <code>CHECK (email = lower(email))</code>;',
          'Use a <strong>plain</strong> unique index on <code>email</code>: it serves both the uniqueness constraint and the lookup query.',
        ]),

        h('4. Entities: no public setters'),
        file('step-02', 'src/main/java/com/acme/blog/user/User.java', { from: '@Entity', to: 'protected User()' }),
        file('step-02', 'src/main/java/com/acme/blog/user/User.java', { from: 'public User(String email', to: 'public UUID getId()' }),
        p('<code>Post</code> is the most important entity: its state changes only through methods with business names, it has optimistic locking, and tags are loaded in batches:'),
        file('step-02', 'src/main/java/com/acme/blog/post/Post.java', { from: '@Entity', to: 'public Set<Tag> getTags()' }),
        ul([
          '<code>@GeneratedValue(strategy = UUID)</code> lets Spring Data recognize a new entity (null id) and use <code>persist</code> instead of <code>merge</code> (saving a redundant SELECT).',
          '<code>updatable = false</code> on <code>author</code>, <code>slug</code>, <code>createdAt</code>: Hibernate never updates them.',
          '<code>@Version Long version</code>: Hibernate increments it on update and rejects updates based on a stale copy.',
          '<code>@BatchSize(size = 50)</code> on <code>tags</code>: when listing N posts, tags are loaded 50 posts per query instead of N queries (avoids N+1; step 6 will <em>measure</em> this).',
          '<code>getTags()</code> returns an immutable copy via <code>Set.copyOf</code>: outside code cannot modify the entity\'s tag set.',
          '<code>publish()</code> is idempotent: a second call does not change the publish date.',
        ]),
        file('step-02', 'src/main/java/com/acme/blog/tag/Tag.java', { from: 'protected Tag()', to: 'public UUID getId()' }),
        p('The repositories in this step are very thin:'),
        file('step-02', 'src/main/java/com/acme/blog/user/UserRepository.java'),

        h('5. Test the constraints with plain SQL'),
        p('This test <strong>does not go through our Java code</strong>: it proves the database protects the data on its own, even if the application has bugs.'),
        file('step-02', 'src/test/java/com/acme/blog/persistence/SchemaConstraintsTest.java', { from: '@RepositoryTest', to: 'void unknownRoleIsRejected' }),
        file('step-02', 'src/test/java/com/acme/blog/persistence/SchemaConstraintsTest.java', { from: 'void deletingPostRemovesItsCommentsAndTagLinksButKeepsTheTag', to: '        assertThat(jdbc.queryForObject("select count(*) from tag", Integer.class)).isEqualTo(1);' }),
        file('step-02', 'src/test/java/com/acme/blog/support/RepositoryTest.java'),
        note('<code>replace = NONE</code> is important: without it, <code>@DataJpaTest</code> replaces the real PostgreSQL with an embedded database (H2) and the whole argument of step 1 collapses without any error.'),

        h('6. Test the JPA mapping, including optimistic locking'),
        file('step-02', 'src/test/java/com/acme/blog/persistence/PersistenceMappingTest.java', { from: 'void versionStartsAtZeroAndIncrementsOnEachUpdate', to: '                .isInstanceOf(OptimisticLockingFailureException.class);' }),
        p('The last test is how you <strong>prove optimistic locking works</strong>: we simulate "someone else" editing with plain SQL (bumping <code>version</code>), then "my" copy (based on stale data) is rejected with <code>OptimisticLockingFailureException</code>.'),
        code(J`
./mvnw verify
# Tests run: 17, Failures: 0, Errors: 0   BUILD SUCCESS
`, { lang: 'bash' }),
        note('In the output you will see many lines like <code>ERROR: new row for relation "post" violates check constraint "ck_post_published_at"</code>. That is the <strong>PostgreSQL server\'s own log</strong> recording the violations the tests cause on purpose: proof that the constraints work. We lower the embedded PostgreSQL log level to WARN in <code>application-test.yaml</code> to reduce the noise.'),

        h('7. What happened when I did this step'),
        table(['Symptom', 'Cause', 'Fix'], [
          ['Design mistake: the <code>lower(email)</code> index does not serve the login query', 'An expression index can only be used when the query uses exactly that expression', 'Email always lowercase (code + <code>CHECK</code>) and a plain unique index'],
          ['Compile error in a test: exception class name mistyped', 'Typed in a hurry', 'The compiler catches it immediately; this is why we run tests after every small change'],
          ['Lots of <code>ERROR</code> lines in the log while tests run', 'The PostgreSQL server log records the deliberate constraint violations', 'Harmless; lower the <code>EmbeddedPostgres</code> logger to WARN'],
        ]),

        h('8. Checkpoint'),
        ul([
          '17 green tests; the commit is tagged <code>step-02</code>.',
          'You can explain why <code>replace = NONE</code> is mandatory, and why email must be lowercase in the database and not only in Java.',
          'Try editing <code>V1__init_schema.sql</code> by hand and then run the app against an already-migrated database: Flyway refuses (checksum). Revert the change.',
        ]),
      ],
      summary: [
        'Constraints in the database (CHECK/UNIQUE/FK) are a protection layer that cannot be bypassed; Java validation is only for nice messages.',
        'Entities have no public setters, use <code>@Version</code> and <code>@BatchSize</code> for tags; <code>replace = NONE</code> keeps tests on real PostgreSQL.',
        'An expression index on <code>lower(email)</code> is not used for <code>email = ?</code>: normalize to lowercase + <code>CHECK</code> + a plain index.',
      ],
      exercises: [
        { title: 'Add a constraint and a test for it', desc: 'Add a <code>V3</code> migration that requires <code>display_name</code> to be non-empty (<code>CHECK (length(btrim(display_name)) > 0)</code>) and write a plain-SQL test for it.', hint: 'Do not edit V1. What if existing data violates it? Think about migrations on a table that already has data.' },
        { title: 'Prove the index is used', desc: 'Insert 50,000 fake users and run <code>EXPLAIN</code> for <code>where email = ?</code>. Compare it with the alternative of an index on <code>lower(email)</code> (create it temporarily in a scratch database).', hint: 'Use <code>generate_series</code> to generate the fake data.' },
        { title: 'Write your own optimistic-locking test', desc: 'Without looking at the sample code, write a test proving that when two sessions edit the same post, the later one is rejected.', hint: 'Simulate "someone else" with an SQL statement that bumps <code>version</code>.' },
      ],
      quiz: [
        { q: 'Why put a <code>CHECK</code> constraint in the database when you already validate in Java?', options: ['To run faster', 'Code can have bugs and there are many ways to write data; the database is the only place that cannot be bypassed', 'Because Hibernate requires it', 'It is not needed, just decoration'], answer: 1, explain: 'Validation in Java gives nice messages; the database gives guarantees.' },
        { q: 'Why does <code>SchemaConstraintsTest</code> use plain SQL rather than entities?', options: ['SQL is faster', 'To prove the database protects the data independently of the Java code', 'Entities cannot be saved', 'Because of H2'], answer: 1, explain: 'Going through entities would test the Java code too, not just the constraints.' },
        { q: 'What happens if you edit the contents of an already-applied migration file <code>V1</code> and then start the app against that database?', options: ['Nothing', 'Flyway detects a different checksum and refuses to start', 'Flyway applies the change automatically', 'The database is deleted'], answer: 1, explain: 'An applied migration is immutable; a new change must be a new file.' },
      ],
    },

    /* ═════════════════════════ STEP 3 ═════════════════════════ */
    '78-3': {
      time: '120 min', level: 'Capstone', project: true,
      goals: [
        'Design ONE single error contract based on RFC 9457 (Problem Details) for the whole API',
        'Ensure unexpected errors never leak stack traces, SQL or table names; return only an error id for log lookup',
        'Write safe pagination: capped size, allow-listed sorting, stable ordering',
        'Use Spring 7\'s MockMvcTester to lock down the error contract with tests',
      ],
      blocks: [
        where('step-03', 'After this step: 34 green tests.'),
        ...window.BLOG.handsOn('step-03'),

        h('1. Why do errors need a contract?'),
        p('Clients (and you, when debugging) need <strong>the shape of an error to always be the same</strong>. If each place returns a different style (a raw string, ad-hoc JSON, Spring\'s default HTML page), clients cannot handle errors generically. RFC 9457 defines <code>application/problem+json</code> with <code>type</code>, <code>title</code>, <code>status</code>, <code>detail</code>; we add <code>code</code> (a short, stable, machine-readable code) and <code>errors</code> for field-level errors.'),
        code(J`
HTTP/1.1 400
Content-Type: application/problem+json

{ "type": "urn:blog-api:problem:validation-failed",
  "title": "Bad Request", "status": 400,
  "detail": "Dữ liệu gửi lên không hợp lệ.",
  "code": "validation-failed",
  "errors": [ { "field": "title", "message": "Tiêu đề không được để trống" } ] }
`, { lang: 'json', title: 'Shape of a Blog API error' }),

        h('2. Deliberate error codes: <code>ApiException</code>'),
        file('step-03', 'src/main/java/com/acme/blog/web/error/ApiException.java', { from: 'public class ApiException', to: 'public static ApiException badRequest' }),
        p('The factories (<code>notFound</code>, <code>conflict</code>, <code>preconditionFailed</code>…) each attach an HTTP status and a stable <code>code</code> such as <code>"post-not-found"</code>. This code is the <strong>contract with clients</strong>: the message text may change, the <code>code</code> must not.'),

        h('3. A single place decides the error shape'),
        file('step-03', 'src/main/java/com/acme/blog/web/error/GlobalExceptionHandler.java'),
        h3('Points to read carefully'),
        ul([
          '<strong>Unexpected errors (<code>Exception</code>) do NOT leak details.</strong> We log everything with a random <code>errorId</code> and return only that <code>errorId</code>. When a user reports a problem, you look up the <code>errorId</code> in the log. Exposing <code>ex.getMessage()</code> is the classic way to leak table names, SQL statements and file paths.',
          '<strong>Malformed JSON</strong> also does not return the parser\'s message (it could reveal class names or internal structure).',
          '<strong>Database constraint violations</strong> become a generic 409 <code>data-conflict</code> (no index name) and the details go only to the log.',
          '<code>extends ResponseEntityExceptionHandler</code> makes Spring MVC\'s standard errors (405, 415, 404…) go through the same mold. In step 4 we will see we need to override more.',
        ]),

        h('4. Safe pagination'),
        p('Client-controlled pagination is an attack surface: <code>size=1000000</code> exhausts memory, <code>sort=passwordHash</code> reveals structure, and sorting by an unindexed column slows the database.'),
        file('step-03', 'src/main/java/com/acme/blog/web/PageRequests.java', { from: 'public static final int DEFAULT_SIZE', to: 'private static Sort parseSort' }),
        ul([
          '<strong><code>size</code> has a cap</strong> (50) and invalid values are <strong>rejected with 400</strong> instead of being silently "fixed": the client learns it was wrong.',
          '<strong><code>sort</code> accepts only allow-listed fields</strong>; anything else (including <code>title; drop table post</code>) is rejected.',
          '<strong>Always add <code>id</code> as a secondary sort key</strong>: if several posts share the same <code>publishedAt</code>, the order is not stable across pages (posts repeat or go missing). A unique secondary key fixes that (step 6 has a test proving it).',
        ]),
        file('step-03', 'src/main/java/com/acme/blog/web/PageResponse.java'),
        note('We <strong>do not</strong> return Spring Data\'s <code>Page</code> directly: the API\'s JSON contract should not depend on how a library serializes an internal class (which can change between versions).'),

        h('5. Test the error contract with MockMvcTester'),
        p('A "web slice" test loads only a fake controller and <code>GlobalExceptionHandler</code>: no database, no security, runs in milliseconds.'),
        file('step-03', 'src/test/java/com/acme/blog/web/fixture/ProblemFixtureController.java', { from: 'public record Payload', to: '    @GetMapping("/integrity")' }),
        file('step-03', 'src/test/java/com/acme/blog/web/ProblemDetailsTest.java', { from: '@WebMvcTest', to: 'void rateLimitCarriesRetryAfterHeader' }),
        file('step-03', 'src/test/java/com/acme/blog/web/ProblemDetailsTest.java', { from: 'void unexpectedErrorNeverLeaksInternalDetailsButReturnsAnErrorId', to: 'void unknownPathAlsoReturnsProblemJson' }),
        p('The fake controller throws <code>IllegalStateException("password=hunter2 jdbc:postgresql://db-noi-bo:5432/blog")</code> and the test asserts the response <strong>does not contain</strong> <code>hunter2</code>, <code>db-noi-bo</code> or <code>IllegalStateException</code>. This is how "no leaks" goes from an intention to a verified fact.'),
        h3('Testing pagination'),
        file('step-03', 'src/test/java/com/acme/blog/web/PageRequestsTest.java', { from: 'void alwaysAddsIdAsATieBreakerForStablePaging', to: 'void rejectsSizeAboveTheCap' }),

        h('6. What happened when I did this step'),
        table(['Symptom', 'Cause', 'Fix'], [
          ['Compile error: <code>cannot find symbol getResponse()</code>', '<code>mvc.get().uri(..)</code> returns a <strong>request builder</strong> (used directly in <code>assertThat</code> it executes itself), not a result yet', 'Call <code>.exchange()</code> to get an <code>MvcTestResult</code> when you need to read the response body'],
          ['Compile error: <code>unreported exception UnsupportedEncodingException</code>', '<code>getContentAsString()</code> declares a checked exception', 'Add <code>throws Exception</code> to the test method'],
          ['Test fails even though the real response is correct', 'Calling <code>toString()</code> on the JSON array escapes Vietnamese into <code>\\uXXXX</code>', 'Use <code>.extractingPath(..).asArray().containsExactly(..)</code> to compare the real values'],
        ]),

        h('7. Checkpoint'),
        ul([
          '34 green tests; tag <code>step-03</code>.',
          'You can explain why a 500 error returns an <code>errorId</code> instead of the exception message.',
          'You can explain why an invalid <code>size</code> is rejected instead of being clamped to the maximum.',
        ]),
      ],
      summary: [
        'ONE error contract per RFC 9457 + a stable <code>code</code>; unexpected errors return only an <code>errorId</code> and the details go to the log.',
        'Safe pagination: capped <code>size</code>, allow-listed <code>sort</code>, secondary key <code>id</code>, invalid values rejected.',
        '<code>MockMvcTester</code>: use <code>.exchange()</code> to read the response; web slice tests lock down the error contract and guard against leaks.',
      ],
      exercises: [
        { title: 'Add a new business error', desc: 'Add <code>ApiException.gone(...)</code> (410) and a fake endpoint in the test controller; write a test proving it goes through the same mold and has its own <code>code</code>.', hint: 'Do not forget <code>Content-Type: application/problem+json</code>.' },
        { title: 'Find another way to leak', desc: 'List 3 other ways a Spring API can accidentally expose internal details (hint: the default error page, the <code>Server</code> header, validation messages). Write a test for one of them.', hint: 'The <code>server.error.include-*</code> configuration is one candidate (see step 10).' },
        { title: 'Break it, then fix it', desc: 'Deliberately remove the secondary <code>id</code> key from <code>PageRequests</code>. Create 9 records with the same publish date and browse 3 pages. What do you observe?', hint: 'Step 6 has a test proving it; try it yourself first.' },
      ],
      quiz: [
        { q: 'Why return an <code>errorId</code> instead of <code>ex.getMessage()</code> for a 500 error?', options: ['It is shorter', 'The exception message may contain SQL, table names or paths: a leak; the errorId lets you look up the log without revealing anything', 'Spring requires it', 'To save bandwidth'], answer: 1, explain: 'Technical details should only live in the server-side log.' },
        { q: 'Why always add <code>id</code> to the sort key?', options: ['To be faster', 'When several rows are equal on the main key the order is undefined and pages can repeat or skip rows; id gives a total order', 'Because JPA requires it', 'To reduce memory'], answer: 1, explain: 'A non-total order makes pagination unstable.' },
        { q: 'How should the response handle a <code>size</code> above the cap?', options: ['Silently clamp it to the maximum', 'Reject with 400 so the client knows it is wrong and the contract is clear', 'Ignore it and use the default', 'Return 500'], answer: 1, explain: 'Silently "fixing" it hides the client\'s mistake.' },
      ],
    },

  });
  } finally {
    window.BLOG_LANG = 'vi';
  }
})();

(function () {
  window.BLOG_LANG = 'en';
  try {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;
  const { file, where } = window.BLOG;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ═════════════════════════ STEP 5 ═════════════════════════ */
    '78-5': {
      time: '240 min', level: 'Capstone', project: true,
      goals: [
        'Write post CRUD where the author is ALWAYS the caller, and defend against mass assignment',
        'Centralize every "who may do what" rule in one place, testable in plain Java (defending against BOLA/IDOR)',
        'Choose deliberately between 404 and 403, and record it as a convention',
        'Prevent lost updates with ETag / If-Match + optimistic locking; prove it with a race test',
        'Understand why the clock must be truncated to microseconds when storing into PostgreSQL',
      ],
      blocks: [
        where('step-05', 'After this step: 100 green tests.'),
        ...window.BLOG.handsOn('step-05'),

        h('1. The two most common holes in a CRUD API'),
        table(['Vulnerability', 'Example', 'Defense in this step'], [
          ['<strong>BOLA/IDOR</strong> (object access without an authorization check)', '<code>PUT /api/posts/123</code> edits someone else\'s post just because you know the id', '<code>PostAccess</code>: every operation checks permission <em>on the exact object</em> on the server'],
          ['<strong>Mass assignment</strong>', 'The client sends extra <code>"authorId": "..."</code>, <code>"status":"PUBLISHED"</code>, <code>"version":99</code> and the server accepts them all', 'The DTO <em>does not have</em> those fields; the author comes from the token'],
          ['<strong>Lost update</strong>', 'Two tabs edit the same post, and the later save silently overwrites the earlier one', '<code>ETag</code>/<code>If-Match</code> + <code>@Version</code>'],
        ]),

        h('2. The 404 versus 403 convention (ADR-0003)'),
        table(['Situation', 'Response', 'Reason'], [
          ['Viewing <strong>someone else\'s draft</strong>', '<strong>404</strong>', 'The caller is not allowed to know the post exists'],
          ['Editing/deleting/publishing <strong>someone else\'s draft</strong>', '<strong>404</strong>', 'Same as above'],
          ['Editing/deleting <strong>someone else\'s published post</strong>', '<strong>403</strong>', 'Everyone can see this post, so there is nothing to hide; 403 helps the client understand'],
          ['An admin editing someone else\'s post', '<strong>403</strong>', 'An admin can <em>view</em> every post but cannot edit other people\'s content'],
          ['A guest calling an endpoint that requires authentication', '<strong>401</strong>', '—'],
        ]),
        h3('All the rules live in ONE plain Java class'),
        file('step-05', 'src/main/java/com/acme/blog/post/PostAccess.java', { from: 'final class PostAccess', to: 'static ApiException postNotFound' }),
        p('This class depends on neither Spring nor the database, so it can be tested in a few milliseconds, and more importantly: <strong>no permission rule is scattered across controllers</strong>. To know "who can edit a post" you only need to read one place.'),
        file('step-05', 'src/test/java/com/acme/blog/post/PostAccessTest.java', { from: 'void anotherUsersDraftLooksLikeItDoesNotExist', to: 'void theOwnerPassesTheOwnershipCheck' }),

        h('3. DTOs without dangerous fields'),
        file('step-05', 'src/main/java/com/acme/blog/post/CreatePostRequest.java', { from: 'public record CreatePostRequest' }),
        p('<code>CreatePostRequest</code> has only <code>title</code>, <code>body</code>, <code>tags</code>. There is no <code>authorId</code>, <code>status</code>, <code>version</code>, <code>slug</code>. If the client sends extras, Jackson ignores them. A test proves it:'),
        file('step-05', 'src/test/java/com/acme/blog/post/PostWriteTest.java', { from: 'void clientCannotSetAuthorStatusVersionOrSlugByAddingExtraFields', to: 'void createValidatesTitleBodyAndTags' }),

        h('4. The service: where the rules meet'),
        file('step-05', 'src/main/java/com/acme/blog/post/PostService.java', { from: 'public PostResponse create', to: 'public PostResponse get' }),
        file('step-05', 'src/main/java/com/acme/blog/post/PostService.java', { from: 'public PostResponse update', to: 'public PostResponse publish' }),
        ul([
          '<strong>The author comes from <code>me</code></strong> (an object built from the authenticated token), never from the request.',
          '<strong>Two layers of protection when editing</strong>: (1) compare <code>If-Match</code> with the current version (catches the "the copy was already stale" case); (2) Hibernate\'s <code>@Version</code> (catches the case of two requests <em>arriving at the same time</em>: both pass step 1, but only one can write).',
          '<code>saveAndFlush</code> instead of <code>save</code>: so a conflict error (if any) happens right here instead of at commit time, and so the <code>version</code> in the response is already updated.',
          '<strong>The slug does not change when the title is edited</strong>: a link that has been shared must not break. If a slug collides, add a random suffix; the unique index is the last line of defense.',
        ]),
        file('step-05', 'src/main/java/com/acme/blog/post/Slugs.java', { from: 'static String slugify', to: '        if (s.length() > MAX_LENGTH)' }),
        note('"đ" does <strong>not</strong> decompose into "d" + a diacritic in Unicode, so <code>Normalizer.NFD</code> alone leaves "đ" behind. You must replace <code>đ→d</code> manually first. This is a classic Vietnamese bug; <code>SlugsTest</code> has the case "Đường đến Java 25…".'),

        h('5. ETag and If-Match'),
        file('step-05', 'src/main/java/com/acme/blog/post/PostController.java', { from: '@PutMapping("/{id}")', to: '@PostMapping("/{id}/publish")' }),
        file('step-05', 'src/main/java/com/acme/blog/web/IfMatch.java', { from: 'public static long requireVersion' }),
        table(['Situation', 'Response'], [
          ['<code>If-Match</code> not sent', '<strong>428</strong> Precondition Required (<code>if-match-required</code>)'],
          ['<code>If-Match</code> is not a number', '<strong>400</strong> (<code>invalid-if-match</code>)'],
          ['The version is stale', '<strong>412</strong> Precondition Failed (<code>version-mismatch</code>)'],
          ['Two people race, both based on version 0', 'One gets <strong>200</strong>, the other gets <strong>412</strong> or <strong>409</strong> (from the optimistic lock)'],
        ]),
        p('The hardest test of this step: 6 virtual threads send <code>PUT</code> with the same ETag at the same time. <strong>Exactly one</strong> thread wins, the others are rejected, and the version in the database increases exactly once:'),
        file('step-05', 'src/test/java/com/acme/blog/post/PostWriteTest.java', { from: 'void twoPeopleEditingAtTheSameTimeCannotBothWin', to: '    // ───────────────────────── xoá bài' }),
        note('Note: <strong>publishing and unpublishing also increase <code>version</code></strong> (they modify the post). So a freshly created post has ETag <code>"0"</code>, and after publishing it has ETag <code>"1"</code>. Step 9 will stumble over this.'),

        h('6. The clock and time precision'),
        p('The test <code>publishSetsPublishedAtAndIsIdempotent</code> went red with a strange message: the first call returned <code>2026-12-08T06:12:36.801875500Z</code>, the later read returned <code>…801876Z</code>. The same post, two values. The cause: an in-memory <code>Instant</code> has nanosecond precision (Windows gives 100 ns), while <strong>PostgreSQL\'s <code>timestamptz</code> only stores down to microseconds</strong>. The value returned right after the write (still in memory) differs from the value read back from the database.'),
        file('step-05', 'src/main/java/com/acme/blog/config/ClockConfig.java'),
        warn('<strong>This is exactly the kind of bug H2 would hide</strong> (H2 has different time precision than PostgreSQL). It only surfaces because the tests run on real PostgreSQL, the main reason for step 1. Fixing it at the source (a clock that ticks in microseconds) is better than sprinkling <code>truncatedTo(MICROS)</code> everywhere.'),

        h('7. What happened while I built this step'),
        table(['Symptom', 'Cause', 'Fix'], [
          ['2 slug tests red: expected <code>hoc-spring-boot-4…</code> but got <code>…-036222</code>', 'The database is shared between tests; earlier tests had created posts with the same title, so the slug was "already taken"', 'Add <code>Db.reset(jdbc)</code> (TRUNCATE everything) to this test class\'s <code>@BeforeEach</code>'],
          ['The first <code>publishedAt</code> differs from the later read (nano vs micro seconds)', 'PostgreSQL only stores microseconds', '<code>Clock.tick(Clock.systemUTC(), Duration.ofNanos(1000))</code>'],
          ['A flood of compile errors <code>\';\' expected</code>', 'I edited the file with string manipulation and the <code>}</code> closing a method got swallowed at the end of a comment line', 'Use an editing tool with a unique anchor instead of raw string slicing; compile right after every edit'],
        ]),

        h('8. Checkpoint'),
        ul([
          '100 green tests; tag <code>step-05</code>.',
          'You call it yourself with <code>curl</code>: create a post, get the ETag, edit with the correct ETag (200), edit again with the old ETag (412).',
          'You can explain why someone else\'s draft is 404 while someone else\'s published post is 403.',
        ]),
      ],
      summary: [
        'Permission rules live in ONE plain Java class (<code>PostAccess</code>); someone else\'s draft is 404, someone else\'s published post is 403, an admin can view but not edit.',
        'Defend against mass assignment with DTOs that have no sensitive fields; the author comes from the token.',
        '<code>If-Match</code> + <code>@Version</code>: 428/412/409; the race test proves exactly one person wins.',
        'The clock must tick in microseconds because <code>timestamptz</code> only stores microseconds: a bug H2 would hide.',
      ],
      exercises: [
        { title: 'Build step 5 from scratch', desc: 'Write <code>PostAccess</code> and <code>PostAccessTest</code> FIRST, then write the service and controller. Re-run the 404/403 table from section 2 as tests.', hint: 'Start with the permission-matrix test: it will drive the design.' },
        { title: 'Break it to understand it', desc: 'Deliberately remove <code>@Version</code> from <code>Post</code> and keep only the <code>If-Match</code> comparison. Run the race test 20 times. What do you see? What does it say about needing two layers of protection?', hint: 'Both requests pass the comparison before either has had time to write.' },
        { title: 'Add a PATCH endpoint', desc: 'Add <code>PATCH /api/posts/{id}</code> that only changes the title. It must use the same <code>PostAccess</code> and the same <code>If-Match</code>. Should the logic be separated?', hint: 'Every path that edits a post must go through the same permission check and concurrency control.' },
        { title: 'Find mass assignment elsewhere', desc: 'Review the DTOs from step 4: do they have any field a guest should not control? Write a test that sends extra <code>id</code>, <code>createdAt</code>, <code>enabled</code> to registration.', hint: 'Step 9 has a sample test for <code>role</code> and <code>enabled</code>.' },
      ],
      quiz: [
        { q: 'Why does someone else\'s draft return 404 rather than 403?', options: ['Because 403 is slower', 'To avoid revealing that the post exists: the caller is not allowed to know', 'Because Spring only has 404', 'Because it is outdated'], answer: 1, explain: '403 confirms the resource exists; for non-public data, that is a leak.' },
        { q: 'Why do we need both the <code>If-Match</code> comparison and <code>@Version</code>?', options: ['Redundant, one is enough', 'The If-Match comparison catches a stale copy; @Version catches two requests arriving at the same time that both pass the comparison', 'Hibernate requires it', 'To increase latency'], answer: 1, explain: 'The comparison alone has a race window; optimistic locking closes it at the database layer.' },
        { q: 'Why is the clock truncated to microseconds?', options: ['For readability', 'PostgreSQL timestamptz only stores microseconds; otherwise the value returned right after a write differs from the value read back', 'To be faster', 'Because Java requires it'], answer: 1, explain: 'Two reads of the same record must give the same value.' },
        { q: 'What is mass assignment and how do you defend against it?', options: ['Assigning many records at once', 'The client sends extra fields that the server accepts and writes into the object (such as authorId, status); defend with DTOs that lack those fields', 'A CSS bug', 'Granting permissions in bulk'], answer: 1, explain: 'Letting the client control fields it should not control is a vulnerability.' },
      ],
    },

    /* ═════════════════════════ STEP 6 ═════════════════════════ */
    '78-6': {
      time: '180 min', level: 'Capstone', project: true,
      goals: [
        'Build a public list with tag filtering, search, pagination and safe sorting',
        'Avoid N+1 and PROVE it by counting the SQL statements actually sent to the database',
        'Safe LIKE search: escape special characters, cap the length',
        'Separate the read side from the write side; return a summary instead of the full body for lists',
      ],
      blocks: [
        where('step-06', 'After this step: 115 green tests.'),
        ...window.BLOG.handsOn('step-06'),

        h('1. The read side has its own risks'),
        ul([
          '<strong>N+1</strong>: listing 15 posts where each one triggers extra queries for the author and tags = 31 statements instead of 3. Invisible with little data, a disaster with a lot.',
          '<strong>Search</strong>: a user types <code>%</code> or <code>_</code> and "finds everything"; a 10 MB keyword overloads the server.',
          '<strong>Draft leakage</strong>: the public list may only show published posts; popular tags must not count draft posts.',
          '<strong>Overweight lists</strong>: returning the full 50,000-character body of 50 posts is wasteful.',
        ]),

        h('2. Composable filter conditions: Specification'),
        file('step-06', 'src/main/java/com/acme/blog/post/PostSpecs.java', { from: 'final class PostSpecs', to: 'static Specification<Post> published' }),
        file('step-06', 'src/main/java/com/acme/blog/post/PostSpecs.java', { from: 'static Specification<Post> hasTag', to: '    static String escapeLike' }),
        file('step-06', 'src/main/java/com/acme/blog/post/PostSpecs.java', { from: 'static String escapeLike', to: '    }' }),
        ul([
          '<strong>Only conditions that HAVE a parameter are added to the query.</strong> Writing a single <code>where (:q is null or …)</code> is a known trap on PostgreSQL (the "could not determine data type of parameter" error and poor query plans). <em>I avoided it by design based on general experience, rather than reproducing the bug here.</em>',
          '<strong>Escape <code>%</code>, <code>_</code>, <code>\\</code></strong> so users search for exactly the string they typed. The test <code>searchTreatsPercentAndUnderscoreLiterally</code> proves it: searching <code>%</code> returns only posts containing a <code>%</code> sign, not every post.',
          '<strong>The real limit of <code>LIKE \'%x%\'</code></strong>: with a leading <code>%</code>, a B-tree index cannot be used: full table scan. Fine for small data; larger needs full-text (<code>tsvector</code> + GIN) or <code>pg_trgm</code> (exercise).',
          '<code>lower()</code> follows the database locale; <strong>accent-insensitive search</strong> ("hoc" matching "học") needs the <code>unaccent</code> extension: not done here, recorded as a known limitation.',
        ]),

        h('3. Repository: load the author with a JOIN, tags in batches'),
        file('step-06', 'src/main/java/com/acme/blog/post/PostRepository.java', { from: '/** Danh sách có phân trang', to: '    Page<Post> findAll' }),
        file('step-06', 'src/main/java/com/acme/blog/post/PostRepository.java', { from: 'Thẻ phổ biến: chỉ đếm bài ĐÃ ĐĂNG', to: '    List<TagCount> popularTags' }),
        p('<code>@EntityGraph(attributePaths = "author")</code> turns the author into a <code>JOIN</code> in the page query itself (it is <code>ManyToOne</code>, so it does not duplicate rows). Tags are <code>@ManyToMany</code>, so <strong>no</strong> JOIN FETCH (it would paginate in memory, which is very dangerous); instead <code>@BatchSize(50)</code> from step 2 loads the tags of the whole page with <em>one</em> query.'),

        h('4. The read-side service'),
        file('step-06', 'src/main/java/com/acme/blog/post/PostQueryService.java', { from: 'public PageResponse<PostSummary> listPublished', to: '    /** Chỉ bài CỦA NGƯỜI GỌI' }),
        file('step-06', 'src/main/java/com/acme/blog/post/PostSummary.java', { from: 'static String excerpt', to: '    }' }),
        ul([
          '<code>listMine</code> takes the author condition from <code>me.id()</code> (the authenticated identity), <strong>never</strong> from a parameter: there is no way to see someone else\'s posts through this endpoint.',
          'The list returns <code>PostSummary</code> (a 200-character excerpt), not the full body.',
          '<code>@Transactional(readOnly = true)</code>: all DTO mapping happens inside the transaction (because <code>open-in-view=false</code>, step 1).',
        ]),

        h('5. Proving there is no N+1 with numbers'),
        p('"I think it has no N+1" is not evidence. Hibernate has statistics; we enable them in the test configuration and count:'),
        file('step-06', 'src/test/java/com/acme/blog/support/QueryCounter.java', { from: 'public class QueryCounter', to: '    public record Counted' }),
        file('step-06', 'src/test/java/com/acme/blog/post/PostReadTest.java', { from: 'void listingManyPostsWithTagsAndAuthorsUsesAConstantNumberOfQueries', to: '    // ───────────────────────── bài của tôi' }),
        note('15 posts, each with an author and 3 tags, yet the total number of SQL statements is <strong>at most 3</strong>: one count query, one page query (with the author via JOIN), one batched tag-loading query. This number <strong>does not grow as the number of posts grows</strong>; with N+1, 15 posts would need around 30 statements. This is the kind of test you should have for every list.'),

        h('6. Stable ordering'),
        file('step-06', 'src/test/java/com/acme/blog/post/PostReadTest.java', { from: 'void pagingIsStableEvenWhenManyPostsShareTheSamePublishedAt', to: 'void sortingIsRestrictedToTheWhitelist' }),
        p('Force 9 posts to share the same <code>published_at</code>, then walk through 3 pages: thanks to the secondary key <code>id</code> (step 3), every post appears exactly once. Try removing the secondary key to see posts repeated/missed.'),

        h('7. What happened while I built this step'),
        table(['Symptom', 'Cause', 'Fix'], [
          ['Compile error <code>cannot find symbol PageRequests</code> in a test', 'Forgot the <code>import</code>', 'Add the import (the compiler points to the exact line)'],
          ['The test searching <code>q=100%25</code> returns EMPTY even though the post "Đạt 100% chuẩn" exists', '<code>MockMvc</code> treats the URI string as a template and <strong>re-encodes it</strong>: <code>%25</code> becomes <code>%2525</code>, so it searches for the string <code>%25</code>', 'Write the raw character <code>q=100%</code> and let MockMvc encode it. (The application is correct; the bug was in how the test called it.)'],
        ]),
        p('Besides, this step was <strong>green on the first run</strong> for the N+1 and stable pagination parts: the right design from step 2 (<code>@BatchSize</code>) and step 3 (secondary key) pays off here.'),

        h('8. Checkpoint'),
        ul([
          '115 green tests; tag <code>step-06</code>.',
          'You re-run the N+1 test after deliberately removing <code>@EntityGraph</code> (or <code>@BatchSize</code>) and see the statement count rise; then restore it.',
          'Typing <code>q=%</code> or <code>q=_</code> does not return every post.',
        ]),
      ],
      summary: [
        'Specification adds a condition only when there is a parameter; LIKE escapes <code>% _ \\</code>; the keyword has a length cap; <code>%x%</code> cannot use a B-tree index.',
        '<code>@EntityGraph</code> for many-to-one relations (JOIN), <code>@BatchSize</code> for many-to-many relations; never JOIN FETCH a collection when paginating.',
        'Prove there is no N+1 with Hibernate statistics: the statement count does NOT grow with the row count. Lists return a summary.',
      ],
      exercises: [
        { title: 'Build the read side from scratch', desc: 'Write <code>PostSpecs</code>, <code>PostQueryService</code>, the controller and tests. Write the N+1 test <em>before</em> optimizing so you see it red (many statements), then fix it to green.', hint: 'Remove <code>@EntityGraph</code> and <code>@BatchSize</code> to see the real N+1 numbers.' },
        { title: 'Full-text search', desc: 'Add a <code>V3</code> migration that creates a <code>tsvector</code> column + a GIN index for title and body (using the <code>simple</code> configuration). Switch <code>q</code> to <code>websearch_to_tsquery</code>. Compare <code>EXPLAIN ANALYZE</code> against <code>LIKE</code> on 100,000 posts.', hint: 'Needs a native query; pagination with a native query needs care with the count query.' },
        { title: 'Accent-insensitive search', desc: 'Enable the <code>unaccent</code> extension (requires permission to create extensions) so "hoc" finds "học". Consider: is the extension available on the managed PostgreSQL service you plan to use?', hint: 'You must also check the extension in the test environment (Testcontainers/Zonky).' },
        { title: 'Keyset pagination', desc: 'Add cursor-based pagination on <code>(publishedAt, id)</code> for the public list, and compare it with OFFSET on page 5,000.', hint: 'Keyset is stable and faster for deep pages, but cannot jump to an arbitrary page.' },
      ],
      quiz: [
        { q: 'Why do tags use <code>@BatchSize</code> instead of <code>JOIN FETCH</code> when paginating?', options: ['JOIN FETCH is forbidden', 'JOIN FETCH on a collection duplicates rows and forces Hibernate to paginate in memory', 'BatchSize is always faster', 'There is no difference'], answer: 1, explain: 'In-memory pagination loads all the data and only then cuts it: dangerous.' },
        { q: 'What does the N+1 test assert?', options: ['The query is fast', 'The number of SQL statements does not grow with the number of rows (at most 3 for 15 posts)', 'There is an index', 'There are no errors'], answer: 1, explain: 'Measurable evidence instead of a gut feeling.' },
        { q: 'What should searching <code>q=%</code> return?', options: ['Every post', 'Only posts containing the % character (escaped)', 'A 500 error', 'Nothing at all'], answer: 1, explain: 'Users search for exactly the string they typed; LIKE special characters must be escaped.' },
        { q: 'Why does <code>listMine</code> not accept an <code>authorId</code> parameter?', options: ['To keep it short', 'The author condition comes from the authenticated identity; if taken from a parameter, you could view other people\'s posts (BOLA)', 'Because of JPA', 'Because it is slow'], answer: 1, explain: 'Identity always comes from the token, not from a parameter.' },
      ],
    },

  });
  } finally {
    window.BLOG_LANG = 'vi';
  }
})();

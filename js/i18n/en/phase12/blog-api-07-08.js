(function () {
  window.BLOG_LANG = 'en';
  try {
  const { h, h3, p, ul, note, warn, table } = window.B;
  const { file, where } = window.BLOG;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ═════════════════════════ STEP 7 ═════════════════════════ */
    '78-7': {
      time: '150 min', level: 'Capstone', project: true,
      goals: [
        'Add comments under published posts, with a "who can delete a comment" rule covering three roles',
        'Keep drafts from leaking through the comment path (the same 404 for "draft" and "does not exist")',
        'Understand why the API returns comment text verbatim and why XSS is a concern of the place where it is displayed',
        'Paginate comments with a size cap and prove there is no N+1 (again)',
      ],
      blocks: [
        where('step-07', 'After this step: 129 green tests.'),
        ...window.BLOG.handsOn('step-07'),

        h('1. A comment is content written by strangers'),
        p('Comments are the first place where <em>untrusted</em> content enters the system. Three questions must be answered right at design time:'),
        table(['Question', 'Decision', 'Where it is enforced'], [
          ['Where can a comment be placed?', 'Only under a <strong>published</strong> post', '<code>publishedPost()</code> in <code>CommentService</code>'],
          ['Who can delete?', 'The comment author, the <strong>post author</strong> (moderating under their own post), or an administrator', '<code>CommentService.delete</code>'],
          ['What about malicious content (<code>&lt;script&gt;</code>)?', 'Store it and return it <strong>verbatim as JSON</strong>; never return <code>text/html</code>', 'Test + the client\'s responsibility when rendering'],
        ]),

        h('2. The service'),
        file('step-07', 'src/main/java/com/acme/blog/comment/CommentService.java', { from: 'public CommentResponse add', to: 'public PageResponse<CommentResponse> list' }),
        ul([
          'The comment author is <code>me.id()</code> from the token: the client cannot send an <code>authorId</code> (<code>CommentRequest</code> has only <code>body</code>).',
          '<code>users.getReferenceById(me.id())</code> only creates a reference and does not query the user: we already know this person exists because the token is valid.',
          'After <code>saveAndFlush</code> we reload with <code>findWithPostAndAuthorsById</code> so the response has the full author information without running into lazy loading outside the transaction.',
        ]),
        file('step-07', 'src/main/java/com/acme/blog/comment/CommentService.java', { from: 'Bình luận chỉ tồn tại dưới bài' }),
        note('<strong>One 404 for two situations</strong>: a draft post and a non-existent post both throw <code>post-not-found</code>. If a draft returned 403 or 400, a stranger could probe and learn "this id is a real draft". Same as ADR-0003 in step 5.'),

        h3('Reading the list and deleting'),
        file('step-07', 'src/main/java/com/acme/blog/comment/CommentService.java', { from: 'public PageResponse<CommentResponse> list', to: '    /**' }),
        file('step-07', 'src/main/java/com/acme/blog/comment/CommentService.java', { from: 'public void delete', to: 'Bình luận chỉ tồn tại dưới bài' }),
        p('The delete rule is an expression with three <code>||</code> operands. Anyone outside those three groups gets <strong>403</strong> (not 404) because comments under a public post are readable by everyone: there is nothing to hide.'),
        file('step-07', 'src/main/java/com/acme/blog/comment/CommentRepository.java', { from: '/** Danh sách bình luận của một bài' }),
        p('The list uses <code>@EntityGraph("author")</code> (a JOIN, since the relationship is many-to-one); the query used for the delete decision loads <code>post</code> and <code>post.author</code> in a single statement to learn who the "post author" is without issuing extra queries.'),

        h('3. A thin controller'),
        file('step-07', 'src/main/java/com/acme/blog/comment/CommentController.java', { from: '@PostMapping("/api/posts/{postId}/comments")', to: '@DeleteMapping("/api/comments/{id}")' }),
        p('The path <code>POST /api/posts/{postId}/comments</code> requires authentication thanks to the default "deny everything except the allow-list" rule (step 4); <code>GET</code> on the listed comments is public. There is no <code>@PreAuthorize</code> here because the rule depends on the <em>object</em> (who wrote which comment), so it lives in the service.'),

        h('4. Tests that describe behavior'),
        file('step-07', 'src/test/java/com/acme/blog/comment/CommentTest.java', { from: 'void htmlInACommentIsStoredAsPlainText', to: '    @Test' }),
        file('step-07', 'src/test/java/com/acme/blog/comment/CommentTest.java', { from: 'void cannotCommentOnADraftOrAnUnknownPost', to: 'void anyoneCanReadComments' }),
        file('step-07', 'src/test/java/com/acme/blog/comment/CommentTest.java', { from: 'void commentListIsPaginatedWithACapAndNoNPlusOne', to: '// ─────' }),
        file('step-07', 'src/test/java/com/acme/blog/comment/CommentTest.java', { from: 'void theCommentAuthorCanDeleteTheirOwnComment', to: 'void deletingNeedsAuthenticationAndAnExistingComment' }),
        file('step-07', 'src/test/java/com/acme/blog/comment/CommentTest.java', { from: 'void deletingAPostRemovesItsComments' }),
        p('The last test checks <code>ON DELETE CASCADE</code> in <code>V1__init_schema.sql</code>: deleting a post makes its comments disappear too, <strong>performed by the database</strong> and not by Java code looping over each comment.'),

        h('5. XSS: who is responsible?'),
        p('This API returns only JSON (<code>Content-Type: application/json</code>), so the browser never <em>executes</em> content returned by the API. The test <code>htmlInACommentIsStoredAsPlainText…</code> asserts two things: the string <code>&lt;script&gt;alert(1)&lt;/script&gt;</code> is returned verbatim, and the content type is not <code>text/html</code>.'),
        warn('<strong>Not "sanitizing" in the API does not mean it is safe.</strong> XSS happens where content is <em>displayed</em>: the client must encode it when inserting into HTML (React/Vue do this by default; <code>innerHTML</code>/<code>dangerouslySetInnerHTML</code> do not). Filtering HTML on the server with a regex is the wrong approach (there is always a way around it); if you really need to allow HTML/Markdown, use a sanitizing library with an allow-list and test it separately. This project\'s choice (documented in the README): store plain text, the client encodes.'),

        h('6. Known limitations'),
        ul([
          'No comment editing (only add/delete): keeps the attack surface small.',
          'No word filtering/spam control: rate limiting exists only for login (<code>LoginAttemptLimiter</code>, step 4); rate limiting comments is an exercise.',
          '<strong>A small mismatch I found while reading the code, not yet covered by a test</strong>: <code>delete</code> loads the comment regardless of whether the post is published or has been unpublished, so for a comment under an unpublished post a stranger gets 403 (exists) instead of 404. They would already need to know the comment\'s random UUID, so the severity is low, but it breaks the "for a draft post everything is 404" consistency. Exercise 3.',
        ]),

        h('7. Checkpoint'),
        ul([
          '129 green tests; tag <code>step-07</code>.',
          'You can name the three roles allowed to delete a comment and explain why the post author is one of them.',
          'You can explain why <code>&lt;script&gt;</code> is stored verbatim without causing XSS in the API, and where XSS actually happens.',
        ]),
      ],
      summary: [
        'Only comments under published posts; drafts and non-existent posts both return 404.',
        'Delete: the comment author, the post author or an admin; anyone else gets 403 (comments are public, nothing to hide).',
        'The API returns verbatim JSON, not HTML; encoding on display is the client\'s job. No regex filtering on the server.',
        'Deleting a post removes its comments via the database\'s <code>ON DELETE CASCADE</code>, covered by a test.',
      ],
      exercises: [
        { title: 'Build step 7 from scratch', desc: 'Write <code>CommentTest</code> FIRST (with all the delete cases for each role), then write the service.', hint: 'The matrix: four people (comment author, post author, admin, stranger) × delete.' },
        { title: 'Comment rate limiting', desc: 'At most 5 comments/minute per user. Do you reuse the idea of step 4\'s <code>LoginAttemptLimiter</code> or generalize it? Which status code do you return?', hint: '429 with <code>Retry-After</code>, same as step 3.' },
        { title: 'Fix the 404/403 mismatch', desc: 'Write a test proving that a stranger deleting a comment under an unpublished post gets 403 instead of 404. Fix <code>delete</code> to give a consistent result, then keep the test.', hint: 'For a draft, only the post author and admins are allowed to know it exists.' },
        { title: 'Safe Markdown', desc: 'Allow Markdown in comments. Where do you render it (server or client), which library do you use, and how do you test for XSS?', hint: 'Run a classic set of XSS payloads through both the storage path and the display path.' },
      ],
      quiz: [
        { q: 'Why can the post author delete comments under their own post?', options: ['For convenience', 'Moderation: they are responsible for the space under their own post', 'Because of JPA', 'For speed'], answer: 1, explain: 'This is a business rule, written down explicitly and covered by a test; it is not accidental.' },
        { q: 'Why does the API return <code>&lt;script&gt;…</code> verbatim without it becoming XSS?', options: ['Because Spring filters it', 'Because the response is JSON (not HTML); XSS happens when a client inserts it into HTML without encoding', 'Because of CSRF', 'Because of CORS'], answer: 1, explain: 'The defense is at the display layer: encode for the output context.' },
        { q: 'Why do a draft post and a non-existent post return the same 404?', options: ['To keep it short', 'So strangers cannot probe which draft posts exist', 'Because HTTP requires it', 'Because of caching'], answer: 1, explain: 'Two different responses create an "oracle" that reveals existence.' },
        { q: 'What mechanism makes comments disappear when a post is deleted?', options: ['A Java loop', '<code>ON DELETE CASCADE</code> in the database', 'An application trigger', 'A cron job'], answer: 1, explain: 'A database constraint is consistent no matter who deletes or by which path.' },
      ],
    },

    /* ═════════════════════════ STEP 8 ═════════════════════════ */
    '78-8': {
      time: '210 min', level: 'Capstone', project: true,
      goals: [
        'Build an admin area with defense in depth: path rules + <code>@PreAuthorize</code>',
        'Every admin action and its log entry live in the SAME transaction',
        'Make the audit log append-only with a database trigger, and know exactly what it does NOT prevent',
        'Disabling an account takes effect immediately (old tokens become invalid), you cannot disable yourself, and repeated operations are idempotent',
      ],
      blocks: [
        where('step-08', 'After this step: 147 green tests.'),
        ...window.BLOG.handsOn('step-08'),

        h('1. Why do we need an audit log?'),
        p('Administrators can delete other people\'s posts and disable accounts. With great power you must be able to answer: <em>who</em> did <em>what</em>, <em>when</em>, <em>why</em>, and <em>can that trail be erased?</em> The four principles of this step:'),
        table(['Principle', 'Implementation'], [
          ['The action and its trail are inseparable', 'The same <code>@Transactional</code>: both happen or neither does'],
          ['A reason is required', '<code>ReasonRequest</code>: <code>@NotBlank</code>, at most 500 characters; if missing, 400 and <strong>nothing is deleted</strong>'],
          ['Snapshot before deleting', 'The title and author are written to <code>details</code> because the post no longer exists afterwards'],
          ['The log cannot be edited or deleted', 'A PostgreSQL trigger: immutability enforced by the <strong>database</strong>, not just by code'],
        ]),

        h('2. The log table and the trigger'),
        file('step-08', 'src/main/resources/db/migration/V2__audit_log.sql'),
        ul([
          '<strong>Deliberately no foreign key</strong> to <code>app_user</code>: we store both <code>actor_id</code> and <code>actor_email</code> at the time of the action, so deleting an account or changing its email later does not lose or alter history.',
          'The <code>BEFORE UPDATE OR DELETE … FOR EACH ROW</code> trigger raises an error: even the application\'s own code cannot edit or delete a log row.',
          'This is <code>V2</code>: <strong>never edit V1</strong>; schema changes are always a new migration (step 11 has a test guarding this).',
        ]),
        warn('<strong>The real limits of "append-only"</strong> (read carefully, this is where it is often overstated):<br>• This trigger <strong>does not block <code>TRUNCATE</code></strong> (row-level triggers do not fire). The tests\' own <code>Db.reset</code> uses exactly that to clean data, proof right in this project.<br>• The table owner or a superuser can still <code>DROP TRIGGER</code> or disable it.<br>• A setup that is strict enough for production: the application\'s database account has only <code>INSERT, SELECT</code> on <code>audit_log</code> (<code>REVOKE UPDATE, DELETE, TRUNCATE</code>), migrations run under a different account, and the log is copied to an external write-only store. <em>I have not configured or verified this database-account permission setup in the project.</em><br>• The trigger is trustworthy against "someone accidentally or through an application bug corrupting the log", not against "a malicious database administrator".'),
        file('step-08', 'src/main/java/com/acme/blog/admin/AuditLog.java', { from: 'AuditLog(UUID actorId', to: 'public UUID getId' }),
        p('The entity has no setters and every column is <code>updatable = false</code>: the first layer of protection in Java; the trigger is the second layer in the database.'),

        h('3. The service: action + trail, one transaction'),
        file('step-08', 'src/main/java/com/acme/blog/admin/AdminService.java', { from: 'public void deletePost', to: 'public void deleteComment' }),
        ul([
          '<code>record(...)</code> runs <strong>before</strong> <code>posts.delete</code>: the data to log (title, author) is still there. If <code>delete</code> fails, the transaction rolls back and the log row disappears too: there is no trace of an action that did not happen.',
          'If the post does not exist, a 404 is thrown <em>before</em> logging: the test <code>deletingAMissingPostIs404AndLeavesNoAuditTrail</code> asserts the log table is empty.',
        ]),
        file('step-08', 'src/main/java/com/acme/blog/admin/AdminService.java', { from: 'public void setUserEnabled', to: 'public PageResponse<AuditEntryResponse> auditLog' }),
        ul([
          '<strong>You cannot disable yourself</strong> (409 <code>cannot-disable-self</code>): one wrong click must not leave the system without an administrator.',
          '<strong>Idempotent</strong>: disabling an already-disabled account returns 204 and <em>writes no extra log row</em>, because nothing changed. The log records only facts.',
        ]),
        file('step-08', 'src/main/java/com/acme/blog/admin/AdminService.java', { from: 'private void record' }),

        h('4. The controller: two layers of defense'),
        file('step-08', 'src/main/java/com/acme/blog/admin/AdminController.java', { from: '@RestController', to: 'private final AdminService service;' }),
        file('step-08', 'src/main/java/com/acme/blog/admin/AdminController.java', { from: '@PostMapping("/users/{id}/disable")', to: '@PostMapping("/users/{id}/enable")' }),
        p('<code>/api/admin/**</code> is already blocked in <code>SecurityConfig</code> with <code>hasRole("ADMIN")</code>; the class-level <code>@PreAuthorize</code> is the <strong>second layer</strong>: if someone accidentally edits or removes the path rule, the controller still protects itself. The two overlapping layers are intentional (defense in depth), and tests ensure both hold up on their own.'),
        note('<strong>A trade-off to know:</strong> the <code>DELETE</code> operations here <em>carry a JSON body</em> (to carry the <code>reason</code>). Spring accepts this, but some proxies, tools or HTTP libraries may drop the body of a <code>DELETE</code>. Alternatives: <code>POST /api/admin/posts/{id}/removal</code> or sending the reason in a header. The project chose a JSON body for simplicity and tested it with MockMvc; <em>I have not tried it through a real proxy</em>.'),

        h('5. Disabling an account takes effect IMMEDIATELY'),
        p('Disabling an account while its old token keeps working for 15 minutes is not really disabling it. Since step 4, permissions and the <code>enabled</code> state are loaded from the database on <em>every</em> request (instead of trusting claims in the JWT), so:'),
        file('step-08', 'src/test/java/com/acme/blog/admin/AdminTest.java', { from: 'void disablingAUserKillsTheirExistingToken', to: 'void enablingRestoresAccess' }),
        p('The cost: each request gets one extra user query (by primary key, cheap), which is what we chose to pay for the instant revocation that a pure JWT does not offer.'),

        h('6. Tests'),
        file('step-08', 'src/test/java/com/acme/blog/admin/AdminTest.java', { from: '@ParameterizedTest(name', to: 'private MvcTestResult call' }),
        p('For every admin endpoint: a guest gets 401 and a regular user gets 403. If you add an admin endpoint and forget to protect it, the matching CSV row (which you add) turns red. Step 9 extends this idea into a matrix for the <em>entire</em> API.'),
        file('step-08', 'src/test/java/com/acme/blog/admin/AdminTest.java', { from: 'void adminDeletesAPostAndTheActionIsAudited', to: 'void deletingAMissingPostIs404' }),
        file('step-08', 'src/test/java/com/acme/blog/admin/AdminTest.java', { from: 'void anAdminCannotDisableThemselves', to: 'void disablingAnUnknownUserIs404' }),
        file('step-08', 'src/test/java/com/acme/blog/admin/AdminTest.java', { from: 'void theAuditLogCanNeverBeEditedOrErasedNotEvenByTheApplicationItself' }),
        p('The last test runs <code>UPDATE</code> and <code>DELETE</code> directly through <code>JdbcTemplate</code> (bypassing all application code) and asserts that the trigger rejects them. It, too, only proves what the trigger can do, not what the warning box in section 2 describes.'),
        file('step-08', 'src/test/java/com/acme/blog/support/Db.java', { from: 'public static void reset' }),

        h('7. Two small but worthwhile details'),
        ul([
          '<code>auditLogListsNewestFirstAndIsPaginated</code> has a <code>Thread.sleep(5)</code> between two actions so <code>created_at</code> differs and the "newest first" order is deterministic. That is a test smell: it is better to inject the <code>MutableClock</code> (available since step 1) and advance time between the two actions. Exercise 4.',
          '<code>AuditLog</code> truncates <code>details</code> at 2000 characters, but with the current limits (title ≤ 200, reason ≤ 500, a few UUIDs) this never happens; it is only a safeguard so an input error cannot break logging. Logging must never be the thing that brings down an admin operation because of an overly long string.',
        ]),

        h('8. Checkpoint'),
        ul([
          '147 green tests; tag <code>step-08</code>.',
          'You run <code>update audit_log set details=\'x\'</code> in psql and see the trigger reject it; you can also say what the trigger does NOT prevent.',
          'You can explain why <code>record(...)</code> is in the same transaction as the action.',
        ]),
      ],
      summary: [
        'The admin action and its log row in one transaction; a reason is required; snapshot the data before deleting.',
        'Append-only log via a database trigger; it does not stop TRUNCATE or the table owner: production needs REVOKE on the application account and an external log store.',
        '<code>hasRole</code> in SecurityConfig + <code>@PreAuthorize</code> on the controller: defense in depth, both tested.',
        'Disabling an account is instant because permissions are loaded from the database on every request; you cannot disable yourself; repeated operations write no redundant log rows.',
      ],
      exercises: [
        { title: 'Build step 8 from scratch', desc: 'Write <code>V2__audit_log.sql</code> and the "cannot UPDATE/DELETE" test first, then write <code>AdminService</code>.', hint: 'Test the trigger with <code>JdbcTemplate</code> to bypass application code.' },
        { title: 'Tighten database account permissions', desc: 'Create two PostgreSQL roles: <code>blog_migrator</code> (schema owner) and <code>blog_app</code> (only <code>INSERT, SELECT</code> on <code>audit_log</code>). Write a test (Zonky or Testcontainers) proving that <code>blog_app</code> cannot <code>TRUNCATE</code>.', hint: 'You need two different DataSources: one for Flyway, one for the application.' },
        { title: 'Tamper evidence', desc: 'Add <code>prev_hash</code> and <code>hash</code> columns (SHA-256 of the previous row + content) to detect a silently edited log. What still cannot be detected?', hint: 'Deleting the whole tail of the chain, or rebuilding the entire chain, without an external anchor.' },
        { title: 'Remove Thread.sleep', desc: 'Change <code>auditLogListsNewestFirstAndIsPaginated</code> to use <code>MutableClock</code> instead of <code>Thread.sleep(5)</code>.', hint: 'The fake clock is already used in the step 4 tests.' },
        { title: 'An alternative to DELETE with a body', desc: 'Change <code>DELETE /api/admin/posts/{id}</code> to <code>POST …/removal</code>. Rewrite the tests and update OpenAPI. Which option do you choose and why?', hint: 'Consider HTTP semantics, how well it works through proxies, and idempotency.' },
      ],
      quiz: [
        { q: 'Why must the log row be in the same transaction as the action?', options: ['For speed', 'So there can be no action without a trail, nor a trail of an action that did not happen', 'Because JPA requires it', 'To save memory'], answer: 1, explain: 'Atomicity: both succeed or both roll back.' },
        { q: 'Which of the following does the append-only trigger NOT prevent?', options: ['UPDATE of a log row', 'DELETE of a log row', 'TRUNCATE of the table, or DROP TRIGGER by the table owner/superuser', 'All three are prevented'], answer: 2, explain: 'A row-level trigger does not catch TRUNCATE; the table owner can remove the trigger. You also need permissions and an external store.' },
        { q: 'Why does <code>audit_log</code> have no foreign key to <code>app_user</code>?', options: ['It was forgotten', 'So deleting/changing an account later does not lose or alter history', 'For speed', 'Because of UUIDs'], answer: 1, explain: 'History must be independent of the account\'s lifecycle.' },
        { q: 'Why does disabling an account take effect immediately even though the token is still valid?', options: ['The token is removed from the browser', 'Permissions and the enabled state are loaded from the database on every request', 'The JWT expires by itself', 'Because of caching'], answer: 1, explain: 'In exchange for one primary-key query per request; that is the price of instant revocation.' },
        { q: 'Why does disabling an already-disabled account write no extra log row?', options: ['To save disk', 'Because nothing changed; the log should record only facts', 'Because of a bug', 'Because of 204'], answer: 1, explain: 'An idempotent operation: the same result and no noise in the log.' },
      ],
    },

  });
  } finally {
    window.BLOG_LANG = 'vi';
  }
})();

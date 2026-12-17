(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 27 ───────────────────────── */
    27: {
      time: '100 min', level: 'Intermediate',
      goals: [
        'Read a raw HTTP request/response; understand methods, status codes, and the key headers',
        'Tell safe from idempotent and pick the right method for each operation',
        'Design a consistent REST API: resource naming, pagination, filtering, sorting, errors',
        'Use JSON correctly (data types, dates and times, money); read/write JSON with Jackson',
        'Call and mock up an API with curl, HttpClient, and the JDK HttpServer',
      ],
      blocks: [
        h('1. HTTP: a text-based request/response protocol'),
        p('HTTP is the foundation of every web API: the client sends a <strong>request</strong> and the server returns a <strong>response</strong>. Both consist of a start line, headers, a blank line, and then an optional body.'),
        code(J`
GET /api/books?query=clean&page=0&size=20 HTTP/1.1
Host: library.example.com
Accept: application/json
Authorization: Bearer eyJhbGciOi...
`, { lang: 'text', title: 'Request' }),
        code(J`
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: max-age=60
ETag: "v3"

{ "items": [ { "id": "B001", "title": "Clean Code" } ], "page": 0, "total": 1 }
`, { lang: 'text', title: 'Response' }),
        note('HTTP is <strong>stateless</strong>: each request carries all the information it needs (usually including an authentication token); the server does not "remember" earlier requests. This makes it easy to replicate servers to scale out.'),

        h('2. Methods: choose the right meaning'),
        table(['Method', 'Meaning', 'Safe?', 'Idempotent?', 'Request body'], [
          ['<code>GET</code>', 'Read a resource', '✓', '✓', 'No'],
          ['<code>POST</code>', 'Create / perform an action', '✗', '✗', 'Yes'],
          ['<code>PUT</code>', 'Replace the <em>entire</em> resource (or create at a given URL)', '✗', '✓', 'Yes'],
          ['<code>PATCH</code>', 'Modify <em>part</em> of it', '✗', 'Depends on design', 'Yes'],
          ['<code>DELETE</code>', 'Delete', '✗', '✓', 'Usually no'],
          ['<code>HEAD</code>', 'Like GET but returns headers only', '✓', '✓', 'No'],
          ['<code>OPTIONS</code>', 'Ask what the server supports (CORS preflight)', '✓', '✓', 'No'],
        ]),
        ul([
          '<strong>Safe</strong>: does not change server state. Browsers, crawlers, and caches may call it freely.',
          '<strong>Idempotent</strong>: calling it once or ten times leaves the same end result. This matters a lot when the network fails and the client <em>retries</em>: repeating <code>DELETE /books/7</code> is still safe, while repeating <code>POST /payments</code> might charge twice.',
          'For a <code>POST</code> that must not be duplicated (payments, orders), have the client send an <code>Idempotency-Key: &lt;uuid&gt;</code> header and have the server remember the result for that key.',
        ]),

        h('3. Status codes'),
        table(['Group', 'Code', 'Use when'], [
          ['2xx Success', '<code>200 OK</code>', 'Success, with a body'],
          ['', '<code>201 Created</code>', 'Resource created; include the header <code>Location: /books/42</code>'],
          ['', '<code>202 Accepted</code>', 'Received, will be processed asynchronously'],
          ['', '<code>204 No Content</code>', 'Success, no body (DELETE, PUT)'],
          ['3xx Redirection', '<code>301/308</code>, <code>302/307</code>', 'Moved permanently / temporarily'],
          ['', '<code>304 Not Modified</code>', 'The client\'s cached copy is still valid (with ETag)'],
          ['4xx Client error', '<code>400 Bad Request</code>', 'Malformed or invalid request'],
          ['', '<code>401 Unauthorized</code>', 'Not authenticated (not logged in / bad token)'],
          ['', '<code>403 Forbidden</code>', 'Authenticated but not permitted'],
          ['', '<code>404 Not Found</code>', 'No such resource'],
          ['', '<code>409 Conflict</code>', 'State conflict (duplicate email, editing a stale version)'],
          ['', '<code>422 Unprocessable Content</code>', 'Syntactically valid but the data violates business/validation rules'],
          ['', '<code>429 Too Many Requests</code>', 'Rate limit exceeded; include <code>Retry-After</code>'],
          ['5xx Server error', '<code>500 Internal Server Error</code>', 'Unexpected failure'],
          ['', '<code>502/503/504</code>', 'Bad gateway / overloaded or under maintenance / timeout'],
        ]),
        tip('Rule of thumb: <strong>4xx = you sent something wrong, do not retry it unchanged; 5xx = I failed, retrying later may work</strong>. Do not return <code>200</code> with <code>{"error": …}</code>: clients and monitoring tools will misread it.'),

        h('4. Important headers'),
        table(['Header', 'Meaning'], [
          ['<code>Content-Type</code>', 'The format of the body you are <em>sending</em> (<code>application/json</code>)'],
          ['<code>Accept</code>', 'The format the client <em>wants to receive</em>'],
          ['<code>Authorization</code>', 'Credentials: <code>Bearer &lt;token&gt;</code> or <code>Basic …</code>'],
          ['<code>Location</code>', 'URL of the resource just created / where to redirect to'],
          ['<code>Cache-Control</code>, <code>ETag</code>, <code>If-None-Match</code>', 'Caching and freshness checks (return 304 to save bandwidth)'],
          ['<code>Retry-After</code>', 'How long to wait before retrying (with 429/503)'],
          ['<code>Idempotency-Key</code>', 'Prevents duplicate processing of a POST'],
        ]),
        warn('Never put sensitive information (tokens, passwords, national ID numbers) in the <strong>URL/query string</strong>: it ends up in server logs, proxies, and browser history. Use headers or the body, and always use <strong>HTTPS</strong>.'),

        h('5. REST design'),
        p('REST is a design style: treat everything as a <strong>resource</strong> with its own URL, operate on it with standard HTTP methods, and stay stateless. URLs are <em>plural nouns</em>; the behavior lives in the method.'),
        table(['Purpose', 'Request', 'Typical response'], [
          ['List', '<code>GET /books</code>', '200 + a list (paginated)'],
          ['Detail', '<code>GET /books/42</code>', '200 or 404'],
          ['Create', '<code>POST /books</code>', '201 + <code>Location</code>'],
          ['Replace entirely', '<code>PUT /books/42</code>', '200 or 204'],
          ['Partial update', '<code>PATCH /books/42</code>', '200 or 204'],
          ['Delete', '<code>DELETE /books/42</code>', '204'],
          ['Sub-resource', '<code>GET /members/7/loans</code>', '200'],
          ['Business action', '<code>POST /loans/15/return</code>', '200 (treat "returning a book" as an event)'],
        ]),
        ul([
          '<strong>Wrong:</strong> <code>/getBooks</code>, <code>/book/delete?id=42</code>, <code>/createLoan</code>: verbs in the URL.',
          '<strong>Pagination:</strong> <code>?page=0&amp;size=20</code> (simple) or a <em>cursor</em> <code>?after=B042&amp;limit=20</code> (more stable when data changes). Always set a maximum for <code>size</code>.',
          '<strong>Filtering and sorting:</strong> <code>?status=OVERDUE&amp;sort=dueOn,asc</code>.',
          '<strong>Versioning:</strong> <code>/v1/books</code>, or via a header. Only create a new version when you are forced to make a change that breaks old clients. (Spring Framework 7 has native versioning support, lesson 35.)',
          'Do not leak your DB table structure through the API: use separate DTOs (<code>record</code>).',
        ]),
        code(J`
{
  "items": [
    { "id": "B001", "title": "Clean Code", "available": true },
    { "id": "B002", "title": "Effective Java", "available": false }
  ],
  "page": 0,
  "size": 20,
  "totalItems": 57
}
`, { lang: 'json', title: 'Paginated list' }),

        h('6. A uniform error format: Problem Details'),
        p('Every error should have the same shape so clients can handle them uniformly. The <strong>RFC 9457 Problem Details</strong> standard (<code>application/problem+json</code>) is supported out of the box by Spring through <code>ProblemDetail</code> (lesson 34):'),
        code(J`
HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json

{
  "type": "https://example.com/problems/loan-limit",
  "title": "Loan limit exceeded",
  "status": 422,
  "detail": "Member M001 has already borrowed 3/3 items.",
  "instance": "/loans",
  "errors": [ { "field": "memberId", "message": "limit reached" } ]
}
`, { lang: 'json' }),
        ul([
          'Messages for <strong>machines</strong>: <code>type</code>, <code>status</code> (stable). For <strong>humans</strong>: <code>title</code>, <code>detail</code>.',
          'Never expose stack traces, file paths, or SQL statements in error messages.',
        ]),

        h('7. JSON'),
        code(J`
{
  "id": "B001",
  "title": "Clean Code",
  "year": 2008,
  "price": "29.90",
  "tags": ["design", "refactoring"],
  "borrowedAt": "2026-12-04T09:30:00Z",
  "dueOn": "2026-12-25",
  "returnedAt": null,
  "publisher": { "name": "Prentice Hall" }
}
`, { lang: 'json' }),
        ul([
          'Types: object <code>{}</code>, array <code>[]</code>, string, number, boolean, <code>null</code>. <strong>No comments, no trailing commas</strong>, and keys must be in double quotes.',
          '<strong>Dates and times</strong>: ISO-8601 strings (<code>2026-12-04T09:30:00Z</code> for <code>Instant</code>, <code>2026-12-25</code> for <code>LocalDate</code>), matching <code>java.time</code> from lesson 16.',
          '<strong>Money</strong>: use a string ("29.90") or an integer in the smallest unit (<code>2990</code> cents). Floating-point numbers lose precision, and JavaScript is only exact up to 2^53.',
          '<strong>Field names</strong>: camelCase, consistent; decide clearly what <code>null</code> versus an absent field means.',
        ]),
        h3('Reading/writing JSON with Jackson'),
        code(J`
import tools.jackson.databind.json.JsonMapper;

record Book(String id, String title, int year) { }

JsonMapper mapper = JsonMapper.builder().build();        // create once, reuse (thread-safe)

String json = mapper.writeValueAsString(new Book("B001", "Clean Code", 2008));
// {"id":"B001","title":"Clean Code","year":2008}

Book book = mapper.readValue(json, Book.class);
`),
        note('The snippet above uses <strong>Jackson 3</strong> (package <code>tools.jackson</code>), the version Spring Boot 4 uses; its exceptions are unchecked. Jackson 2 uses <code>com.fasterxml.jackson.databind.ObjectMapper</code> and throws <code>IOException</code>. Annotations such as <code>@JsonProperty</code> still live in <code>com.fasterxml.jackson.annotation</code>. Check the documentation for the version you use; lesson 36 goes deeper.'),

        h('8. Hands-on with tools'),
        code(J`
# GET
curl -i "http://localhost:8080/api/books?query=clean"

# POST JSON
curl -i -X POST http://localhost:8080/api/loans \
     -H "Content-Type: application/json" \
     -d '{"memberId":"M001","itemId":"B001"}'

# Show headers only / use a token
curl -I http://localhost:8080/api/books
curl -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/me
`, { lang: 'bash', title: 'curl' }),
        code(J`
// The JDK's HttpClient
var client = HttpClient.newHttpClient();
var request = HttpRequest.newBuilder(URI.create("http://localhost:8080/api/loans"))
    .header("Content-Type", "application/json")
    .POST(HttpRequest.BodyPublishers.ofString("{\"memberId\":\"M001\",\"itemId\":\"B001\"}"))
    .build();

HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
System.out.println(response.statusCode() + " " + response.body());
`),
        code(J`
// A minimal HTTP server built into the JDK (enough for learning and experiments)
import com.sun.net.httpserver.HttpServer;

void main() throws IOException {
    var server = HttpServer.create(new InetSocketAddress(8080), 0);
    server.createContext("/api/hello", exchange -> {
        byte[] body = "{\"message\":\"hello\"}".getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json; charset=utf-8");
        exchange.sendResponseHeaders(200, body.length);
        try (var out = exchange.getResponseBody()) { out.write(body); }
    });
    server.start();
    System.out.println("http://localhost:8080/api/hello");
}
`, { title: 'MiniServer.java' }),
        tip('Document your API with <strong>OpenAPI</strong> (Swagger): one file describing every endpoint, parameter, and sample request/response. In Spring you can generate it automatically (lessons 33–35), and clients can in turn be generated from that same file.'),
      ],
      summary: [
        'HTTP: method + URL + headers + body; the response is a status code. It is stateless.',
        'Choose the method by meaning; understand safe/idempotent so retries are safe; sensitive POSTs need an <code>Idempotency-Key</code>.',
        '4xx is a client error, 5xx is a server error; return the right code, never "200 with an error".',
        'REST: resources are plural nouns, with pagination, filtering, sorting, and uniform errors (Problem Details).',
        'JSON: ISO-8601 dates and times, no floating-point for money; use Jackson for conversion.',
      ],
      exercises: [
        { title: 'Read raw HTTP', desc: 'Use <code>curl -v https://example.com</code> (or the browser\'s Network tab) and identify: the method, the path, the key request headers, the status code, and the response headers (<code>Content-Type</code>, <code>Cache-Control</code>…).', hint: 'Lines starting with <code>&gt;</code> are the request, <code>&lt;</code> the response.' },
        { title: 'Design the Library API', desc: 'List every endpoint for the Library application (items, members, loans/returns, reports): URL, method, success and error status codes, pagination/filtering. Write it up as a Markdown file or OpenAPI YAML.', hint: '"Returning a book" can be <code>POST /loans/{id}/return</code>; the overdue report is <code>GET /loans?status=OVERDUE</code>.' },
        { title: 'Mini server', desc: 'Use <code>HttpServer</code> to build <code>GET /api/books</code> returning JSON (Jackson), supporting <code>?query=</code>, and returning a Problem Details 404 for unknown paths. Try it with curl.', hint: 'Set <code>Content-Type: application/problem+json</code> for errors; read the query with <code>exchange.getRequestURI().getQuery()</code>.' },
        { title: 'Safe retry', desc: 'Write a client that calls an API that deliberately fails at random (503 / timeout). Retry only idempotent methods and only on 5xx/timeout errors; respect <code>Retry-After</code>; at most 3 attempts with increasing backoff.', hint: 'Explain why you should NOT automatically retry a <code>POST</code> that has no <code>Idempotency-Key</code>.' },
      ],
      quiz: [
        { q: 'You call <code>DELETE /books/7</code> twice in a row. Which statement is true?', options: ['It is guaranteed to produce two different results', 'DELETE is idempotent: the final state is the same', 'DELETE is safe', 'Retries cannot be used'], answer: 1, explain: 'After the first delete the book is gone; the second call may return 404, but the final state does not change. That is why DELETE is idempotent (but not safe).' },
        { q: 'The server refuses because the user is logged in but lacks permission. What should it return?', options: ['401', '403', '404', '500'], answer: 1, explain: '401 means not authenticated; 403 means authenticated but not allowed.' },
        { q: 'Why should you not return <code>200 OK</code> with a body of <code>{"error": "…"}</code>?', options: ['Because JSON has no error field', 'Because clients, caches, and monitoring tools rely on the status code to tell success from failure', 'Because HTTP forbids it', 'Because it wastes bandwidth'], answer: 1, explain: 'The status code is HTTP\'s shared contract; a wrong code breaks caching, retries, metrics, and automatic error handling.' },
        { q: 'What is the safest way to represent a price in JSON?', options: ['A floating-point number <code>29.9</code>', 'A string <code>"29.90"</code> or an integer in the smallest unit', 'A string with a symbol <code>"$29.9"</code>', 'A two-element array'], answer: 1, explain: 'Binary floating-point introduces rounding errors; use a decimal string or an integer in cents.' },
      ],
    },

    /* ───────────────────────── LESSON 28 ───────────────────────── */
    28: {
      time: '140 min', level: 'Intermediate',
      goals: [
        'Write clear unit tests using the Arrange–Act–Assert pattern with JUnit 5',
        'Use the powerful, readable assertions of AssertJ',
        'Write parameterized tests to cover many cases concisely',
        'Tell dummy/stub/mock/fake/spy apart; use Mockito where it fits',
        'Apply basic TDD and the principles that keep tests durable',
      ],
      blocks: [
        h('1. Why test, and what to test?'),
        p('Automated tests are a <strong>safety net</strong> for changing code: you can refactor and upgrade Spring/Java with confidence, knowing right away if you broke something. Tests are also living documentation describing the expected behavior.'),
        code(J`
        ▲  Few, slow, brittle       E2E / UI          (dozens)
       ╱ ╲
      ╱   ╲                         Integration       (hundreds: real DB, HTTP, Spring context)
     ╱     ╲
    ╱───────╲  Many, fast           Unit test         (thousands: one class, runs in milliseconds)
`, { lang: 'text', title: 'The test pyramid' }),
        p('The <strong>FIRST</strong> principles for unit tests: <strong>F</strong>ast, <strong>I</strong>ndependent (no dependence on execution order), <strong>R</strong>epeatable (same result anywhere), <strong>S</strong>elf-validating (reports pass/fail by itself), <strong>T</strong>imely (written promptly, close to when the code is written).'),

        h('2. Setup (Maven)'),
        code(J`
<dependencies>
  <dependency>
    <groupId>org.junit.jupiter</groupId>
    <artifactId>junit-jupiter</artifactId>
    <version>5.13.4</version>
    <scope>test</scope>
  </dependency>
  <dependency>
    <groupId>org.mockito</groupId>
    <artifactId>mockito-junit-jupiter</artifactId>
    <version>5.18.0</version>
    <scope>test</scope>
  </dependency>
  <dependency>
    <groupId>org.assertj</groupId>
    <artifactId>assertj-core</artifactId>
    <version>3.27.3</version>
    <scope>test</scope>
  </dependency>
</dependencies>
`, { lang: 'xml' }),
        note('Spring Boot Starter Test (<code>spring-boot-starter-test</code>) bundles JUnit, Mockito, and AssertJ so you do not declare each one. Newer JUnit versions keep the familiar Jupiter API, so what you learn here still applies. Run tests with <code>./mvnw test</code>.'),

        h('3. JUnit 5 basics'),
        p('The class under test:'),
        code(J`
public class PriceCalculator {
    public long totalWithDiscount(long amount, String tier) {
        if (amount < 0) throw new IllegalArgumentException("amount must be >= 0");
        return switch (tier) {
            case "VIP"   -> Math.round(amount * 0.8);
            case "STAFF" -> Math.round(amount * 0.7);
            default      -> amount;
        };
    }
}
`),
        code(J`
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;

class PriceCalculatorTest {

    private PriceCalculator calculator;

    @BeforeEach
    void setUp() {                                   // runs before EACH test: every test gets its own object
        calculator = new PriceCalculator();
    }

    @Test
    @DisplayName("VIP gets 20% off")
    void vipGetsTwentyPercentOff() {
        // Arrange
        long amount = 1_000_000;
        // Act
        long total = calculator.totalWithDiscount(amount, "VIP");
        // Assert
        assertEquals(800_000, total);
    }

    @Test
    void rejectsNegativeAmount() {
        var ex = assertThrows(IllegalArgumentException.class,
                () -> calculator.totalWithDiscount(-1, "VIP"));
        assertTrue(ex.getMessage().contains("amount"));
    }
}
`, { title: 'PriceCalculatorTest.java' }),
        table(['Annotation', 'Meaning'], [
          ['<code>@Test</code>', 'Marks a test'],
          ['<code>@BeforeEach</code> / <code>@AfterEach</code>', 'Runs before/after each test'],
          ['<code>@BeforeAll</code> / <code>@AfterAll</code>', 'Runs once for the whole class (the method must be <code>static</code>)'],
          ['<code>@DisplayName</code>', 'A readable name shown in reports'],
          ['<code>@Nested</code>', 'Groups tests by context in an inner class'],
          ['<code>@Disabled</code>', 'Temporarily skip (include a reason)'],
          ['<code>@Timeout</code>', 'Fails if it runs too long'],
          ['<code>@TempDir</code>', 'A self-cleaning temporary directory, handy for file tests'],
        ]),
        code(J`
// Several assertions at once: reports EVERY failure instead of stopping at the first
assertAll("user info",
    () -> assertEquals("An", user.name()),
    () -> assertEquals("an@example.com", user.email()),
    () -> assertTrue(user.active()));

@Nested
class WhenAmountIsZero {
    @Test void returnsZero() { assertEquals(0, calculator.totalWithDiscount(0, "VIP")); }
}
`),
        warn('Keep each test <strong>independent</strong>: do not use mutable static variables or rely on execution order. JUnit may run tests in any order (and in parallel if enabled).'),

        h('4. Parameterized tests'),
        p('The same logic over many data sets, without copy-pasting tests:'),
        code(J`
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;

@ParameterizedTest(name = "{0} on tier {1} → {2}")
@CsvSource({
    "1000000, VIP,    800000",
    "1000000, STAFF,  700000",
    "1000000, NORMAL, 1000000",
    "0,       VIP,    0",
})
void appliesTierDiscount(long amount, String tier, long expected) {
    assertEquals(expected, calculator.totalWithDiscount(amount, tier));
}

@ParameterizedTest
@ValueSource(longs = { -1, -100, Long.MIN_VALUE })
void rejectsAnyNegativeAmount(long amount) {
    assertThrows(IllegalArgumentException.class, () -> calculator.totalWithDiscount(amount, "VIP"));
}

@ParameterizedTest
@MethodSource("invalidEmails")
void rejectsInvalidEmail(String email) {
    assertThrows(IllegalArgumentException.class, () -> new Email(email));
}
static Stream<String> invalidEmails() { return Stream.of("", " ", "no-at-sign", "@no-local"); }
`),

        h('5. AssertJ: readable assertions'),
        p('AssertJ lets you write <em>fluent</em> assertions, gives automatic suggestions in the IDE, and produces more detailed failure messages than <code>assertEquals</code>.'),
        code(J`
import static org.assertj.core.api.Assertions.*;

assertThat(total).isEqualTo(800_000);
assertThat(name).isNotBlank().startsWith("A").hasSize(2);

assertThat(books)
    .hasSize(3)
    .extracting(Book::title)
    .containsExactlyInAnyOrder("Clean Code", "Effective Java", "Refactoring");

assertThat(users).filteredOn(User::active).allSatisfy(u -> assertThat(u.email()).contains("@"));

assertThat(order).usingRecursiveComparison().isEqualTo(expectedOrder);    // compares field by field

assertThatThrownBy(() -> calculator.totalWithDiscount(-1, "VIP"))
    .isInstanceOf(IllegalArgumentException.class)
    .hasMessageContaining("amount");

assertThat(Optional.of("x")).contains("x");
assertThat(map).containsEntry("a", 1).doesNotContainKey("z");
`),

        h('6. Test doubles and Mockito'),
        p('Real classes often depend on a DB, the network, email, or the clock. In unit tests you replace them with <strong>test doubles</strong>:'),
        table(['Type', 'What it is', 'Example'], [
          ['<strong>Dummy</strong>', 'Only fills a parameter, never actually used', '<code>null</code> or an empty object'],
          ['<strong>Stub</strong>', 'Returns canned answers', 'A repository that always returns one user'],
          ['<strong>Mock</strong>', 'Records calls so you can <em>verify</em> them afterwards', 'Confirm <code>notifier.send()</code> was called exactly once'],
          ['<strong>Fake</strong>', 'A real but simplified implementation', 'A repository backed by a <code>HashMap</code>'],
          ['<strong>Spy</strong>', 'A real object that you partially track/override', 'Rarely needed'],
        ]),
        code(J`
public class OrderService {
    private final OrderRepository repo;
    private final Notifier notifier;

    public OrderService(OrderRepository repo, Notifier notifier) {
        this.repo = repo;
        this.notifier = notifier;
    }

    public Order place(Order order) {
        if (order.items().isEmpty()) throw new IllegalArgumentException("Order is empty");
        Order saved = repo.save(order);
        notifier.orderPlaced(saved);
        return saved;
    }
}
`, { title: 'The class under test' }),
        code(J`
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock OrderRepository repo;
    @Mock Notifier notifier;
    @InjectMocks OrderService service;               // creates OrderService and injects the two mocks via the constructor

    @Test
    void savesOrderAndNotifies() {
        var order = new Order(List.of(new Item("B001", 1)));
        var saved = new Order(77L, order.items());
        when(repo.save(order)).thenReturn(saved);            // stub: teach the mock how to answer

        Order result = service.place(order);

        assertThat(result.id()).isEqualTo(77L);
        verify(notifier).orderPlaced(saved);                  // mock: confirm the important interaction
    }

    @Test
    void doesNotSaveEmptyOrder() {
        assertThatThrownBy(() -> service.place(new Order(List.of())))
            .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(repo, notifier);                 // must neither save nor send a notification
    }

    @Test
    void capturesWhatWasSaved() {
        var captor = ArgumentCaptor.forClass(Order.class);
        when(repo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        service.place(new Order(List.of(new Item("B001", 2))));

        verify(repo).save(captor.capture());
        assertThat(captor.getValue().items()).hasSize(1);
    }

    @Test
    void propagatesRepositoryFailure() {
        when(repo.save(any())).thenThrow(new IllegalStateException("DB down"));
        assertThatThrownBy(() -> service.place(new Order(List.of(new Item("B001", 1)))))
            .isInstanceOf(IllegalStateException.class);
        verify(notifier, never()).orderPlaced(any());
    }
}
`, { title: 'OrderServiceTest.java' }),
        warn('Do not overuse mocks. Too many <code>verify</code> calls glue the test to the <em>implementation</em>: when you refactor the internals without changing behavior, the tests still break. Prefer <strong>checking results/state</strong>; only <code>verify</code> interactions that are important behavior (sending mail, saving data). For repositories, an in-memory <strong>fake</strong> often makes the test more readable than dozens of <code>when(...)</code> lines.'),
        note('Rule: <strong>do not mock what you do not own</strong> (third-party libraries, <code>HttpClient</code>); wrap it behind your own interface and mock that interface. Do not mock value objects such as a <code>record</code>; create real ones. Mockito strict stubs (the default with <code>MockitoExtension</code>) report an error if you declare a stub that is never used: a way to catch dead code.'),
        code(J`
// Time is a dependency: inject a Clock (lesson 23) to make tests repeatable
@Test
void subscriptionExpiresAtDeadline() {
    var clock = Clock.fixed(Instant.parse("2026-12-04T00:00:00Z"), ZoneOffset.UTC);
    var service = new SubscriptionService(clock);

    var sub = new Subscription(Instant.parse("2026-12-03T23:59:59Z"));
    assertThat(service.isExpired(sub)).isTrue();
}
`),

        h('7. TDD: write the test first'),
        ol([
          '<strong>Red:</strong> write one small test for behavior that does not exist yet; run it and watch it <em>fail</em> (confirming the test can actually detect something).',
          '<strong>Green:</strong> write the simplest code that makes the test pass.',
          '<strong>Refactor:</strong> clean up the code (and the tests) while everything is green. Repeat with the next behavior.',
        ]),
        code(J`
// Cycle 1 (Red): the test fails because the class does not exist yet
@Test void zeroItemsCostsZero() { assertThat(new Cart().total()).isZero(); }

// Cycle 2: add one item; Cycle 3: several items; Cycle 4: discount code …
// Each cycle takes only a few minutes, and you always have a green test to lean on.
`),
        tip('TDD is not required for every line of code, but it is very effective for <strong>complex business logic</strong> and for fixing bugs: write a test that reproduces the bug (it fails) first, then fix it until green. That bug can never silently come back.'),

        h('8. Practices for durable tests'),
        ul([
          '<strong>Test behavior, not implementation.</strong> A test should survive when you change how things work inside.',
          '<strong>One concept per test</strong>, with a name that says it clearly: <code>rejectsLoanWhenMemberHasThreeItems</code>.',
          '<strong>No logic in tests</strong> (<code>if</code>, loops computing the expected result): use hard-coded values.',
          '<strong>Deterministic:</strong> no <code>Thread.sleep</code>, no real time, no unseeded randomness. For async code use a library such as <em>Awaitility</em>.',
          '<strong>Test the boundary cases too:</strong> empty, null, 0, negative, maximum, duplicates.',
          '<strong>Coverage</strong> (JaCoCo) helps find untested areas; it does not prove the tests are good. Do not chase 100%.',
          'Naming: unit tests <code>*Test</code> run in the <code>test</code> phase (Surefire); integration tests <code>*IT</code> run in <code>verify</code> (Failsafe).',
          'Flaky tests must be fixed or quarantined immediately, because they make the whole team lose trust in the test suite.',
        ]),
      ],
      summary: [
        'The Arrange–Act–Assert pattern; every test independent, fast, and deterministic.',
        'JUnit 5: <code>@Test</code>, <code>@BeforeEach</code>, <code>@ParameterizedTest</code>, <code>assertThrows</code>, <code>assertAll</code>.',
        'AssertJ for readable assertions: <code>assertThat(...)</code>, <code>extracting</code>, <code>assertThatThrownBy</code>.',
        'Mockito: stub with <code>when</code>, verify interactions with <code>verify</code>, but do not overuse mocks; prefer fakes and checking results.',
        'TDD: Red → Green → Refactor. Inject a <code>Clock</code> into time-dependent code.',
      ],
      exercises: [
        { title: 'Tests for PriceCalculator', desc: 'Write complete tests for <code>PriceCalculator</code>: the tiers, boundaries (0, <code>Long.MAX_VALUE</code>, careful of overflow), negative numbers; use <code>@ParameterizedTest</code> where it makes sense.', hint: 'Multiplying <code>Long.MAX_VALUE</code> by 0.8 as a <code>double</code> loses precision. This is a real bug that boundary tests will uncover; fix the code.' },
        { title: 'Test OrderService with mocks and with a fake', desc: 'Write the test above using Mockito; then rewrite it with an <code>InMemoryOrderRepository</code> (fake) and a <code>Notifier</code> that records into a list. Compare readability and resilience when you refactor.', hint: 'Try changing <code>place</code> to call <code>repo.save</code> twice and then reuse the result: which tests break?' },
        { title: 'TDD a kata', desc: 'Do the <strong>String Calculator</strong> kata (<code>add("1,2,3") = 6</code>, custom delimiters, negative numbers throw an exception) entirely with TDD, committing after each Red/Green cycle.', hint: 'Add only one requirement per cycle; commit messages should clearly say "test: …" / "feat: …".' },
        { title: 'Test with a Clock', desc: 'Write a <code>LateFeeCalculator</code> that computes a fine based on days overdue (relative to an injected <code>Clock</code>). Test the cases: on time, 1 day late, 30 days late, crossing midnight between two time zones.', hint: '<code>Clock.fixed(instant, zone)</code>; mind the time zone when converting to a date.' },
      ],
      quiz: [
        { q: 'Which test structure pattern is correct?', options: ['Assert → Act → Arrange', 'Arrange → Act → Assert', 'Act → Arrange → Assert', 'No structure needed'], answer: 1, explain: 'Prepare the data, perform the behavior, then check the result.' },
        { q: 'Which test is most likely to break when you refactor internals without changing behavior?', options: ['A test that checks the return value', 'A test with many <code>verify</code> calls on internal invocations', 'A test that uses a fake', 'A test with a clear name'], answer: 1, explain: 'Overly detailed verification ties the test to the implementation. Prefer checking results and only verify important interactions.' },
        { q: 'Why inject a <code>Clock</code> into a class instead of calling <code>Instant.now()</code>?', options: ['Instant.now() is slow', 'It allows a fixed clock so tests are repeatable', 'Clock is mandatory in Java 25', 'So you can use a mock'], answer: 1, explain: 'Real time makes tests non-deterministic; <code>Clock.fixed</code> removes that factor.' },
        { q: 'In TDD, what is the "Red" step for?', options: ['Fixing syntax errors', 'Confirming the test really fails when the code does not exist yet, so it can actually catch bugs', 'Cleaning up code', 'Running coverage'], answer: 1, explain: 'A test that has never failed gives you no certainty about what it is checking.' },
      ],
    },

    /* ─────────────────────── PHASE 3 PROJECT ─────────────────────── */
    p3: {
      time: '10–14 hours', level: 'Capstone',
      project: true,
      goals: [
        'Turn the Library project (Phase 1) into a professional Java project: multi-module Maven, Git with a workflow, automated tests',
        'Replace file storage with PostgreSQL (plain JDBC) with a schema, indexes, and transactions',
        'Provide a minimal REST API using the JDK HttpServer and Jackson, with standard Problem Details errors',
      ],
      blocks: [
        h('1. The brief'),
        p('Take the <strong>Library management</strong> application from the Phase 1 project and <strong>upgrade</strong> it to industry standards. The goal is not to add many features but to raise quality: structure, tests, data, programming interface, and workflow.'),

        h('2. Requirements'),
        h3('A. Multi-module Maven structure'),
        ul([
          'A parent <code>library-parent</code> (packaging <code>pom</code>) with <code>dependencyManagement</code>, Java 25 (<code>maven.compiler.release</code>), and the Maven Wrapper.',
          '<code>core</code>: models (record/sealed), services, repository interfaces, exceptions. It must <strong>not</strong> depend on JDBC or HTTP.',
          '<code>persistence</code>: repository implementations using JDBC + PostgreSQL; <code>runtime</code> scope for the driver.',
          '<code>api</code>: the HTTP server and JSON (Jackson); <code>cli</code> (optional): keep the old command-line interface.',
          '<code>./mvnw clean verify</code> must pass green from a clean machine.',
        ]),
        h3('B. PostgreSQL database'),
        ul([
          'SQL schema: <code>members</code>, <code>items</code> (the item type stored in a <code>type</code> column + <code>CHECK</code>), <code>loans</code>; with proper PKs, FKs, <code>UNIQUE(email)</code>, and <code>CHECK</code>s.',
          '<strong>Business constraints in the DB:</strong> an item may have at most one <em>open</em> loan (hint: a partial unique index <code>WHERE returned_on IS NULL</code>).',
          'Indexes for the queries you actually use; prove one index with <code>EXPLAIN ANALYZE</code> on 100,000 generated rows.',
          'Every query uses <code>PreparedStatement</code>; the borrow operation runs in <strong>a single transaction</strong>.',
          'Run PostgreSQL with Docker Compose (<code>compose.yaml</code>) so anyone can set it up.',
          'SQL reports: top 5 most borrowed items, overdue loans per member, loans per month (JOIN, GROUP BY, window functions).',
        ]),
        h3('C. REST API'),
        code(J`
GET    /api/items?query=&page=0&size=20     200 + paginated list
GET    /api/items/{id}                       200 | 404
POST   /api/members                          201 + Location | 409 (duplicate email) | 422 (invalid data)
POST   /api/loans                            201 | 404 | 409 (already borrowed) | 422 (limit exceeded)
POST   /api/loans/{id}/return                200 (with late fee) | 404 | 409 (already returned)
GET    /api/reports/overdue                  200
`, { lang: 'text' }),
        ul([
          'Use <code>com.sun.net.httpserver.HttpServer</code> + Jackson; handle requests on virtual threads (<code>setExecutor(Executors.newVirtualThreadPerTaskExecutor())</code>).',
          'Every error returns <code>application/problem+json</code> per RFC 9457; business exceptions map to meaningful status codes, with no stack traces exposed.',
          'Separate DTOs for requests/responses (records); never return internal entities directly.',
          'Write an <code>openapi.yaml</code> describing the endpoints, plus <code>curl</code> scripts in the README.',
        ]),
        h3('D. Testing'),
        ul([
          'Unit tests for <code>core</code>: JUnit 5 + AssertJ + Mockito (or fakes); parameterized tests for the fine/limit rules; <code>Clock.fixed</code> for time.',
          'Integration tests for <code>persistence</code> against a real PostgreSQL (Testcontainers is an option; or Compose at this stage). Each test starts with clean data.',
          'API tests: start the server on a random port and call it with <code>HttpClient</code>.',
          'Distinguish <code>*Test</code> (Surefire) from <code>*IT</code> (Failsafe); a JaCoCo report with <code>core</code> ≥ 80% line coverage (as a guideline, not a goal).',
        ]),
        h3('E. Git and workflow'),
        ul([
          'A repo on GitHub, a proper <code>.gitignore</code>, and no secrets (DB configuration read from environment variables).',
          'Work using GitHub Flow: <strong>at least 6 Pull Requests</strong> from separate branches, which you review yourself; commit messages follow Conventional Commits.',
          'At least once, <strong>deliberately create and resolve a conflict</strong>; at least one bug-fix commit accompanied by a test that reproduces the bug.',
          'Tag <code>v1.0.0</code> when finished. The README has instructions to build, run, and test, and a module diagram.',
          'Optional: a GitHub Actions workflow running <code>./mvnw verify</code> on every PR (preparation for lesson 66).',
        ]),

        h('3. Suggested structure'),
        code(J`
library/
├── pom.xml                         parent
├── mvnw, mvnw.cmd, .mvn/
├── compose.yaml                    PostgreSQL
├── README.md, openapi.yaml, .gitignore
├── core/                           model, service, repository (interface), exception
├── persistence/
│   ├── src/main/resources/db/schema.sql
│   └── src/main/java/.../JdbcItemRepository.java …
├── api/                            HttpServer, handlers, DTO, ProblemDetail
└── cli/                            (optional)
`, { lang: 'text' }),

        h('4. Implementation roadmap'),
        table(['Stage', 'Work to do', 'Suggested time'], [
          ['1', 'Set up the repo and parent POM, split out the <code>core</code> module; move the old code in; unit-test the fine/limit logic', '2 hours'],
          ['2', 'Compose + SQL schema + <code>JdbcItemRepository/MemberRepository/LoanRepository</code>; integration tests', '3 hours'],
          ['3', 'Borrow/return transactions; the "one open loan" constraint; SQL reports', '2 hours'],
          ['4', 'REST API, DTOs, Problem Details; API tests', '3 hours'],
          ['5', 'Indexes + <code>EXPLAIN ANALYZE</code>; OpenAPI; README; tag <code>v1.0.0</code>', '2 hours'],
        ]),

        h('5. Self-assessment criteria'),
        ul([
          'Clone onto a clean machine, run <code>docker compose up -d</code> and then <code>./mvnw clean verify</code>: it is green.',
          '<code>core</code> has no import of <code>java.sql</code> or <code>com.sun.net.httpserver</code> (clean architecture).',
          'Nowhere is a string concatenated into SQL; trying an input like <code>\' OR \'1\'=\'1</code> has no effect.',
          'Two concurrent requests to borrow the same item: only one succeeds, the other gets 409 (thanks to the DB constraint, not an <code>if</code> in the code).',
          'Every API error has <code>type/title/status/detail</code>; no stack trace appears in a response.',
          'The Git history reads like a story: small commits, clear messages, PRs with descriptions.',
        ]),
        h3('Extensions'),
        ul([
          'Add versioned migrations (Flyway) in place of a single schema file (preparation for lesson 42).',
          'Cursor-based pagination instead of offset; ETag/<code>If-None-Match</code> for <code>GET /items/{id}</code>.',
          'Simple rate limiting (429 + <code>Retry-After</code>) with a <code>Semaphore</code> or a token bucket.',
          'Move the build to Gradle in a separate branch and compare build times.',
        ]),
      ],
      summary: [
        'After this project you have the full "craft toolkit": build, version control, SQL, HTTP/JSON, and testing.',
        'Much of what is here (raw JDBC, HttpServer) will be automated by Spring Boot in Phases 4–5, and because you did it by hand, you understand what it is doing.',
        'Keep this repo as the foundation for the Spring phase: you will migrate this very application to Spring Boot.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

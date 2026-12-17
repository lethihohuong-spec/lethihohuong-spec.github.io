(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 34 ───────────────────────── */
    34: {
      time: '90 min', level: 'Intermediate',
      goals: [
        'Handle errors centrally with @RestControllerAdvice and @ExceptionHandler',
        'Return errors in the standard Problem Details format (RFC 9457) with ProblemDetail',
        'Map business exceptions to meaningful status codes',
        'Standardize validation errors; never leak sensitive information; log at the right level',
      ],
      blocks: [
        h('1. Why centralized error handling?'),
        p('If you leave the defaults, an <code>ItemNotFoundException</code> becomes a <code>500</code> with a hard-to-read error page. If every controller does its own <code>try/catch</code>, errors look different everywhere and code gets duplicated. The solution: <strong>the service throws meaningful business exceptions, and a single class turns them into HTTP responses</strong> in a consistent format (lesson 27).'),
        code(J`
Controller ─► Service ─► throw new ItemNotFoundException("B001")
                                     │ (exception propagates up)
                                     ▼
              @RestControllerAdvice  ──►  404 + application/problem+json
`, { lang: 'text' }),

        h('2. Business exceptions'),
        code(J`
// Common base class, unchecked (lesson 11): propagates easily, no mandatory try/catch
public abstract class LibraryException extends RuntimeException {
    protected LibraryException(String message) { super(message); }
}

public class ItemNotFoundException extends LibraryException {
    public ItemNotFoundException(String id) { super("Item not found: " + id); }
}
public class ItemUnavailableException extends LibraryException { … }       // already borrowed
public class LoanLimitExceededException extends LibraryException { … }     // limit exceeded
public class DuplicateEmailException extends LibraryException { … }
`),
        table(['Exception', 'Status', 'Reason'], [
          ['<code>ItemNotFoundException</code>', '404', 'The resource does not exist'],
          ['<code>ItemUnavailableException</code>', '409', 'Conflicts with the current state'],
          ['<code>DuplicateEmailException</code>', '409', 'Duplicate unique data'],
          ['<code>LoanLimitExceededException</code>', '422', 'Syntactically valid but violates a business rule'],
          ['DTO validation violation', '400', 'The input has the wrong shape'],
          ['Unexpected error', '500', 'Server error, no details exposed'],
        ]),

        h('3. @RestControllerAdvice and ProblemDetail'),
        code(J`
@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ItemNotFoundException.class)
    ProblemDetail notFound(ItemNotFoundException ex) {
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        pd.setTitle("Resource not found");
        pd.setType(URI.create("https://example.com/problems/not-found"));
        return pd;
    }

    @ExceptionHandler({ItemUnavailableException.class, DuplicateEmailException.class})
    ProblemDetail conflict(LibraryException ex) {
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        pd.setTitle("Data conflict");
        return pd;
    }

    @ExceptionHandler(LoanLimitExceededException.class)
    ProblemDetail businessRule(LoanLimitExceededException ex) {
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_ENTITY, ex.getMessage());
        pd.setTitle("Business rule violation");
        return pd;
    }

    // Last line of defense: do NOT leak internal details to the outside
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception ex) {
        String errorId = UUID.randomUUID().toString();
        log.error("Unexpected error, errorId={}", errorId, ex);               // details stay in the LOG
        var pd = ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR,
                "An error occurred. Reference ID: " + errorId);                 // the user only sees an ID to report
        pd.setTitle("Server error");
        return pd;
    }
}
`, { title: 'ApiExceptionHandler.java' }),
        code(J`
HTTP/1.1 404
Content-Type: application/problem+json

{
  "type": "https://example.com/problems/not-found",
  "title": "Resource not found",
  "status": 404,
  "detail": "Item not found: B001",
  "instance": "/api/items/B001"
}
`, { lang: 'json' }),
        note('Spring fills in <code>instance</code> automatically with the request path. <code>ProblemDetail</code> lets you add extension fields with <code>pd.setProperty("key", value)</code>. Extending <code>ResponseEntityExceptionHandler</code> makes the standard Spring MVC exceptions (wrong method, wrong media type, missing parameter, unreadable body…) return the same Problem Details format too.'),
        tip('Want Problem Details for the standard MVC errors without writing a handler? Enable <code>spring.mvc.problemdetails.enabled=true</code>. Once you write a <code>@RestControllerAdvice</code> that extends <code>ResponseEntityExceptionHandler</code> as above, you control both groups.'),

        h('4. Validation errors'),
        code(J`
@Override
protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
        HttpHeaders headers, HttpStatusCode status, WebRequest request) {

    var errors = ex.getBindingResult().getFieldErrors().stream()
            .map(fe -> Map.of("field", fe.getField(),
                              "message", String.valueOf(fe.getDefaultMessage())))
            .toList();

    var pd = ProblemDetail.forStatusAndDetail(status, "The submitted data is invalid");
    pd.setTitle("Validation failed");
    pd.setProperty("errors", errors);
    return handleExceptionInternal(ex, pd, headers, status, request);
}
`),
        code(J`
{
  "type": "about:blank",
  "title": "Validation failed",
  "status": 400,
  "detail": "The submitted data is invalid",
  "instance": "/api/items",
  "errors": [
    { "field": "title",    "message": "must not be blank" },
    { "field": "loanDays", "message": "must be less than or equal to 90" }
  ]
}
`, { lang: 'json' }),
        p('For constraints placed on individual parameters (<code>@RequestParam @Min(1) int size</code>), Spring 6.1+ throws <code>HandlerMethodValidationException</code>; <code>ResponseEntityExceptionHandler</code> already has a <code>handleHandlerMethodValidationException</code> method you can override in the same way.'),
        tip('Default validation messages are in English. You can set <code>message = "{item.title.required}"</code> on the annotation and provide a <code>messages_vi.properties</code> file (and equivalents for other languages) to return messages in the client\'s language (<code>Accept-Language</code>).'),

        h('5. Things not to forget'),
        ul([
          '<strong>Never leak stack traces, SQL statements, or file paths</strong> in responses. Boot already disables them by default (<code>server.error.include-stacktrace=never</code>); keep it that way.',
          '<strong>Log at the right level:</strong> client-caused 4xx errors are normal (a short <code>INFO/WARN</code> log, no stack trace); 5xx errors are your fault (log at <code>ERROR</code> with the stack trace and <code>errorId</code>).',
          '<strong>Don\'t use 404 to mask</strong> authorization errors everywhere: for resources owned by someone else, returning 404 instead of 403 is a deliberate choice to avoid revealing that they exist; decide on a policy and apply it consistently.',
          '<strong>One exception, one meaning.</strong> Don\'t throw a generic <code>RuntimeException("error")</code>; give it a name so the handler (and whoever reads the logs) can understand it.',
          '<strong>Test:</strong> every exception → status → body needs a test (lesson 59).',
        ]),
        code(J`
// Alternative when you just need to attach a status to a very simple exception
@ResponseStatus(HttpStatus.NOT_FOUND)
class ReportNotFoundException extends RuntimeException { … }

// Or throw it directly from any code
throw new ErrorResponseException(HttpStatus.CONFLICT, ProblemDetail.forStatus(HttpStatus.CONFLICT), null);
`),
      ],
      summary: [
        'The service throws business exceptions; <code>@RestControllerAdvice</code> turns them into a consistent HTTP response.',
        '<code>ProblemDetail</code> (RFC 9457) is the standard error format: <code>type/title/status/detail/instance</code> plus extensions.',
        'Have a catch-all <code>Exception.class</code> handler that returns a generic 500 and logs the details with a reference ID.',
        'Validation errors return a list of field + message; never leak stack traces; log 4xx lightly and 5xx in full.',
      ],
      exercises: [
        { title: 'Handler for the Library', desc: 'Implement <code>ApiExceptionHandler</code> for the 4 business exceptions plus the catch-all. Use curl to verify each status code and body.', hint: 'Make <code>ItemService.get</code> throw <code>ItemNotFoundException</code> for a non-existent id.' },
        { title: 'Nice validation errors', desc: 'Override <code>handleMethodArgumentNotValid</code> as shown above. Add handling for <code>HandlerMethodValidationException</code> (an invalid <code>@RequestParam</code>) and for unreadable JSON (<code>HttpMessageNotReadableException</code>).', hint: 'Send JSON with a missing bracket to trigger the body-reading error.' },
        { title: 'Error reference ID', desc: 'For 500 errors, generate an <code>errorId</code> and put it in both the log (<code>ERROR</code> + stack trace) and the response. Check it by deliberately throwing a <code>NullPointerException</code>.', hint: 'After lesson 37, put <code>errorId</code>/<code>requestId</code> into the MDC so every log line of that request carries the same ID.' },
        { title: 'Test the errors', desc: 'Write tests (MockMvc or <code>RestTestClient</code>, briefly; lesson 59 goes deeper) that check: non-existent id → 404 with <code>application/problem+json</code>; invalid body → 400 with an <code>errors</code> list.', hint: 'Check <code>$.status</code>, <code>$.title</code>, <code>$.errors[0].field</code> with JSONPath.' },
      ],
      quiz: [
        { q: 'Why should you have a final handler for <code>Exception.class</code>?', options: ['To hide every error', 'So unexpected errors return a generic 500, expose no internal details, and are still fully logged', 'To speed things up', 'To replace validation'], answer: 1, explain: 'Technical details stay in the log; the user only receives a safe message with a reference ID.' },
        { q: 'What is the Content-Type of an error response per RFC 9457?', options: ['<code>application/json</code> is mandatory', '<code>application/problem+json</code>', '<code>text/plain</code>', '<code>application/error</code>'], answer: 1, explain: '<code>ProblemDetail</code> is returned with the media type <code>application/problem+json</code>.' },
        { q: 'Which status fits <code>LoanLimitExceededException</code> (borrowing limit exceeded) best?', options: ['200', '404', '422 (or 409 depending on your policy, but be consistent)', '500'], answer: 2, explain: 'The request is syntactically valid but violates a business rule; what matters is having a clear policy and applying it consistently.' },
      ],
    },

    /* ───────────────────────── LESSON 35 ───────────────────────── */
    35: {
      time: '80 min', level: 'Advanced',
      goals: [
        'Understand when API versioning is needed and which changes do NOT need a new version',
        'Use the version attribute of @RequestMapping (Spring Framework 7) and the "1.2+" baseline syntax',
        'Configure the version-resolution strategy with Java config or Boot properties',
        'Understand the returned errors, how to mark deprecation, and how to call a versioned API from a client/test',
      ],
      blocks: [
        h('1. The problem: a published API can\'t be "changed at will"'),
        p('Once clients (mobile apps, partners) use your API, any <strong>breaking</strong> change will break them, and you usually can\'t control when they update. Versioning lets you serve the old and new behavior side by side.'),
        table(['Change', 'Breaks old clients?', 'Needs a new version?'], [
          ['Add a new (optional) field to the response', 'No (well-behaved clients ignore unknown fields)', 'No'],
          ['Add a new endpoint', 'No', 'No'],
          ['Add an optional parameter', 'No', 'No'],
          ['<strong>Remove</strong> or <strong>rename</strong> a field', 'Yes', 'Yes'],
          ['Change a data type (<code>author</code>: String → List)', 'Yes', 'Yes'],
          ['Change the meaning of a field/value', 'Yes (silently, the most dangerous)', 'Yes'],
          ['Add a required parameter', 'Yes', 'Yes'],
        ]),
        tip('The cheapest way to do versioning is <strong>not needing versioning</strong>: design so you only ever add, and never remove or change meaning. Create a new version only when you truly have to break compatibility.'),

        h('2. Spring Framework 7: versioning as a native feature'),
        p('Previously you had to roll your own (<code>/v1/…</code> in the path, <code>@RequestMapping(headers = …)</code>). Spring Framework 7 (the foundation of Boot 4) adds a <code>version</code> attribute to <code>@RequestMapping</code> and all its shortcut forms (<code>@GetMapping</code>, <code>@PostMapping</code>…):'),
        code(J`
@RestController
@RequestMapping("/api/items")
class ItemController {

    @GetMapping(path = "/{id}", version = "1.0")          // matches version 1.0 only
    ItemV1 getV1(@PathVariable String id) { … }            // { "author": "Robert Martin" }

    @GetMapping(path = "/{id}", version = "1.1+")          // baseline: 1.1 and newer supported versions
    ItemV2 getV2(@PathVariable String id) { … }            // { "authors": ["Robert Martin"] }
}
`),
        table(['<code>version</code> value', 'Matches'], [
          ['<code>"1.2"</code> (fixed)', 'Exactly version 1.2'],
          ['<code>"1.2+"</code> (baseline)', 'Version 1.2 and higher supported versions, until a method with a higher version exists'],
          ['(omitted)', 'Matches every version but with the lowest priority: for clients that predate versioning'],
        ]),
        p('Selection rule: among the methods whose version is less than or equal to the request version, <strong>the method with the highest (closest) version wins</strong>. For example, with four methods <code>(no version)</code>, <code>"1.1"</code>, <code>"1.2+"</code>, <code>"1.5"</code>:'),
        table(['Request', 'Selected method'], [
          ['1.1', '<code>"1.1"</code>'],
          ['1.3 (must be in the set of supported versions)', '<code>"1.2+"</code>'],
          ['1.5', '<code>"1.5"</code>'],
          ['1.6', 'No match: 400 error (<code>NotAcceptableApiVersionException</code>), because the <code>"1.5"</code> method is a strict match'],
        ]),
        note('Versions are parsed as <strong>semantic versions</strong> (major.minor.patch); missing parts default to 0 (<code>"1.1"</code> = <code>1.1.0</code>). By default the supported versions are <em>detected from the mappings themselves</em>; you can turn that off and list them explicitly.'),

        h('3. Configuration: where does the version come from?'),
        code(J`
@Configuration
class WebConfig implements WebMvcConfigurer {

    @Override
    public void configureApiVersioning(ApiVersionConfigurer configurer) {
        configurer.useRequestHeader("API-Version");        // the client sends:  API-Version: 1.1
    }
}
`),
        p('In Spring Boot you can configure the equivalent with properties, without writing a class:'),
        code(J`
spring:
  mvc:
    apiversion:
      default: 1.0.0                # used when the client sends no version
      use:
        header: API-Version         # read the version from this header
`, { lang: 'yaml', title: 'application.yml' }),
        table(['Strategy', 'Example', 'Pros', 'Cons'], [
          ['<strong>Header</strong>', '<code>API-Version: 1.1</code>', 'Clean URLs, same URL for every version', 'Hard to try in a browser; you must remember to send the header'],
          ['<strong>Path segment</strong>', '<code>/api/v1/items</code>', 'Clearly visible, easy to cache, easy to try', 'The URL changes with the version'],
          ['<strong>Query parameter</strong>', '<code>/api/items?version=1.1</code>', 'Easy to try', 'Easy to forget, can pollute the cache key'],
          ['<strong>Media type parameter</strong>', '<code>Accept: application/json;version=1.1</code>', 'True to the spirit of content negotiation', 'Hard to use, little tool support'],
        ]),
        warn('Pick only <strong>one</strong> strategy for the whole API at a time to avoid ambiguity. If you want to combine several sources (for example header + query param), you have to write <code>configureApiVersioning</code> yourself; the Boot properties only cover basic configuration. The exact method names for path segment, query param, media type, and options such as required/default version are in the Javadoc of <code>ApiVersionConfigurer</code>: look them up there instead of guessing.'),
        p('You can also declare <code>ApiVersionResolver</code>, <code>ApiVersionParser</code>, and <code>ApiVersionDeprecationHandler</code> beans; Boot will automatically feed them into the MVC configuration.'),

        h('4. When the version is wrong or missing'),
        table(['Situation', 'Exception', 'Result'], [
          ['Version missing while a version is required (the default)', '<code>MissingApiVersionException</code>', '400'],
          ['Unsupported version', '<code>InvalidApiVersionException</code>', '400'],
          ['No method matches', '<code>NotAcceptableApiVersionException</code>', '400'],
        ]),
        note('By default the version is <strong>required</strong>. If you want old clients (that don\'t send a version yet) to keep working, set a default version (the <code>spring.mvc.apiversion.default</code> property) or leave some methods without <code>version</code>. These errors are standard exceptions, so they pass through your <code>ResponseEntityExceptionHandler</code> and become Problem Details (lesson 34).'),

        h('5. Marking deprecation'),
        p('When you are about to retire a version, <strong>warn clients in advance</strong> with standard headers. Spring provides <code>ApiVersionDeprecationHandler</code>; the built-in implementation <code>StandardApiVersionDeprecationHandler</code> adds the <code>Deprecation</code>, <code>Sunset</code> (end-of-support date), and <code>Link</code> (migration guide page) headers following RFC 9745 / RFC 8594.'),
        code(J`
HTTP/1.1 200
Deprecation: @1767225600
Sunset: Wed, 01 Jul 2027 00:00:00 GMT
Link: <https://example.com/docs/migrate-to-1.1>; rel="deprecation"
`, { lang: 'text', title: 'Example headers for a deprecated version' }),
        p('<strong>A good deprecation process:</strong> (1) announce the new version together with a migration guide; (2) add deprecation headers to the old version; (3) watch metrics to see which clients still call the old version (lesson 61); (4) contact the remaining clients; (5) remove it only after the <em>Sunset</em> date. Keep the number of supported versions to a minimum (usually 2).'),

        h('6. Client side and tests'),
        code(J`
RestClient client = RestClient.builder()
        .baseUrl("http://localhost:8080")
        .apiVersionInserter(ApiVersionInserter.useHeader("API-Version"))     // how to insert the version: declare once
        .build();

ItemV2 item = client.get().uri("/api/items/{id}", "B001")
        .apiVersion(1.1)                                                      // each call only passes the version number
        .retrieve()
        .body(ItemV2.class);
`),
        code(J`
// HTTP Service Client (lesson 51): the version lives right on the interface
interface ItemClient {
    @GetExchange(url = "/api/items/{id}", version = "1.1")
    ItemV2 get(@PathVariable String id);
}
`),
        ul([
          'Boot property for the auto-configured <code>RestClient</code>: <code>spring.http.client.restclient.apiversion.insert.header=API-Version</code>.',
          'Tests with <code>RestTestClient</code>/<code>WebTestClient</code>/MockMvc need an <code>ApiVersionInserter</code> configured on the test client side; for tests that start the whole context (<code>@SpringBootTest</code>) the server side already uses the application\'s real configuration.',
        ]),

        h('7. Recommended policy'),
        ol([
          'By default <strong>only add</strong>, never remove or change meaning; keep the current API at version <code>1.0</code> for as long as possible.',
          '<em>major</em>.<em>minor</em> versions: minor for changes that may cause small, announced differences; major for big breaking changes.',
          'A separate OpenAPI document for each supported version.',
          'Each version has contract tests (lesson 60) to make sure behavior isn\'t changed by accident.',
          'Have a clearly written deprecation policy (minimum notice period, communication channel).',
        ]),
      ],
      summary: [
        'You only need a new version for breaking changes; adding fields/endpoints doesn\'t need one.',
        'Spring 7: <code>@GetMapping(version = "1.1+")</code>; the method with the highest version not exceeding the request wins.',
        'Configure with <code>ApiVersionConfigurer</code> (<code>useRequestHeader</code>, …) or <code>spring.mvc.apiversion.*</code>.',
        'Version errors are all 400 and pass through the exception handler; use the Deprecation/Sunset headers to warn in advance.',
        'Client: <code>ApiVersionInserter</code> for <code>RestClient</code>; HTTP interfaces have a <code>version</code> attribute.',
      ],
      exercises: [
        { title: 'Evolve a DTO', desc: 'Version 1.0 of <code>GET /api/items/{id}</code> returns <code>author</code> as a String. Version 1.1 returns <code>authors</code> as a list (multiple authors). Implement both using <code>version</code> and try requests with 1.0, 1.1, a missing header, and 9.9.', hint: 'Use <code>spring.mvc.apiversion.use.header</code>. Observe each 400 error and the Problem Details once lesson 34 handles them.' },
        { title: 'Baseline and old clients', desc: 'Add a method without <code>version</code> for clients that don\'t send the header yet, and try setting <code>spring.mvc.apiversion.default</code>. Describe the difference between the two approaches.', hint: 'The selection rule table in section 2 explains the order of priority.' },
        { title: 'Switch to a path segment', desc: 'Change the strategy to <code>/api/v{version}/items</code> using Java config. List the pros and cons you notice when trying it with a browser and curl.', hint: 'Look up the <code>ApiVersionConfigurer</code> Javadoc for the path-segment method; the path must declare a URI variable for the version.' },
        { title: 'A planned deprecation', desc: 'Write a <code>DEPRECATION.md</code> page describing the policy and the end-of-support schedule for 1.0; add an <code>ApiVersionDeprecationHandler</code> so version 1.0 returns the Deprecation/Sunset headers.', hint: 'Verify the headers with curl: <code>curl -i -H "API-Version: 1.0" …</code>.' },
      ],
      quiz: [
        { q: 'Which change does NOT require creating a new API version?', options: ['Removing the <code>author</code> field', 'Changing <code>author</code> from String to List', 'Adding an optional <code>isbn</code> field to the response', 'Changing the meaning of <code>status</code>'], answer: 2, explain: 'Adding an optional field is a compatible change; well-behaved clients ignore unknown fields.' },
        { q: 'Given methods with <code>version="1.1"</code> and <code>version="1.2+"</code>, which method receives a request for version 1.3 (already supported)?', options: ['<code>"1.1"</code>', '<code>"1.2+"</code>', 'Both', 'Neither'], answer: 1, explain: 'The <code>1.2+</code> baseline serves 1.2 and higher supported versions until a method with a higher version exists.' },
        { q: 'Which header announces the end-of-support date of an API version?', options: ['<code>Retry-After</code>', '<code>Sunset</code>', '<code>Location</code>', '<code>ETag</code>'], answer: 1, explain: '<code>Sunset</code> (RFC 8594), together with <code>Deprecation</code>, warns clients in advance.' },
      ],
    },

    /* ───────────────────────── LESSON 36 ───────────────────────── */
    36: {
      time: '90 min', level: 'Advanced',
      goals: [
        'Understand the main changes when moving from Jackson 2 to Jackson 3 in Boot 4',
        'Use Jackson annotations to customize JSON for records, enums, time, and money',
        'Customize the auto-configured mapper through properties and beans (JsonMapper, customizer)',
        'Model polymorphism (sealed types) in JSON safely; know the common pitfalls',
      ],
      blocks: [
        h('1. Jackson 3 in Spring Boot 4'),
        p('Jackson is the library that converts JSON ⇄ objects, which Spring MVC uses behind the scenes in lesson 33. Spring Boot 4 / Spring Framework 7 <strong>switch the default to Jackson 3</strong>; Jackson 2 support is still there but deprecated and will be removed later.'),
        table(['Aspect', 'Jackson 2 (Boot 3)', 'Jackson 3 (Boot 4)'], [
          ['Package', '<code>com.fasterxml.jackson.databind</code>', '<code>tools.jackson.databind</code>'],
          ['Annotations (<code>@JsonProperty</code>…)', '<code>com.fasterxml.jackson.annotation</code>', '<strong>Unchanged</strong>: still <code>com.fasterxml.jackson.annotation</code>'],
          ['Central class', '<code>ObjectMapper</code> (mutable)', '<code>JsonMapper</code> built with a builder, immutable once created'],
          ['Exceptions', '<code>IOException</code> / checked', '<code>JacksonException</code> is unchecked'],
          ['Bean that replaces the auto-configured mapper', '<code>ObjectMapper</code> bean', '<code>JsonMapper</code> bean (or <code>XmlMapper</code>)'],
          ['<code>@JsonComponent</code>', '—', 'renamed to <code>@JacksonComponent</code> (<code>@JsonMixin</code> → <code>@JacksonMixin</code>)'],
          ['<code>Jackson2ObjectMapperBuilderCustomizer</code>', '—', '<code>JsonMapperBuilderCustomizer</code>'],
        ]),
        note('Jackson 3 also changes some <strong>default values</strong> (for example how dates and times are written) and merges <code>java.time</code> support into the core library. When upgrading an old project, read <a href="https://spring.io/blog/2025/10/07/introducing-jackson-3-support-in-spring/" target="_blank" rel="noopener noreferrer">the Jackson 3 article on spring.io</a> carefully and use the transitional property <code>spring.jackson.use-jackson2-defaults=true</code> to temporarily keep the old defaults.'),

        h('2. Customizing JSON with annotations'),
        code(J`
import com.fasterxml.jackson.annotation.*;          // the annotation package is NOT renamed in Jackson 3

public record ItemResponse(
        String id,
        String title,

        @JsonProperty("writtenBy")                   // rename in JSON
        String author,

        @JsonInclude(JsonInclude.Include.NON_NULL)   // omit if null
        String isbn,

        @JsonFormat(shape = JsonFormat.Shape.STRING) // money as a string "29.90" (lesson 27)
        BigDecimal price,

        Instant createdAt,                           // ISO-8601: "2026-12-04T09:30:00Z"

        @JsonIgnore                                  // never serialized
        String internalNotes) { }
`),
        table(['Annotation', 'Used for'], [
          ['<code>@JsonProperty("x")</code>', 'Rename a field, or mark a constructor parameter'],
          ['<code>@JsonIgnore</code> / <code>@JsonIgnoreProperties</code>', 'Exclude a field from the JSON'],
          ['<code>@JsonInclude</code>', 'Rules for omitting null/empty values'],
          ['<code>@JsonFormat</code>', 'Format numbers, dates/times, enums'],
          ['<code>@JsonAlias</code>', 'Accept additional names when <em>reading</em> (backward compatibility)'],
          ['<code>@JsonCreator</code>', 'Specify the constructor/factory used to create the object when reading'],
          ['<code>@JsonTypeInfo</code> / <code>@JsonSubTypes</code>', 'Polymorphism (inheritance/sealed)'],
        ]),
        p('<strong>Records</strong> are supported natively: the component names are the field names, and the canonical constructor is the one used for reading. <strong>Enums</strong> are written by name (<code>"OVERDUE"</code>). ISO-8601 date/time strings match <code>java.time</code> (lesson 16).'),
        warn('Don\'t rename record components or enum values casually: they <em>are</em> your JSON contract. A rename must go together with versioning (lesson 35) or use <code>@JsonAlias</code> so the old name can still be read.'),

        h('3. Polymorphism with sealed types'),
        code(J`
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")        // adds a "type" field as the discriminator
@JsonSubTypes({
        @JsonSubTypes.Type(value = Card.class,   name = "card"),
        @JsonSubTypes.Type(value = Wallet.class, name = "wallet"),
        @JsonSubTypes.Type(value = Cash.class,   name = "cash")})
public sealed interface PaymentMethod permits Card, Wallet, Cash { }

public record Card(String number) implements PaymentMethod { }
public record Wallet(String provider) implements PaymentMethod { }
public record Cash() implements PaymentMethod { }
`),
        code(J`
{ "type": "wallet", "provider": "momo" }          →  new Wallet("momo")
{ "type": "cash" }                                →  new Cash()
`, { lang: 'json' }),
        warn('<strong>Security:</strong> always list the allowed subtypes explicitly (<code>@JsonSubTypes</code>, or rely on <code>sealed</code>). Never enable "default typing" that lets the client specify any Java class name in the JSON: that is a serious deserialization vulnerability.'),

        h('4. Customizing the auto-configured mapper'),
        p('Boot creates a <code>JsonMapper</code> for you and uses it for Spring MVC. There are three levels of customization, from light to heavy:'),
        h3('Level 1: properties'),
        code(J`
spring:
  jackson:
    default-property-inclusion: non_null          # omit nulls globally
    find-and-add-modules: true                    # Jackson 3 loads every module on the classpath; set false to turn off
    use-jackson2-defaults: false                  # true = keep the old Jackson 2 defaults while upgrading
    json:
      read:                                        # formerly spring.jackson.read.* / parser.*
        allow-comments: false
      write:                                       # formerly spring.jackson.write.*
        indent-output: false
`, { lang: 'yaml' }),
        note('In Boot 4 the groups <code>spring.jackson.read.*</code> and <code>spring.jackson.write.*</code> moved to <code>spring.jackson.json.read.*</code> and <code>spring.jackson.json.write.*</code>. The full list of keys changes between Boot versions (4.1 updates the Jackson properties); check the "Common Application Properties" appendix for the exact version you use. Your IDE and <code>spring-boot-properties-migrator</code> will flag renamed keys.'),
        h3('Level 2: JsonMapperBuilderCustomizer'),
        code(J`
@Configuration
class JacksonConfig {

    @Bean
    JsonMapperBuilderCustomizer customizer() {
        return builder -> builder
                .enable(SerializationFeature.INDENT_OUTPUT)
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
    }
}
`),
        p('This approach <strong>adds</strong> customizations on top of the mapper Boot builds, keeping all other defaults intact. It is the option to reach for first.'),
        h3('Level 3: provide your own JsonMapper'),
        code(J`
@Bean
JsonMapper jsonMapper() {
    return JsonMapper.builder()
            .addModule(new MyDomainModule())
            .build();                               // Boot backs off: the auto-configured mapper disappears, and everything is up to you
}
`),
        warn('A Jackson 2-style <code>ObjectMapper</code> bean <strong>no longer replaces</strong> the Boot 4 mapper. To replace it entirely, define a <code>JsonMapper</code> bean (or <code>XmlMapper</code>). For your own serializers/deserializers, put <code>@JacksonComponent</code> on the class so Boot registers them automatically; check the Javadoc, because the base class names have also changed with Jackson 3.'),
        p('Use the mapper in your code by <strong>injecting the bean</strong> (don\'t scatter your own <code>JsonMapper.builder().build()</code> calls around, because they would drift from the configuration of the rest of the application):'),
        code(J`
@Service
class AuditService {
    private final JsonMapper mapper;
    AuditService(JsonMapper mapper) { this.mapper = mapper; }

    String snapshot(Object obj) { return mapper.writeValueAsString(obj); }     // no more catching IOException
}
`),

        h('5. Common pitfalls'),
        table(['Symptom', 'Common cause', 'Fix'], [
          ['400 <code>HttpMessageNotReadableException</code>', 'Malformed JSON, wrong type (a string in a number field), nonexistent enum value', 'Make sure it\'s handled in <code>@RestControllerAdvice</code> (lesson 34) with a friendly message'],
          ['A record field is always <code>null</code>/<code>0</code>', 'The JSON field name doesn\'t match the record component name', '<code>@JsonProperty</code> or <code>@JsonAlias</code>'],
          ['A client sends an unknown field and still gets 200 (or conversely gets 400)', '<code>FAIL_ON_UNKNOWN_PROPERTIES</code> setting', 'Choose deliberately; for client-facing APIs the convention is to be lenient when reading and strict when writing'],
          ['Dates/times come out as numbers', 'Default/configured timestamp writing', 'Use ISO-8601; check the date/time writing property for the version you use'],
          ['Wrong amounts in a JavaScript client', 'Floating-point numbers or numbers larger than 2^53', 'Write them as strings (<code>@JsonFormat(shape = STRING)</code>)'],
          ['<code>ClassNotFoundException</code> / <code>NoSuchMethodError</code> after upgrading', 'Mixing <code>com.fasterxml.jackson.databind</code> (2) with <code>tools.jackson.databind</code> (3)', '<code>dependency:tree</code>; migrate imports; the <code>spring-boot-jackson2</code> module is only a temporary bridge'],
        ]),
        tip('The best way to test JSON: use <code>JacksonTester</code>/<code>JsonTest</code> (Boot) or simply a round-trip test <code>write → read → equals</code> for every annotated DTO. When you rename something or change a format, the test tells you right away.'),
      ],
      summary: [
        'Boot 4 uses Jackson 3 by default: <code>tools.jackson.*</code>, <code>JsonMapper</code>, unchecked exceptions; annotations remain in <code>com.fasterxml.jackson.annotation</code>.',
        'Annotations customize JSON; records and enums are supported natively; ISO-8601 dates/times, money as strings.',
        'Customize the mapper at three levels: properties → <code>JsonMapperBuilderCustomizer</code> → a <code>JsonMapper</code> bean.',
        'Sealed + <code>@JsonTypeInfo/@JsonSubTypes</code> for safe polymorphism; never enable default typing.',
      ],
      exercises: [
        { title: 'Round-trip test', desc: 'Write a JUnit test that injects <code>JsonMapper</code> (or builds one with the builder) to check <code>ItemResponse</code>: <code>@JsonProperty</code>, <code>@JsonInclude</code>, <code>@JsonIgnore</code>, <code>BigDecimal</code> as a string, <code>Instant</code> in ISO-8601.', hint: 'Compare the JSON strings with AssertJ <code>isEqualTo</code> or use JSONAssert.' },
        { title: 'PaymentMethod polymorphism', desc: 'Implement the sealed <code>PaymentMethod</code> as above, and create an endpoint that accepts a <code>PaymentMethod</code> in the body and returns a fee. Send an unknown type (<code>"type": "crypto"</code>), observe the error, and handle it as a 400 Problem Details.', hint: 'A type not listed in <code>@JsonSubTypes</code> causes <code>HttpMessageNotReadableException</code>.' },
        { title: 'Customizer', desc: 'Enable <code>INDENT_OUTPUT</code> through a <code>JsonMapperBuilderCustomizer</code> only for the <code>dev</code> profile (combine with <code>@Profile</code>).', hint: 'Verify by calling curl under two different profiles.' },
        { title: 'Backward compatibility', desc: 'Rename the <code>author</code> field to <code>writtenBy</code> in the JSON but still be able to read old requests that use <code>author</code>. Write tests for both.', hint: '<code>@JsonProperty("writtenBy") @JsonAlias("author")</code>.' },
      ],
      quiz: [
        { q: 'Which package is the <code>@JsonProperty</code> annotation in under Jackson 3?', options: ['<code>tools.jackson.annotation</code>', '<code>com.fasterxml.jackson.annotation</code> (unchanged)', '<code>org.springframework.jackson</code>', '<code>jakarta.json</code>'], answer: 1, explain: 'Only the databind module moved to <code>tools.jackson</code>; the annotations stayed the same for compatibility.' },
        { q: 'To replace the Boot 4 auto-configured mapper with your own, which type of bean must you define?', options: ['<code>ObjectMapper</code> (Jackson 2)', '<code>JsonMapper</code>', '<code>Gson</code>', '<code>MessageConverter</code>'], answer: 1, explain: 'Boot 4 only backs off in the presence of a <code>JsonMapper</code>/<code>XmlMapper</code> bean.' },
        { q: 'Why should you never enable "default typing" for JSON polymorphism?', options: ['It runs slowly', 'The client can specify any Java class → a deserialization vulnerability', 'It only supports Java 8', 'It makes files large'], answer: 1, explain: 'Explicitly list the allowed subtypes with <code>@JsonSubTypes</code> or use sealed types.' },
      ],
    },

    /* ───────────────────────── LESSON 37 ───────────────────────── */
    37: {
      time: '90 min', level: 'Intermediate',
      goals: [
        'Use SLF4J correctly; pick sensible log levels; write structured logs',
        'Configure logging with properties; understand MDC for attaching a requestId to every request',
        'Enable and protect Actuator; use health, info, metrics, loggers',
        'Write a custom health indicator; understand liveness/readiness',
      ],
      blocks: [
        h('1. SLF4J and Logback'),
        p('Your code calls <strong>SLF4J</strong> (the common facade); Spring Boot uses <strong>Logback</strong> as the default logging implementation. Don\'t use <code>System.out.println</code> in a real application: it has no levels, no timestamps, no thread names, and can\'t be switched on/off.'),
        code(J`
@Service
class LoanService {
    private static final Logger log = LoggerFactory.getLogger(LoanService.class);

    Loan borrow(String memberId, String itemId) {
        log.debug("Borrow requested member={} item={}", memberId, itemId);   // {} instead of string concatenation
        …
        log.info("Loan created id={} member={} dueOn={}", loan.id(), memberId, loan.dueOn());
        return loan;
    }

    void notifyLate(Loan loan) {
        try { notifier.send(loan); }
        catch (RuntimeException ex) {
            log.warn("Cannot send reminder for loan {}", loan.id(), ex);     // exception goes LAST → prints the stack trace
        }
    }
}
`),
        code(J`
// SLF4J 2: "fluent" API for structured logging (key-value)
log.atInfo()
   .addKeyValue("loanId", loan.id())
   .addKeyValue("memberId", memberId)
   .log("loan created");
`),
        table(['Level', 'Used for', 'Example'], [
          ['<code>ERROR</code>', 'Application errors that need someone to act', 'Data could not be saved, 5xx'],
          ['<code>WARN</code>', 'Abnormal but the application keeps running', 'Second retry, odd configuration, a notable 4xx'],
          ['<code>INFO</code>', 'Important business/lifecycle events', 'Startup finished, a loan was created'],
          ['<code>DEBUG</code>', 'Diagnostics for developers', 'Incoming parameters, the branch taken'],
          ['<code>TRACE</code>', 'Very deep detail', 'Rarely used'],
        ]),
        warn('<strong>Never log</strong> passwords, tokens, card numbers, or sensitive personal information. Logs are usually shipped to a central system that many people can view. Don\'t log entire request/response bodies by default. Also don\'t log inside hot loops at INFO level.'),
        tip('Use <code>{}</code> instead of string concatenation: if the log level is disabled, the string is never built. For expensive-to-compute arguments, wrap them in <code>if (log.isDebugEnabled())</code> or use the fluent API with a supplier.'),

        h('2. Logging configuration'),
        code(J`
logging:
  level:
    root: INFO
    com.example.library: DEBUG                 # your package
    org.springframework.web: INFO
    org.hibernate.SQL: DEBUG                   # later: see the SQL statements
  file:
    name: logs/library.log                     # also write to a file (rotated automatically)
  pattern:
    level: "%5p [%X{requestId:-}]"             # insert the requestId from the MDC into every log line
`, { lang: 'yaml' }),
        code(J`
logging:
  structured:
    format:
      console: ecs                              # structured JSON logs (ecs, logstash, gelf) — easy for log collection systems
`, { lang: 'yaml', title: 'Structured logging' }),
        note('In containers, <strong>log to stdout</strong> (the default) and let the platform (Docker, Kubernetes, Loki, ELK) collect it: this is a 12-factor principle. Structured JSON logs let you search by <code>requestId</code>, <code>memberId</code>… instead of grepping strings. Boot 4 also adds the <code>logging.console.enabled</code> property to turn off the console when you only want file output.'),

        h('3. MDC — attach context to each request'),
        p('When 200 requests run concurrently, their log lines interleave and you can\'t tell which line belongs to which request. The <strong>MDC</strong> (Mapped Diagnostic Context) attaches key-value pairs to the current thread; the log pattern automatically inserts them into every line.'),
        code(J`
@Component
class RequestIdFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String id = Optional.ofNullable(request.getHeader("X-Request-Id"))
                            .filter(s -> !s.isBlank())
                            .orElseGet(() -> UUID.randomUUID().toString());
        MDC.put("requestId", id);
        response.setHeader("X-Request-Id", id);          // return it so the client/support team can look up the logs
        try {
            chain.doFilter(request, response);
        } finally {
            MDC.remove("requestId");                       // the thread will be reused!
        }
    }
}
`, { title: 'RequestIdFilter.java' }),
        warn('The MDC is based on <code>ThreadLocal</code> (lesson 20): <strong>always clean up in <code>finally</code></strong>, and it does not flow to other threads on its own (<code>@Async</code>, <code>CompletableFuture</code>). When handing work to another thread you need to copy the MDC. Spring provides <code>TaskDecorator</code> for this. Distributed observability (automatic <code>traceId</code>, <code>spanId</code>) in lesson 61 will do most of this for you.'),

        h('4. Actuator'),
        p('Actuator adds endpoints for <strong>observing and operating</strong> a running application. Add <code>spring-boot-starter-actuator</code>.'),
        table(['Endpoint', 'Tells you'], [
          ['<code>/actuator/health</code>', 'Whether the application is healthy (including DB, disk…)'],
          ['<code>/actuator/info</code>', 'Build info, git info, custom info'],
          ['<code>/actuator/metrics</code>', 'Metrics (JVM, HTTP, pools…) via Micrometer (lesson 61)'],
          ['<code>/actuator/loggers</code>', 'View and <strong>change log levels at runtime</strong>'],
          ['<code>/actuator/env</code>, <code>/configprops</code>', 'The effective configuration (sensitive values are masked)'],
          ['<code>/actuator/beans</code>, <code>/conditions</code>, <code>/mappings</code>', 'Beans, auto-configuration conditions, routes'],
          ['<code>/actuator/threaddump</code>, <code>/heapdump</code>', 'JVM diagnostics (lesson 63) — highly sensitive'],
        ]),
        code(J`
management:
  endpoints:
    web:
      exposure:
        include: health,info,metrics,loggers        # expose ONLY what you need; by default only health is exposed
  endpoint:
    health:
      show-details: when-authorized                # details only for authenticated users
  info:
    env:
      enabled: true
  server:
    port: 9091                                     # optional: a separate management port, not exposed to the Internet

info:
  app:
    name: library
    version: 1.0.0
`, { lang: 'yaml' }),
        code(J`
# Change the log level at runtime, no restart needed
curl -X POST http://localhost:8080/actuator/loggers/com.example.library \
     -H "Content-Type: application/json" -d '{"configuredLevel":"DEBUG"}'
`, { lang: 'bash' }),
        warn('<strong>Security:</strong> Actuator exposes a lot of information (<code>env</code>, and <code>heapdump</code> may contain secrets). Expose only the endpoints you need, put them behind authentication (Spring Security, lesson 47), or use a separate internal-only management port. Never expose <code>heapdump</code> or <code>env</code> to the Internet.'),

        h('5. Health, liveness, and readiness'),
        p('In Boot 4, the <strong>liveness</strong> and <strong>readiness</strong> probes are enabled by default and shown through health. They answer two different questions for a platform such as Kubernetes (lesson 67):'),
        table(['Probe', 'Question', 'If it fails'], [
          ['<code>/actuator/health/liveness</code>', 'Is the process still "alive", or is it stuck beyond recovery?', 'The platform <strong>restarts</strong> the container'],
          ['<code>/actuator/health/readiness</code>', 'Is it ready to accept requests (connected to the DB, cache loaded…)?', 'The platform <strong>stops routing</strong> traffic to it'],
        ]),
        code(J`
@Component
class StorageHealthIndicator implements HealthIndicator {

    @Override
    public Health health() {
        long free = new File(".").getFreeSpace();
        if (free < 100L * 1024 * 1024) {
            return Health.down().withDetail("freeBytes", free).build();
        }
        return Health.up().withDetail("freeBytes", free).build();
    }
}
`, { title: 'Custom health indicator' }),
        note('In Boot 4 the health part lives in its own module and some Actuator packages/classes have moved, so the <code>import</code> lines for <code>HealthIndicator</code>/<code>Health</code> may differ from the Boot 3 documentation. Let your IDE suggest the imports. Don\'t put checks that are too slow or depend on external services into <em>liveness</em>: a slow external service shouldn\'t cause the whole application to be restarted.'),
      ],
      summary: [
        'Use SLF4J with <code>{}</code>; put the exception last; use the right ERROR/WARN/INFO/DEBUG level; never log secrets.',
        'Configure log levels with <code>logging.level.*</code>; log to stdout; you can enable structured JSON logs.',
        'The MDC attaches a <code>requestId</code> to every log line; always clean up in <code>finally</code>.',
        'Actuator: expose only the endpoints you need, protect them; change log levels at runtime; liveness ≠ readiness.',
      ],
      exercises: [
        { title: 'requestId filter', desc: 'Implement <code>RequestIdFilter</code> and a log pattern with <code>%X{requestId}</code>. Call the API a few times (both with and without the <code>X-Request-Id</code> header) and check that every log line of the same request carries the same ID.', hint: 'Use <code>logging.pattern.level</code>; remember that a <code>@Component</code> bean is registered automatically as a filter.' },
        { title: 'Safe Actuator', desc: 'Expose only <code>health,info,metrics,loggers</code>, enable <code>/actuator/info</code> with build information, change the log level of the <code>com.example.library</code> package at runtime with curl, and confirm it takes effect.', hint: 'Add <code>spring-boot-maven-plugin</code> with the <code>build-info</code> goal to get build information.' },
        { title: 'Health indicator', desc: 'Write a <code>HealthIndicator</code> that checks disk space. Try to simulate a DOWN state (a very high threshold) and look at the response of <code>/actuator/health</code> (HTTP 503).', hint: 'Set <code>management.endpoint.health.show-details=always</code> only when learning on your personal machine.' },
        { title: 'Good log lines', desc: 'Review a piece of your service: find log lines that lack context, use the wrong level, log sensitive information, or swallow the stack trace. Rewrite them.', hint: 'An error should be logged exactly once (don\'t log and then rethrow, and then have a higher layer log it again).' },
      ],
      quiz: [
        { q: 'What is the correct way to log an exception so the stack trace is printed?', options: ['<code>log.error("Error: " + ex.getMessage())</code>', '<code>log.error("Error sending mail {}", id, ex)</code> (the exception is the last argument)', '<code>System.out.println(ex)</code>', '<code>log.debug(ex.toString())</code>'], answer: 1, explain: 'With SLF4J, an exception passed as the last argument is printed together with its stack trace.' },
        { q: 'Why must you call <code>MDC.remove</code> in <code>finally</code>?', options: ['To save RAM', 'Threads are reused; without cleanup, this request\'s data leaks into another request', 'The MDC clears itself, so it isn\'t needed', 'To avoid exceptions'], answer: 1, explain: 'The MDC is bound to the thread (ThreadLocal); thread pools reuse threads.' },
        { q: 'What does the platform do when the <em>readiness</em> probe fails?', options: ['Restarts the container', 'Stops routing traffic to that instance but doesn\'t kill it', 'Deletes the application', 'Nothing'], answer: 1, explain: 'Readiness decides whether to receive traffic; liveness is what decides on a restart.' },
        { q: 'Which Actuator endpoint is extremely sensitive and must never be exposed publicly?', options: ['<code>/actuator/health</code>', '<code>/actuator/heapdump</code>', '<code>/actuator/info</code> with the application name', '<code>/actuator/loggers</code> (read-only)'], answer: 1, explain: 'A heap dump contains the entire memory, which may include secrets and user data.' },
      ],
    },

    /* ───────────────────────── LESSON 38 ───────────────────────── */
    38: {
      time: '70 min', level: 'Advanced',
      goals: [
        'Understand the null problem and how JSpecify brings nullability into Java\'s type system',
        'Use @NullMarked and @Nullable (including type-use for generics and arrays)',
        'Know why Spring Framework 7 / Boot 4 use JSpecify and the consequences when upgrading',
        'Apply null-safety to your own code and verify it with tools',
      ],
      blocks: [
        h('1. The problem: the "billion-dollar mistake"'),
        p('<code>NullPointerException</code> is the most common Java error: the type <code>String</code> in a method signature doesn\'t tell you whether the value can be <code>null</code>. Callers have to guess, or read the docs, or run into an NPE at runtime.'),
        code(J`
String findNickname(String memberId)         // returns null when no nickname is set? Or throws an exception? Nobody knows.
void rename(String id, String newName)       // is newName allowed to be null?
`),
        p('There are three complementary approaches: <strong>(1)</strong> use <code>Optional</code> for return types (lesson 15), <strong>(2)</strong> check early with <code>Objects.requireNonNull</code>, and <strong>(3) declare nullability in the signature</strong> so tools can check it at compile time. This lesson is about the third approach.'),

        h('2. JSpecify'),
        p('In the past every library had its own <code>@Nullable</code> annotation (Spring, Jakarta, JetBrains, Checker Framework…) with vague and inconsistent semantics. <strong><a href="https://jspecify.dev" target="_blank" rel="noopener noreferrer">JSpecify</a></strong> is a common standard built jointly by many vendors that defines precisely what nullability means. Spring Framework 7 and Spring Boot 4 have <strong>annotated their entire API</strong> with JSpecify.'),
        code(J`
<dependency>
  <groupId>org.jspecify</groupId>
  <artifactId>jspecify</artifactId>
  <version>1.0.0</version>
</dependency>
`, { lang: 'xml' }),
        h3('@NullMarked: the default is NON-null'),
        code(J`
// package-info.java — applies to the whole package
@NullMarked
package com.example.library.item;

import org.jspecify.annotations.NullMarked;
`, { title: 'src/main/java/com/example/library/item/package-info.java' }),
        p('Inside a <code>@NullMarked</code> scope (package, module, or class), <strong>every type is non-null by default</strong> unless marked <code>@Nullable</code>. This reverses Java\'s implicit default ("anything can be null").'),
        code(J`
@NullMarked
class MemberService {

    // id and the result are NEVER null (the default inside @NullMarked)
    Member get(String id) { … }

    // the result MAY be null → callers must check
    @Nullable String findNickname(String memberId) { … }

    // the parameter MAY be null
    void updateNote(String memberId, @Nullable String note) { … }
}
`),
        code(J`
public record Item(String id, String title, @Nullable String isbn) { }      // isbn is optional

// @Nullable is a type-use annotation: put it right before the type it applies to
List<@Nullable String> maybeNames;          // the list is NON-null, containing elements that may be null
@Nullable List<String> maybeList;           // the list may be null, elements are non-null
@Nullable String[] a;                        // the array is NON-null, elements may be null
String @Nullable [] b;                       // the array MAY be null, elements are non-null
Map<String, @Nullable Integer> m;
`),
        warn('With nested types, the position of <code>@Nullable</code> determines the meaning: <code>List&lt;@Nullable String&gt;</code> is different from <code>@Nullable List&lt;String&gt;</code>. With arrays, <code>@Nullable String[]</code> is an array of nullable elements, while <code>String @Nullable []</code> is the nullable array itself.'),

        h('3. Checking tools'),
        p('Annotations are only metadata; you need tools to <strong>enforce</strong> them:'),
        table(['Tool', 'Role'], [
          ['<strong>IDE</strong> (IntelliJ IDEA, Eclipse)', 'Warns as you type; understands JSpecify'],
          ['<strong>NullAway</strong> (a plugin for Error Prone)', 'Runs at compile time and fails the build on potential NPEs; has a mode that only checks <code>@NullMarked</code> code (<code>OnlyNullMarked</code>)'],
          ['<strong>Kotlin</strong>', 'Understands JSpecify as real type nullability: <code>String</code> vs <code>String?</code>'],
        ]),
        note('Configuring Error Prone + NullAway for Maven requires specific compiler flags; follow the latest NullAway README instead of copying from an old article. A practical rollout: enable it for new packages first, then expand gradually.'),

        h('4. Impact of upgrading to Spring 7 / Boot 4'),
        ul([
          'Spring\'s API now has explicit nullability: for example, methods that may return null are marked <code>@Nullable</code>. If your project uses a checker or <strong>Kotlin</strong>, you may hit <em>new compile errors</em> in places you previously overlooked by accident; those are real bugs being caught, not regressions.',
          '<code>org.springframework.lang.Nullable</code> and Spring\'s old null-safety annotations have been replaced by <code>org.jspecify.annotations.Nullable</code>. Changing the imports is the first migration step (see the section "Migrating from Spring null-safety annotations" in the Spring Framework documentation).',
          'Classes in the Boot modules are annotated too: for example, <code>SanitizableData.getKey()</code> is explicitly documented as never returning null.',
        ]),

        h('5. Best practices'),
        ol([
          '<strong>Put <code>@NullMarked</code> on every new package</strong> (or the whole module). This makes "non-null" the default, so <code>@Nullable</code> appears only where null really carries meaning.',
          '<strong>Prefer non-null.</strong> Every <code>@Nullable</code> is a burden on the caller. Try to design so values are always present (default values, empty collections instead of null).',
          '<strong>"Might be absent" return types:</strong> use <code>Optional&lt;T&gt;</code> or <code>@Nullable T</code> — pick one convention for the project and apply it consistently (Spring usually uses <code>@Nullable</code> for low-level APIs and <code>Optional</code> for user-facing APIs such as Spring Data).',
          '<strong>Check at the boundary:</strong> data from outside (JSON, DB, APIs) can be null despite annotations. Validate (lesson 33) and use <code>Objects.requireNonNull</code> where data enters.',
          '<strong>Collections:</strong> return an empty list, not null. Don\'t use <code>@Nullable</code> on a <code>List</code> if "empty" can express the idea.',
          'Combine with <code>record</code> (immutable, lesson 9): non-null components are a sensible default.',
        ]),
        code(J`
// Before: the caller has to guess
String name = repo.findNameById(id);              // null?
int length = name.length();                        // NPE if null

// After: a clear contract, and tools warn when you forget the check
@Nullable String name = repo.findNameById(id);
int length = name != null ? name.length() : 0;     // OK; remove this check → the tool reports an error
`),
      ],
      summary: [
        'JSpecify: a common standard for nullability; Spring 7/Boot 4 have annotated their entire API.',
        '<code>@NullMarked</code> makes "non-null" the default; <code>@Nullable</code> marks the exceptions.',
        '<code>@Nullable</code> is type-use: <code>List&lt;@Nullable String&gt;</code> ≠ <code>@Nullable List&lt;String&gt;</code>.',
        'You need tools (IDE, NullAway) to enforce it; upgrading to Boot 4 may expose real nullability bugs.',
      ],
      exercises: [
        { title: 'NullMark the project', desc: 'Add a <code>package-info.java</code> with <code>@NullMarked</code> to the Library packages. Mark <code>@Nullable</code> where null is meaningful (for example <code>Item.isbn</code>, <code>Loan.returnedOn</code>) and observe the IDE warnings.', hint: 'Enable the JSpecify nullability inspection in IntelliJ.' },
        { title: 'Tell the positions apart', desc: 'For the four declarations <code>List&lt;@Nullable String&gt;</code>, <code>@Nullable List&lt;String&gt;</code>, <code>@Nullable String[]</code>, <code>String @Nullable []</code>, write an explanation in words and a valid/invalid code snippet for each.', hint: 'Ask yourself: what is allowed to be null — the container itself or the elements inside?' },
        { title: 'Migrate old annotations', desc: 'Suppose a piece of code uses <code>org.springframework.lang.Nullable</code>. Migrate it to JSpecify and explain the difference in annotation placement (type-use).', hint: 'Type-use annotations sit right next to the type: <code>@Nullable String name</code> is still correct, but with a fully qualified type name it differs (<code>java.lang.@Nullable String</code>).' },
        { title: 'Design without null', desc: 'Pick 3 methods in the Library that currently return <code>null</code>. For each, decide between <code>Optional</code>, an empty collection, <code>@Nullable</code>, or throwing a business exception; write down your reasons.', hint: 'The question: is "no result" normal, or is it an error?' },
      ],
      quiz: [
        { q: 'In a package marked <code>@NullMarked</code>, what does an unannotated <code>String</code> type mean?', options: ['It may be null', 'It is never null', 'It depends on the IDE', 'Undefined'], answer: 1, explain: '<code>@NullMarked</code> flips the default: non-null unless <code>@Nullable</code> is written.' },
        { q: 'What does <code>@Nullable String[] a</code> mean under JSpecify?', options: ['The array itself may be null', 'The array is non-null but its elements may be null', 'Both may be null', 'It is invalid'], answer: 1, explain: 'A type-use annotation attaches to the element type; to make the array nullable write <code>String @Nullable []</code>.' },
        { q: 'Why might upgrading to Spring Boot 4 cause new null-related compile errors?', options: ['Spring changed Java\'s syntax', 'Spring APIs now declare nullability with JSpecify, and tools/Kotlin detect places where you ignored the possibility of null', 'Java 25 bans null', 'Maven reports an error'], answer: 1, explain: 'More precise nullability information exposes places where null handling was missing.' },
      ],
    },

    /* ─────────────────────── PHASE 4 PROJECT ─────────────────────── */
    p4: {
      time: '12–16 hours', level: 'Capstone',
      project: true,
      goals: [
        'Move the Library project to Spring Boot 4: a complete REST API with configuration, standard errors, versioning, and observability',
        'Apply IoC/DI, type-safe configuration, validation, ProblemDetail, API versioning, Jackson 3, logging/Actuator, JSpecify',
        'Keep the persistence behind an interface so Phase 5 can swap in JPA without changing the rest',
      ],
      blocks: [
        h('1. The assignment'),
        p('Build the <strong>Library API</strong> with Spring Boot 4 following the REST design you wrote in lesson 27 and the Phase 3 project. Data is temporarily kept <strong>in memory</strong> behind a repository interface; in Phase 5 you will replace it with PostgreSQL through Spring Data JPA.'),

        h('2. Requirements'),
        h3('A. Project and structure'),
        ul([
          'Create it with Initializr: Maven, Java 25, Spring Boot 4.x (target 4.2.x), dependencies <code>spring-boot-starter-webmvc</code>, <code>validation</code>, <code>actuator</code>, <code>devtools</code>, and the matching test starters.',
          'Organize <strong>by feature</strong>: <code>item</code>, <code>member</code>, <code>loan</code>, <code>report</code>, <code>common</code> (exceptions, configuration, filters). Each feature has a controller, service, repository (interface + in-memory implementation), and DTOs (records).',
          'Use <strong>constructor injection</strong> everywhere; no <code>@Autowired</code> on fields; no mutable <code>static</code> state.',
          'Inject a <code>Clock</code> (bean) wherever time is needed.',
        ]),
        h3('B. API (per lesson 27)'),
        code(J`
GET    /api/items?query=&page=0&size=20          200 + PageResponse
GET    /api/items/{id}                            200 | 404            ← in version 1.0: "author": String; 1.1+: "authors": [String]
POST   /api/items                                 201 + Location | 400
POST   /api/members                               201 + Location | 400 | 409 (duplicate email)
POST   /api/loans                                 201 | 404 | 409 (already borrowed) | 422 (limit exceeded)
POST   /api/loans/{id}/return                     200 (with fine) | 404 | 409 (already returned)
GET    /api/reports/overdue                       200
`, { lang: 'text' }),
        ul([
          'DTOs are <code>record</code>s with Jakarta Validation (<code>@NotBlank</code>, <code>@Email</code>, <code>@Size</code>, <code>@Min/@Max</code>…); controllers stay thin.',
          '<strong>API versioning</strong> via the <code>API-Version</code> header (<code>spring.mvc.apiversion.*</code> properties or <code>ApiVersionConfigurer</code>) for <code>GET /api/items/{id}</code> with the two versions above; set a default version so clients that don\'t send the header still work.',
          'Add <code>Deprecation</code>/<code>Sunset</code> headers for version 1.0 (optional but encouraged).',
        ]),
        h3('C. Errors, configuration, observability'),
        ul([
          '<code>@RestControllerAdvice</code> extending <code>ResponseEntityExceptionHandler</code>: every error is <code>application/problem+json</code>, including validation (with an <code>errors</code> list), missing/invalid version, and 500 errors with an <code>errorId</code> (no stack trace leaked).',
          '<code>LibraryProperties</code> (record + <code>@ConfigurationProperties</code> + <code>@Validated</code>) for: maximum number of items per loan, default loan period (<code>Duration</code>), fine per day, and enabling/disabling due-date reminders. Invalid values prevent the application from starting.',
          '<code>dev</code> profile (DEBUG logs, extended Actuator) and <code>prod</code> profile (INFO logs, minimal Actuator). No secrets in the repo.',
          '<code>RequestIdFilter</code> puts <code>requestId</code> into the MDC and the <code>X-Request-Id</code> header; the log pattern displays it.',
          'Actuator: expose <code>health,info,metrics,loggers</code>; a custom <code>HealthIndicator</code> (for example, the number of overdue loans exceeding a warning threshold); <code>info</code> includes the name and version.',
        ]),
        h3('D. Code quality'),
        ul([
          '<code>package-info.java</code> with <code>@NullMarked</code> for every package; <code>@Nullable</code> wherever null is meaningful.',
          'A dedicated <code>@Configuration</code> that customizes Jackson with <code>JsonMapperBuilderCustomizer</code> (for example omitting nulls in responses), and JSON round-trip tests for at least 2 DTOs.',
          'Tests: unit tests for services (Mockito/fakes, <code>Clock.fixed</code>), and web tests for controllers (<code>@WebMvcTest</code>/<code>MockMvc</code> or <code>RestTestClient</code>, lesson 59 goes deeper) checking status codes, Problem Details, and versioning.',
          'Replace the old <code>@MockBean</code> with <code>@MockitoBean</code> if you find older examples: Boot 4 removed <code>@MockBean</code>/<code>@SpyBean</code>.',
        ]),

        h('3. Suggested structure'),
        code(J`
library/
├── pom.xml
├── src/main/java/com/example/library/
│   ├── LibraryApplication.java            @SpringBootApplication @ConfigurationPropertiesScan
│   ├── common/
│   │   ├── LibraryProperties.java
│   │   ├── ApiExceptionHandler.java
│   │   ├── RequestIdFilter.java
│   │   ├── WebConfig.java                 versioning (if using Java config)
│   │   ├── JacksonConfig.java
│   │   └── package-info.java              @NullMarked
│   ├── item/   (Item, ItemController, ItemService, ItemRepository, InMemoryItemRepository, DTOs…)
│   ├── member/
│   ├── loan/
│   └── report/
├── src/main/resources/
│   ├── application.yml
│   └── application-dev.yml, application-prod.yml
├── src/test/java/…
└── requests.http                          sample calls
`, { lang: 'text' }),

        h('4. Implementation roadmap'),
        table(['Stage', 'What to do', 'Suggested time'], [
          ['1', 'Set up the project; <code>item</code> with CRUD + validation + layering; <code>LibraryProperties</code>', '3 hours'],
          ['2', '<code>member</code>, <code>loan</code>: business rules, exceptions, <code>ApiExceptionHandler</code> (Problem Details)', '3 hours'],
          ['3', 'API versioning for <code>GET /api/items/{id}</code>; deprecation headers; Jackson customizer', '2 hours'],
          ['4', 'Logging + <code>RequestIdFilter</code>; Actuator + health indicator; dev/prod profiles', '2 hours'],
          ['5', '<code>@NullMarked</code>; tests (service + web); <code>requests.http</code>; README', '3 hours'],
        ]),

        h('5. Self-assessment criteria'),
        ul([
          '<code>./mvnw clean verify</code> is green; <code>./mvnw spring-boot:run</code> starts, and every example in <code>requests.http</code> returns the correct result.',
          'Every possible error (404, 409, 422, 400 validation, 400 version, 500) returns <code>application/problem+json</code> with the correct structure and no stack trace leaked.',
          'Setting <code>library.loan.max-items: 0</code> → the application fails right at startup with a clear message.',
          'The two versions of <code>GET /api/items/{id}</code> give different results depending on the header; a missing header uses the default version; an unknown version → 400.',
          'Every log line of a request carries the same <code>requestId</code>; the <code>X-Request-Id</code> header is returned.',
          '<code>/actuator/health</code> displays correctly; the custom health switches to DOWN when the threshold is violated; no unnecessary endpoints are exposed.',
          'No field injection, no business logic in controllers, no internal models returned to the outside.',
        ]),
        h3('Extensions'),
        ul([
          'Generate OpenAPI documentation with a Boot 4-compatible library and check both API versions.',
          'A <code>LoanCreated</code> <code>ApplicationEvent</code> + <code>@EventListener</code> that writes an audit log.',
          'Enable <code>spring.threads.virtual.enabled=true</code> and compare behavior under load with a simple tool such as <code>hey</code>/<code>wrk</code> (lesson 58).',
          'Write your own small auto-configuration/starter (as in lesson 31) for <code>RequestIdFilter</code> so it can be reused across services.',
        ]),
      ],
      summary: [
        'You now have a complete Spring Boot 4 REST API in terms of structure, configuration, errors, versioning, and observability.',
        'Data is still in memory; <strong>Phase 5</strong> will replace it with PostgreSQL through Spring Data JPA without changing controllers/services.',
        'Keep this project: the security, testing, and deployment phases all build on it.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

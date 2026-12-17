(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 29 ───────────────────────── */
    29: {
      time: '110 min', level: 'Intermediate',
      goals: [
        'Understand the Inversion of Control and Dependency Injection that Spring provides',
        'Declare beans with @Component/@Service/@Repository and @Configuration + @Bean',
        'Choose the right injection style (constructor) and handle multiple beans of the same type',
        'Know the bean lifecycle and scopes; avoid the singleton and prototype traps',
        'Use profiles, conditions, and application events at a basic level',
      ],
      blocks: [
        h('1. IoC and DI: what does Spring do for you?'),
        p('In lesson 23 you saw the <strong>Dependency Inversion</strong> principle: a class receives its dependencies through the constructor instead of calling <code>new</code> itself. When an application has hundreds of classes, who creates and wires them together? That is the job of Spring\'s <strong>IoC container</strong> (<code>ApplicationContext</code>): it reads the configuration, <strong>creates the objects (called beans)</strong>, wires up dependencies, and manages their lifecycle.'),
        code(J`
Without Spring:                           With Spring:
  var repo = new JdbcItemRepository(ds);    @Service
  var mail = new SmtpNotifier(cfg);         class LoanService {
  var svc  = new LoanService(repo, mail);     LoanService(ItemRepository repo, Notifier mail) { … }
  // you wire everything yourself, everywhere }
                                            // Spring finds a matching ItemRepository and Notifier and injects them
`, { lang: 'text' }),
        ul([
          '<strong>Bean</strong>: an object created and managed by the container. Not every object is a bean: only the ones you declare.',
          '<strong>Inversion of Control</strong>: control over creating and wiring objects is inverted from your code to the framework.',
          '<strong>Benefits:</strong> code depends only on interfaces, is easy to swap (real ↔ fake in tests), configuration is centralized, and behavior can be added through proxies (<code>@Transactional</code>, lesson 22).',
        ]),

        h('2. Declaring beans'),
        h3('Way 1: stereotype annotations + component scan'),
        code(J`
@Service                                   // business logic
public class LoanService { … }

@Repository                                // data access (also translates DB exceptions)
public class JdbcItemRepository implements ItemRepository { … }

@Component                                 // generic component
public class SmtpNotifier implements Notifier { … }

@RestController                            // web layer (lesson 33)
class LoanController { … }
`),
        p('<code>@Service</code>, <code>@Repository</code>, and <code>@Controller</code> are all <code>@Component</code> with a layer-specific meaning. Spring scans these classes in the package of the <code>@SpringBootApplication</code> class and in <strong>its sub-packages</strong>. The default bean name is the class name with a lowercase first letter (<code>loanService</code>).'),
        h3('Way 2: @Configuration + @Bean — for classes you do not own'),
        code(J`
@Configuration
public class AppConfig {

    @Bean
    Clock clock() {                         // inject Clock as in lesson 23; tests swap in Clock.fixed
        return Clock.systemUTC();
    }

    @Bean
    HttpClient httpClient() {               // a JDK class: you cannot put @Component on it
        return HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    }
}
`),
        note('Use <code>@Component</code> when you wrote the class. Use <code>@Bean</code> when you need to create the object yourself (third-party libraries, custom construction logic). Spring Framework 7 also has <code>BeanRegistrar</code> for registering beans programmatically, mainly for library authors and advanced cases.'),

        h('3. Injection styles'),
        code(J`
// 1) Constructor injection — RECOMMENDED
@Service
public class LoanService {
    private final ItemRepository items;
    private final Notifier notifier;

    public LoanService(ItemRepository items, Notifier notifier) {   // a single constructor: no @Autowired needed
        this.items = items;
        this.notifier = notifier;
    }
}

// 2) Field injection — AVOID
@Service
class BadService {
    @Autowired private ItemRepository items;     // not final, cannot be created without Spring, dependencies are hidden
}

// 3) Setter injection — only for optional dependencies
`),
        table(['', 'Constructor', 'Field'], [
          ['Immutable (<code>final</code>)', 'Yes', 'No'],
          ['Can be created in a unit test without Spring', 'Yes: <code>new LoanService(repoMock, notifier)</code>', 'No (needs reflection)'],
          ['Explicit dependencies', 'Visible right in the signature', 'Hidden in the class body'],
          ['"Too many dependencies" warning', 'A long constructor → the class does too much (violates SRP)', 'Not visible'],
        ]),

        h('4. Multiple beans of the same type'),
        code(J`
public interface Notifier { void send(String to, String message); }

@Component @Primary                          // the default when nothing is specified
class EmailNotifier implements Notifier { … }

@Component
class SmsNotifier implements Notifier { … }

@Service
class AlertService {
    private final Notifier primary;
    private final Notifier sms;
    private final List<Notifier> all;                 // inject ALL beans of type Notifier
    private final Map<String, Notifier> byName;       // key is the bean name: emailNotifier, smsNotifier

    AlertService(Notifier primary,
                 @Qualifier("smsNotifier") Notifier sms,
                 List<Notifier> all,
                 Map<String, Notifier> byName) { … }
}
`),
        warn('If there are two beans of the same type and no <code>@Primary</code>/<code>@Qualifier</code>, the application fails to start with <code>NoUniqueBeanDefinitionException</code>. Conversely, if no bean is found you get <code>NoSuchBeanDefinitionException</code>: check your annotations and the scanned packages.'),

        h('5. Bean scopes'),
        table(['Scope', 'Number of instances', 'Use when'], [
          ['<code>singleton</code> (default)', 'One for the whole application', 'Almost everything: services, repositories, controllers'],
          ['<code>prototype</code>', 'A new one each time it is requested', 'Stateful objects, rarely needed'],
          ['<code>request</code>', 'One per HTTP request', 'Request-bound data (<code>@RequestScope</code>)'],
          ['<code>session</code>', 'One per HTTP session', 'Web applications with sessions (<code>@SessionScope</code>)'],
        ]),
        warn('<strong>A singleton is shared by many threads.</strong> Your singleton beans must be <em>stateless</em> or thread-safe (lesson 18). Do not store one request\'s data in a field of a <code>@Service</code>: one user would see another user\'s data. Per-request data belongs in local variables, parameters, or a <code>request</code>-scoped bean.'),
        code(J`
// Trap: injecting a prototype into a singleton — it is created only ONCE at startup
@Service
class ReportService {
    private final ObjectProvider<ReportBuilder> builders;     // get a fresh instance each time it is needed
    ReportService(ObjectProvider<ReportBuilder> builders) { this.builders = builders; }

    Report build() { return builders.getObject().build(); }
}
`),

        h('6. Bean lifecycle'),
        code(J`
1. Create the instance (call the constructor, inject dependencies)
2. BeanPostProcessors run (before)
3. @PostConstruct / InitializingBean.afterPropertiesSet()      ← initialization after injection is done
4. BeanPostProcessors run (after)  → at this step Spring may wrap the bean in a PROXY
5. The bean is ready to use
   …
6. Application shutdown: @PreDestroy / DisposableBean.destroy()           ← cleanup
`, { lang: 'text' }),
        code(J`
@Component
class CacheWarmer {
    private final ItemRepository items;
    private Map<String, Item> cache;

    CacheWarmer(ItemRepository items) { this.items = items; }

    @PostConstruct                               // jakarta.annotation.PostConstruct
    void load() { cache = items.findAll().stream().collect(toMap(Item::id, identity())); }

    @PreDestroy
    void clear() { cache.clear(); }
}
`),
        tip('Do not do heavy work or depend on external connections in the constructor/<code>@PostConstruct</code>: it slows down or breaks startup. For tasks that run once the application is ready, use <code>ApplicationRunner</code> or <code>@EventListener(ApplicationReadyEvent.class)</code>.'),

        h('7. Profiles, conditions, and events'),
        code(J`
@Configuration
class NotifierConfig {

    @Bean @Profile("dev")                                  // only when the "dev" profile is active
    Notifier consoleNotifier() { return (to, msg) -> System.out.println(to + ": " + msg); }

    @Bean @Profile("!dev")
    Notifier smtpNotifier() { return new SmtpNotifier(); }
}

@Bean
@ConditionalOnProperty(name = "library.reminders.enabled", havingValue = "true")
ReminderJob reminderJob() { … }
`),
        code(J`
// Events: decouple "who triggers" from "who reacts" (Observer pattern, lesson 23)
public record LoanCreated(String loanId, String memberId) { }

@Service
class LoanService {
    private final ApplicationEventPublisher events;
    LoanService(ApplicationEventPublisher events) { this.events = events; }

    void borrow(…) { … events.publishEvent(new LoanCreated(id, memberId)); }
}

@Component
class LoanAuditListener {
    @EventListener
    void on(LoanCreated e) { log.info("Loan created {}", e.loanId()); }
}
`),

        h('8. Building a container yourself without Boot'),
        code(J`
void main() {
    try (var ctx = new AnnotationConfigApplicationContext(AppConfig.class)) {
        LoanService svc = ctx.getBean(LoanService.class);
        System.out.println(ctx.getBeanDefinitionCount() + " beans");
    }   // close() calls @PreDestroy
}
`, { title: 'Plain Spring' }),
        note('Spring Boot adds no magic beyond this: it creates the <code>ApplicationContext</code> for you, scans components, and <em>auto-configures additional beans</em> based on the libraries you have (lesson 31). Understanding the container means understanding half of Spring.'),
        warn('<strong>Circular dependencies</strong> (A needs B, B needs A) are prohibited by Spring Boot by default (<code>spring.main.allow-circular-references=false</code>). Do not turn it back on: extract the shared logic into a third bean, reverse the dependency direction, or use events.'),
      ],
      summary: [
        'The IoC container creates, wires, and manages beans; your code only declares dependencies in the constructor.',
        '<code>@Component/@Service/@Repository</code> for your own classes, <code>@Bean</code> for external classes.',
        'Prefer constructor injection; handle multiple beans with <code>@Primary</code>, <code>@Qualifier</code>, <code>List&lt;T&gt;</code>.',
        'Beans are singletons by default and shared across threads, so they must be stateless.',
        'Lifecycle: create → inject → <code>@PostConstruct</code> → use → <code>@PreDestroy</code>; Spring may wrap a proxy in between.',
      ],
      exercises: [
        { title: 'A plain Spring container', desc: 'Create a Maven project that depends only on <code>spring-context</code> (no Boot). Write <code>LoanService</code>, <code>ItemRepository</code> (in-memory), and <code>Notifier</code>, wire them with <code>@Configuration</code>, and fetch the beans from an <code>AnnotationConfigApplicationContext</code>.', hint: 'Put <code>@ComponentScan("com.example.library")</code> on the configuration class.' },
        { title: 'Two Notifiers', desc: 'Create <code>EmailNotifier</code> and <code>SmsNotifier</code>. Try removing <code>@Primary</code> to see the <code>NoUniqueBeanDefinitionException</code> error, then fix it with <code>@Primary</code> and with <code>@Qualifier</code>. Add a <code>List&lt;Notifier&gt;</code> to send through every channel.', hint: 'Read the error message carefully: Spring lists the candidate beans.' },
        { title: 'Prove that a singleton shares state', desc: 'Write a singleton bean with an <code>int counter</code> field incremented on each call, and call it from two threads. Observe the race condition (lesson 18) and fix it. Then switch to the <code>prototype</code> scope and observe the difference.', hint: 'Takeaway: singleton beans should not hold mutable state.' },
        { title: 'Observe the lifecycle', desc: 'Create a bean that logs in its constructor, <code>@PostConstruct</code>, <code>@PreDestroy</code>, and a <code>BeanPostProcessor</code>. Confirm the order matches the lifecycle diagram.', hint: 'Have the <code>BeanPostProcessor</code> print the name of each bean it processes; remember to close the context so you can see <code>@PreDestroy</code>.' },
      ],
      quiz: [
        { q: 'Why is constructor injection recommended over field injection?', options: ['It runs faster', 'It allows final fields, is easy to create in unit tests without Spring, and makes dependencies visible in the signature', 'Field injection is banned in Java 25', 'Only constructors support interfaces'], answer: 1, explain: 'Constructor injection makes objects immutable, easy to test, and makes the extent of their dependencies obvious.' },
        { q: 'There are two beans of type <code>Notifier</code> and no <code>@Primary</code>/<code>@Qualifier</code>. What happens at startup?', options: ['Spring picks one at random', 'Spring picks the first one alphabetically', 'A <code>NoUniqueBeanDefinitionException</code> error', 'Both are injected'], answer: 2, explain: 'Spring does not guess: you must be explicit with <code>@Primary</code> or <code>@Qualifier</code>.' },
        { q: 'Why should you not store the current user\'s data in a field of a default <code>@Service</code>?', options: ['Because @Service is only for static members', 'Because the bean is a singleton shared by all requests/threads', 'Because fields must not be private', 'Because Spring forbids it'], answer: 1, explain: 'A single instance serves all requests concurrently, so mutable state gets mixed up between users.' },
        { q: 'When in the lifecycle can Spring wrap a bean in a proxy?', options: ['Before the constructor is called', 'After initialization (BeanPostProcessor after init)', 'Only when the application shuts down', 'Never'], answer: 1, explain: 'BeanPostProcessors run after initialization and can replace the bean with a proxy (for example, to add transactions).' },
      ],
    },

    /* ───────────────────────── LESSON 30 ───────────────────────── */
    30: {
      time: '90 min', level: 'Intermediate',
      goals: [
        'Create a Spring Boot project with Spring Initializr and understand every generated component',
        'Understand what @SpringBootApplication does and the package placement rule',
        'Know the ways to run: IDE, spring-boot:run, java -jar, building an image',
        'Choose the right starters for Spring Boot 4; use DevTools sensibly',
      ],
      blocks: [
        h('1. Spring Initializr'),
        p('Go to <a href="https://start.spring.io" target="_blank" rel="noopener noreferrer">start.spring.io</a> (or use the wizard in IntelliJ/VS Code). Choose:'),
        table(['Field', 'Suggestion for this course'], [
          ['Project', 'Maven'],
          ['Language', 'Java'],
          ['Spring Boot', 'The latest stable 4.x line (the course targets 4.2.x)'],
          ['Packaging', 'Jar'],
          ['Java', '25'],
          ['Group / Artifact', '<code>com.example</code> / <code>library</code>'],
          ['Dependencies', 'Spring Web (MVC), Validation, Spring Boot Actuator, Spring Boot DevTools'],
        ]),
        code(J`
curl https://start.spring.io/starter.zip \
  -d type=maven-project -d language=java -d javaVersion=25 \
  -d groupId=com.example -d artifactId=library -d name=library \
  -d dependencies=web,validation,actuator,devtools \
  -o library.zip
`, { lang: 'bash', title: 'Generate the project from the command line' }),
        note('Dependency names (ids) on Initializr may change between Boot versions. If the command above reports an id error, check the list at <code>start.spring.io</code> or use the web interface. Version 4.2.0 was at the RC1 stage in late October 2026; check <a href="https://spring.io/projects/spring-boot" target="_blank" rel="noopener noreferrer">spring.io/projects/spring-boot</a> to see which GA release is available, and use the latest stable 4.x if 4.2.0 has not been officially released.'),

        h('2. The generated project structure'),
        code(J`
library/
├── pom.xml
├── mvnw, mvnw.cmd, .mvn/                    Maven Wrapper (lesson 24)
└── src/
    ├── main/
    │   ├── java/com/example/library/
    │   │   └── LibraryApplication.java      startup class
    │   └── resources/
    │       ├── application.properties       configuration (better to switch to application.yml)
    │       ├── static/                      static files (html, css, js)
    │       └── templates/                   server-side templates (if used)
    └── test/java/com/example/library/
        └── LibraryApplicationTests.java     context startup test
`, { lang: 'text' }),
        code(J`
<parent>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-parent</artifactId>
  <version>4.2.0</version>              <!-- or the latest stable 4.x you choose -->
  <relativePath/>
</parent>

<properties>
  <java.version>25</java.version>
</properties>

<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webmvc</artifactId>         <!-- Boot 4: replaces spring-boot-starter-web -->
  </dependency>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-validation</artifactId>
  </dependency>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-actuator</artifactId>
  </dependency>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-devtools</artifactId>
    <scope>runtime</scope>
    <optional>true</optional>
  </dependency>

  <dependency>                                                   <!-- the test starter that accompanies the web technology -->
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webmvc-test</artifactId>
    <scope>test</scope>
  </dependency>
</dependencies>

<build>
  <plugins>
    <plugin>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-maven-plugin</artifactId>
    </plugin>
  </plugins>
</build>
`, { lang: 'xml', title: 'pom.xml (abridged)' }),
        ul([
          '<strong><code>spring-boot-starter-parent</code></strong> is a BOM plus pre-configured plugins (lesson 24): you declare starters <em>without versions</em>.',
          'In Boot 4, <strong>each technology has a main starter and its own test starter</strong>: <code>spring-boot-starter-webmvc</code> pairs with <code>spring-boot-starter-webmvc-test</code>; likewise <code>…-data-jpa-test</code>, <code>…-security-test</code>, and so on. The test starter already pulls in <code>spring-boot-starter-test</code> (JUnit, Mockito, AssertJ).',
          'The old <code>spring-boot-starter-web</code> still exists but is <strong>deprecated</strong> and will be removed; new projects use <code>spring-boot-starter-webmvc</code>.',
          'Initializr generates these names correctly for you, so you do not have to memorize them when creating a new project.',
        ]),

        h('3. @SpringBootApplication'),
        code(J`
@SpringBootApplication
public class LibraryApplication {
    public static void main(String[] args) {
        SpringApplication.run(LibraryApplication.class, args);
    }
}
`, { title: 'LibraryApplication.java' }),
        p('<code>@SpringBootApplication</code> combines three annotations:'),
        table(['Annotation', 'Role'], [
          ['<code>@SpringBootConfiguration</code>', 'This class is a configuration class (<code>@Configuration</code>)'],
          ['<code>@EnableAutoConfiguration</code>', 'Enables auto-configuration based on the libraries on the classpath (lesson 31)'],
          ['<code>@ComponentScan</code>', 'Scans for <code>@Component</code> in this package <strong>and its sub-packages</strong>'],
        ]),
        warn('<strong>The root package rule:</strong> put the <code>@SpringBootApplication</code> class in the root package (<code>com.example.library</code>) and the other classes in sub-packages. If you put a <code>@Service</code> class in a sibling package (<code>com.example.other</code>), it will not be scanned and you will get a "bean not found" error.'),
        code(J`
com.example.library
├── LibraryApplication            @SpringBootApplication
├── item/                         organized by feature (package-by-feature) — recommended
│   ├── Item.java
│   ├── ItemController.java
│   ├── ItemService.java
│   └── ItemRepository.java
└── loan/
    ├── Loan.java
    ├── LoanController.java …
`, { lang: 'text', title: 'Suggested organization' }),
        tip('Organizing <strong>by feature</strong> (<code>item/</code>, <code>loan/</code>) instead of by layer (<code>controller/</code>, <code>service/</code>, <code>repository/</code>) keeps each feature self-contained and makes it easier to split into modules later (Spring Modulith, lesson 72).'),

        h('4. Running the application'),
        code(J`
./mvnw spring-boot:run                     # run directly from source (good for development)

./mvnw clean package                       # package a standalone runnable jar ("fat jar")
java -jar target/library-0.0.1-SNAPSHOT.jar

./mvnw spring-boot:build-image             # build a container image with Cloud Native Buildpacks (lesson 64)

java -jar app.jar --server.port=9090 --spring.profiles.active=prod    # command-line arguments override configuration
`, { lang: 'bash' }),
        p('When it runs, Boot creates the <code>ApplicationContext</code>, scans and creates beans, auto-configures, and starts <strong>embedded Tomcat</strong> (port 8080 by default). You do not need to install or deploy to a separate server.'),
        h3('The first endpoint'),
        code(J`
@RestController
class HelloController {

    @GetMapping("/api/hello")
    Map<String, String> hello() {
        return Map.of("message", "hello Spring Boot 4");
    }
}
`),
        code(J`
curl http://localhost:8080/api/hello
# {"message":"hello Spring Boot 4"}

curl http://localhost:8080/actuator/health
# {"status":"UP"}
`, { lang: 'bash' }),
        p('To run code as soon as the application is ready:'),
        code(J`
@Component
class StartupLogger implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(StartupLogger.class);

    @Override
    public void run(ApplicationArguments args) {
        log.info("Library is ready, profile = {}", Arrays.toString(env.getActiveProfiles()));
    }
}
`),

        h('5. DevTools'),
        ul([
          '<strong>Automatic restart</strong> that is fast when classes on the classpath change (it uses two classloaders, so it is faster than a cold start).',
          'Browser <strong>live reload</strong>: in Boot 4 it is <em>disabled by default</em>; enable it with <code>spring.devtools.livereload.enabled=true</code>.',
          '<strong>Development only</strong>: it disables itself automatically when running with <code>java -jar</code>; do not ship it in production builds (it is declared <code>optional</code> as shown above).',
        ]),
        tip('Create a <code>requests.http</code> file in the project (IntelliJ HTTP Client / VS Code REST Client) to save your test calls: <code>GET http://localhost:8080/api/hello</code>. The whole team can share it, and it is faster than curl.'),
        note('To keep your configuration correct, rename <code>application.properties</code> to <code>application.yml</code> (lesson 32) and remove dependencies you do not use yet: each starter brings along some auto-configuration.'),
      ],
      summary: [
        'Initializr generates a project with <code>spring-boot-starter-parent</code>, starters, the Maven plugin, and a startup class.',
        'Boot 4: <code>spring-boot-starter-webmvc</code> (+ <code>-webmvc-test</code>); the old <code>web</code> starter is deprecated.',
        '<code>@SpringBootApplication</code> = configuration + auto-configuration + component scan; keep it in the root package.',
        'Run with <code>spring-boot:run</code> or <code>java -jar</code>; Tomcat is already embedded.',
        'DevTools is for development only; live reload is off by default in Boot 4.',
      ],
      exercises: [
        { title: 'Create the Library project', desc: 'Generate the <code>library</code> project with Initializr (or curl), open it in your IDE, run it, and call <code>/api/hello</code> and <code>/actuator/health</code>.', hint: 'If port 8080 is busy, run with <code>--server.port=9090</code>.' },
        { title: 'Understand the structure', desc: 'Explain in your own words the role of each line in <code>pom.xml</code> and each annotation in <code>@SpringBootApplication</code>. Try putting a <code>@Service</code> in a sibling package and observe the error.', hint: 'Use <code>./mvnw dependency:tree</code> to see which libraries each starter pulls in.' },
        { title: 'Package and run the jar', desc: 'Build the jar, run it with <code>java -jar</code>, and change the port and profile via command-line arguments. Unpack the jar (<code>jar tf</code>) to see the <code>BOOT-INF</code> structure.', hint: 'The libraries live in <code>BOOT-INF/lib</code>.' },
        { title: 'Organize by feature', desc: 'Create two packages <code>item</code> and <code>loan</code>, each with a controller and a mock service. Confirm that both are scanned.', hint: 'Every package is a child of <code>com.example.library</code>.' },
      ],
      quiz: [
        { q: 'In Spring Boot 4, which starter is used for a web MVC application?', options: ['<code>spring-boot-starter-web</code> (the new recommendation)', '<code>spring-boot-starter-webmvc</code>', '<code>spring-boot-starter-servlet</code>', '<code>spring-boot-starter-rest</code>'], answer: 1, explain: 'Boot 4 renamed starters to follow the <code>spring-boot-starter-&lt;technology&gt;</code> convention; the old <code>web</code> starter is deprecated.' },
        { q: 'Why is a <code>@Service</code> in package <code>com.example.other</code> not created as a bean when the main class is in <code>com.example.library</code>?', options: ['Because @Service only works in the root package', 'Because component scan only covers the main class\'s package and its sub-packages', 'Because @Autowired is missing', 'Because the package name contains "other"'], answer: 1, explain: 'Put the <code>@SpringBootApplication</code> class in the project\'s root package.' },
        { q: 'What does <code>@SpringBootApplication</code> include?', options: ['<code>@Configuration</code>, <code>@EnableAutoConfiguration</code>, <code>@ComponentScan</code>', 'Only <code>@ComponentScan</code>', '<code>@Controller</code> and <code>@Service</code>', '<code>@Bean</code>, <code>@Value</code>'], answer: 0, explain: 'Three functions: a configuration class, auto-configuration, and component scanning.' },
      ],
    },

    /* ───────────────────────── LESSON 31 ───────────────────────── */
    31: {
      time: '90 min', level: 'Intermediate',
      goals: [
        'Understand how auto-configuration decides which beans get created (conditions, the "back off" principle)',
        'Use the condition report to diagnose why a bean does or does not appear',
        'Override and exclude auto-configuration correctly',
        'Know the modular structure of Spring Boot 4: starters, test starters, classic starters',
        'Write a small auto-configuration yourself',
      ],
      blocks: [
        h('1. How does auto-configuration work?'),
        p('You add <code>spring-boot-starter-webmvc</code> and suddenly you have Tomcat, <code>DispatcherServlet</code>, and a JSON converter. You add the PostgreSQL driver and a <code>DataSource</code> appears. That is <strong>auto-configuration</strong>: <code>@Configuration</code> classes provided by Boot that are enabled when their <em>conditions are met</em>.'),
        code(J`
1. @EnableAutoConfiguration (inside @SpringBootApplication) reads the list in
   META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports   (present in every Boot module)
2. Each auto-config class has conditions:
     @ConditionalOnClass(DataSource.class)          // is the library on the classpath?
     @ConditionalOnMissingBean(DataSource.class)    // has the user not declared their own?
     @ConditionalOnProperty(...)                    // a configuration property?
3. Conditions true → the bean is created; false → skipped.
`, { lang: 'text' }),
        table(['Condition', 'Meaning'], [
          ['<code>@ConditionalOnClass</code> / <code>OnMissingClass</code>', 'A class is / is not on the classpath (i.e. the library is / is not present)'],
          ['<code>@ConditionalOnBean</code> / <code>OnMissingBean</code>', 'A bean of that type already exists / does not exist yet'],
          ['<code>@ConditionalOnProperty</code>', 'A property has the specified value'],
          ['<code>@ConditionalOnWebApplication</code>', 'It is a web application (servlet / reactive)'],
          ['<code>@ConditionalOnMissingBean</code> on a <code>@Bean</code>', 'The <strong>"back off"</strong> principle: Boot only supplies the default bean if you have not defined your own'],
        ]),
        note('<strong>The golden rule:</strong> your configuration always wins. Declare a bean of the same type and Boot backs off. This is why you can customize without having to "turn off" anything.'),

        h('2. Looking inside'),
        code(J`
./mvnw spring-boot:run --debug               # or: debug=true in application.yml
# Prints the "CONDITIONS EVALUATION REPORT":
#   Positive matches:  auto-configs that were enabled, with the reason
#   Negative matches:  auto-configs that were skipped, with the unmet condition
#   Exclusions / Unconditional classes

curl http://localhost:8080/actuator/conditions   # the same information at runtime (the endpoint must be enabled, lesson 37)
curl http://localhost:8080/actuator/beans        # the list of existing beans
`, { lang: 'bash' }),
        tip('When the application "does not behave as expected" (a missing bean, configuration not taking effect), the first thing to do is run with <code>--debug</code> and look for the related auto-config class in <em>Negative matches</em>. The message usually states exactly which class or property is missing.'),

        h('3. Overriding and excluding'),
        code(J`
@Configuration
class MyConfig {

    @Bean                                      // Boot would create a default bean of the same type → it backs off
    Clock clock() { return Clock.fixed(Instant.parse("2026-12-04T00:00:00Z"), ZoneOffset.UTC); }
}

// To turn off an auto-config entirely:
@SpringBootApplication(excludeName = "org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration")
class LibraryApplication { … }
// or in configuration: spring.autoconfigure.exclude=<fully qualified class name>
`),
        warn('Auto-configuration class and package names <strong>changed in Boot 4</strong> because of modularization (each module has a root package <code>org.springframework.boot.&lt;technology&gt;</code>). Do not copy old names from articles written for Boot 3; use your IDE or <code>--debug</code> to get the exact name.'),

        h('4. Spring Boot 4: the modular architecture'),
        p('Before Boot 4, two huge jars (<code>spring-boot-autoconfigure</code> and <code>spring-boot-test-autoconfigure</code>) held the configuration for every technology. Boot 4 <strong>splits them into small, focused modules</strong>, one per technology:'),
        table(['Kind', 'Naming convention', 'Example'], [
          ['Module', '<code>spring-boot-&lt;technology&gt;</code>', '<code>spring-boot-webmvc</code>'],
          ['Starter', '<code>spring-boot-starter-&lt;technology&gt;</code>', '<code>spring-boot-starter-webmvc</code>'],
          ['Test module', '<code>spring-boot-&lt;technology&gt;-test</code>', '<code>spring-boot-webmvc-test</code>'],
          ['Test starter', '<code>spring-boot-starter-&lt;technology&gt;-test</code>', '<code>spring-boot-starter-webmvc-test</code>'],
        ]),
        p('Benefit: an application loads only the configuration it needs (smaller, faster startup, fewer conflicts). A few changes to know about when reading older documentation:'),
        table(['Boot 3 / older', 'Boot 4'], [
          ['<code>spring-boot-starter-web</code>', '<code>spring-boot-starter-webmvc</code> (old one deprecated)'],
          ['<code>spring-boot-starter-aop</code>', '<code>spring-boot-starter-aspectj</code> (check whether you actually need it)'],
          ['<code>spring-boot-starter-oauth2-resource-server</code>', '<code>spring-boot-starter-security-oauth2-resource-server</code>'],
          ['Flyway/Liquibase only needed the library', 'Needs <code>spring-boot-starter-flyway</code> / <code>-liquibase</code>'],
          ['A single shared <code>spring-boot-starter-test</code>', 'Per-technology test starters, each pulling in <code>spring-boot-starter-test</code>'],
        ]),
        note('When upgrading a Boot 3 project to Boot 4, you have two helpers: <strong>classic starters</strong> (<code>spring-boot-starter-classic</code>, <code>spring-boot-starter-test-classic</code>) let the old project run with all modules as before, after which you gradually replace them with specialized starters; and <strong><code>spring-boot-properties-migrator</code></strong> (runtime scope) reports and maps renamed properties at startup. Remove them once the migration is done.'),

        h('5. Writing your own auto-configuration'),
        p('Suppose you write a <code>greeter</code> library shared by many projects. You want anyone who adds the library to get a <code>Greeter</code> bean right away, while still being able to override it.'),
        code(J`
@ConfigurationProperties(prefix = "greeter")
public record GreeterProperties(@DefaultValue("Hello") String greeting) { }

public class Greeter {
    private final String greeting;
    public Greeter(String greeting) { this.greeting = greeting; }
    public String greet(String name) { return greeting + ", " + name + "!"; }
}

@AutoConfiguration
@ConditionalOnClass(Greeter.class)
@EnableConfigurationProperties(GreeterProperties.class)
public class GreeterAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean                  // the user declares their own Greeter → back off
    Greeter greeter(GreeterProperties props) {
        return new Greeter(props.greeting());
    }
}
`, { title: 'greeter-spring-boot-autoconfigure' }),
        code(J`
com.example.greeter.GreeterAutoConfiguration
`, { lang: 'text', title: 'src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports' }),
        p('Users of the library just add the dependency, and optionally set <code>greeter.greeting=Hi</code> in <code>application.yml</code>. That is exactly how every starter you have used was built.'),
        tip('Follow the naming convention: a third-party library should be named <code>acme-spring-boot-starter</code>; names starting with <code>spring-boot-</code> are reserved for official Spring projects.'),
      ],
      summary: [
        'Auto-config = conditional <code>@Configuration</code> classes, loaded via the <code>.imports</code> file.',
        'Boot "backs off" when you declare a bean of the same type (<code>@ConditionalOnMissingBean</code>).',
        'Diagnose with <code>--debug</code> (the condition report) or <code>/actuator/conditions</code>.',
        'Boot 4 is modular: per-technology modules/starters/test starters; classic starters and the properties migrator help you migrate.',
      ],
      exercises: [
        { title: 'Read the condition report', desc: 'Run the project with <code>--debug</code>. Find 3 auto-configs under Positive matches and 3 under Negative matches; explain which condition decides each one.', hint: 'Example: <code>DataSourceAutoConfiguration</code> is skipped if there is no driver/JDBC on the classpath.' },
        { title: 'Back off, experimentally', desc: 'Declare your own <code>Clock</code> bean and prove, using <code>/actuator/beans</code> or debug output, that you are the one who "wins". Try it with <code>JsonMapper</code> (Jackson 3): define your own bean and observe what changes.', hint: 'In Boot 4, to replace the auto-configured mapper you must define a <code>JsonMapper</code> bean, not an <code>ObjectMapper</code>.' },
        { title: 'Write a greeter starter', desc: 'Create a Maven module <code>greeter</code> containing <code>GreeterAutoConfiguration</code> and the <code>.imports</code> file. Install it into the local repository (<code>./mvnw install</code>), add it to the Library project, and use <code>Greeter</code> without declaring anything.', hint: 'Check with <code>--debug</code> that <code>GreeterAutoConfiguration</code> is under Positive matches.' },
        { title: 'Trim dependencies', desc: 'The project has <code>spring-boot-starter-webmvc</code> and <code>spring-boot-starter-validation</code>. Compare <code>dependency:tree</code> and startup time after removing unused dependencies. Bonus: try <code>spring-boot-starter-classic</code> to see the difference.', hint: 'Use <code>./mvnw dependency:tree | wc -l</code> to compare size.' },
      ],
      quiz: [
        { q: 'What does <code>@ConditionalOnMissingBean</code> on an auto-config\'s <code>@Bean</code> do?', options: ['Requires the bean to exist', 'Creates the default bean only if you have not declared a bean of the same type', 'Deletes your bean', 'Turns off auto-config'], answer: 1, explain: 'This is the "back off" mechanism: your configuration always takes priority.' },
        { q: 'What is the fastest way to find out why an auto-configuration was not applied?', options: ['Guess', 'Run with <code>--debug</code> and check Negative matches', 'Delete <code>~/.m2</code>', 'Change the Java version'], answer: 1, explain: 'The condition report lists each auto-config that was or was not enabled, along with the specific condition.' },
        { q: 'What is the purpose of "classic starters" in Boot 4?', options: ['For new projects', 'To let an old project run with all modules as before while you gradually move to specialized starters', 'To replace Maven', 'To speed up startup'], answer: 1, explain: 'They provide every module but do not bring in transitive dependencies; use them temporarily during an upgrade.' },
      ],
    },

    /* ───────────────────────── LESSON 32 ───────────────────────── */
    32: {
      time: '100 min', level: 'Intermediate',
      goals: [
        'Write configuration in application.yml and understand the precedence among sources',
        'Use profiles to separate configuration per environment',
        'Bind configuration in a type-safe way with @ConfigurationProperties using records and validation',
        'Manage secrets properly; apply the 12-factor principles',
      ],
      blocks: [
        h('1. application.yml'),
        code(J`
spring:
  application:
    name: library

server:
  port: 8080

library:
  loan:
    max-items: 3
    default-period: 14d            # Duration: understands 14d, 12h, 30m, 5s
  fine:
    per-day: 2000
  reminders:
    enabled: false
`, { lang: 'yaml', title: 'src/main/resources/application.yml' }),
        warn('YAML is sensitive to <strong>indentation</strong> (use spaces, not tabs) and to values such as <code>yes</code>, <code>no</code>, <code>on</code>, <code>off</code>, <code>001</code>. When in doubt, quote them: <code>"on"</code>.'),

        h('2. Precedence of configuration sources'),
        p('The same key can be set in several places. Sources <strong>higher up</strong> win over those lower down (abridged):'),
        ol([
          'Command-line arguments: <code>--server.port=9090</code>',
          'Operating system environment variables (and <code>SPRING_APPLICATION_JSON</code>)',
          '<code>application-{profile}.yml</code> files (outside the jar, then inside the jar)',
          '<code>application.yml</code> files (outside the jar, then inside the jar)',
          'Default values in code (<code>@DefaultValue</code>, <code>@Value("${x:default}")</code>)',
        ]),
        p('The <strong>relaxed binding</strong> rules allow the same key to be written in several ways:'),
        table(['Where used', 'Format'], [
          ['<code>application.yml</code> (recommended)', '<code>library.loan.max-items</code> (kebab-case)'],
          ['Environment variable', '<code>LIBRARY_LOAN_MAXITEMS</code> or <code>LIBRARY_LOAN_MAX_ITEMS</code> (uppercase, underscores)'],
          ['Command-line argument', '<code>--library.loan.max-items=5</code>'],
        ]),
        tip('In containers and Kubernetes, you configure the application with <strong>environment variables</strong> (lessons 64–67): the same image runs in every environment, differing only in external configuration.'),

        h('3. Profiles — per-environment configuration'),
        code(J`
# application.yml: the common part
spring:
  application:
    name: library
library:
  loan:
    max-items: 3

---                                           # YAML document separator: the section for the dev profile
spring:
  config:
    activate:
      on-profile: dev
logging:
  level:
    com.example.library: DEBUG

---
spring:
  config:
    activate:
      on-profile: prod
logging:
  level:
    root: WARN
`, { lang: 'yaml' }),
        code(J`
# Selecting a profile
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
java -jar app.jar --spring.profiles.active=prod
SPRING_PROFILES_ACTIVE=prod java -jar app.jar        # or an environment variable
`, { lang: 'bash' }),
        ul([
          'You can use separate files: <code>application-dev.yml</code>, <code>application-prod.yml</code>.',
          'You can activate several profiles at once: <code>--spring.profiles.active=prod,metrics</code>.',
          'Profiles can be used in code: <code>@Profile("dev")</code> on a bean (lesson 29).',
          '<strong>Do not</strong> put business-logic differences into profiles; use them only for <em>infrastructure/configuration</em> differences (data sources, log levels, integrations).',
        ]),

        h('4. @Value and @ConfigurationProperties'),
        code(J`
@Service
class ReminderService {
    @Value("§{library.reminders.enabled:false}")      // :false is the default value
    private boolean enabled;                          // scattered, unvalidated, hard to test
}
`, { title: '@Value — for individual values' }),
        p('For groups of settings, bind them to an <strong>immutable record</strong>: type-safe, grouped, and validated right at startup.'),
        code(J`
@ConfigurationProperties(prefix = "library")
@Validated
public record LibraryProperties(
        @Valid Loan loan,
        @Valid Fine fine,
        @DefaultValue Reminders reminders) {

    public record Loan(
            @DefaultValue("3") @Min(1) @Max(20) int maxItems,
            @DefaultValue("14d") Duration defaultPeriod) { }

    public record Fine(@DefaultValue("2000") @PositiveOrZero long perDay) { }

    public record Reminders(@DefaultValue("false") boolean enabled,
                            @DefaultValue("2d") Duration before) { }
}
`, { title: 'LibraryProperties.java' }),
        code(J`
@SpringBootApplication
@ConfigurationPropertiesScan                    // automatically scans for every @ConfigurationProperties
public class LibraryApplication { … }

@Service
class LoanService {
    private final LibraryProperties props;
    LoanService(LibraryProperties props) { this.props = props; }

    void checkLimit(long current) {
        if (current >= props.loan().maxItems()) throw new LoanLimitExceededException();
    }
}
`),
        table(['', '@Value', '@ConfigurationProperties'], [
          ['Data types', 'Individual values', 'Nested structures, <code>Duration</code>, <code>DataSize</code>, lists, maps, enums'],
          ['Validation', 'No', 'Yes: <code>@Validated</code> + Jakarta Validation; a violation means the application <strong>does not start</strong>'],
          ['IDE hints', 'No', 'Yes (add <code>spring-boot-configuration-processor</code> to generate metadata)'],
          ['Testing', 'Hard', 'Easy: <code>new LibraryProperties(…)</code>'],
        ]),
        note('If configuration is missing or violates a constraint, the application fails right at startup with a clear message. This is what you want ("fail fast"), far better than an error that only surfaces when a real user clicks that feature.'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-configuration-processor</artifactId>
  <optional>true</optional>
</dependency>
`, { lang: 'xml' }),

        h('5. Secrets and 12-factor'),
        ul([
          '<strong>Never</strong> commit passwords, API keys, or tokens into <code>application.yml</code> (lesson 25). Use <strong>placeholders</strong> that read from environment variables, and set the real values where you deploy.',
          'For development you can use a <code>.env</code> file or a local config file that is <em>listed in <code>.gitignore</code></em>.',
          'In real environments use a secret store (Kubernetes Secret, Vault, AWS/GCP Secret Manager).',
          'Do not print sensitive configuration values to logs; Actuator automatically masks keys named like <code>password</code>, <code>secret</code>, <code>token</code> at <code>/actuator/env</code>.',
        ]),
        code(J`
spring:
  datasource:
    url: jdbc:postgresql://§{DB_HOST:localhost}:5432/library
    username: §{DB_USER:library}
    password: §{DB_PASSWORD}                  # no default: if the environment variable is missing, the application will not run
`, { lang: 'yaml' }),
        code(J`
# Load a local file if present (not required); this file is in .gitignore
spring:
  config:
    import: optional:file:./local.yml
`, { lang: 'yaml' }),
        p('The related <strong>12-factor</strong> principles: configuration lives in the environment (not in code), the same build runs everywhere, logs go to stdout, and processes are stateless.'),
        tip('To see the configuration actually in effect: <code>/actuator/configprops</code> (the <code>@ConfigurationProperties</code> beans) and <code>/actuator/env</code> (all sources). Useful when you ask "why is this value 5?".'),
      ],
      summary: [
        'Configure in <code>application.yml</code>; command-line arguments and environment variables win over files.',
        'Profiles separate infrastructure differences by environment; select them with <code>spring.profiles.active</code>.',
        'Use <code>@ConfigurationProperties</code> with records + validation instead of many scattered <code>@Value</code>s.',
        'Secrets stay out of Git: placeholders + environment variables / a secret store.',
      ],
      exercises: [
        { title: 'LibraryProperties', desc: 'Create the <code>LibraryProperties</code> record as above and write an <code>application.yml</code> with all values. Deliberately set <code>max-items: 0</code> and read the startup error message. Add a (temporary) endpoint that returns the current configuration.', hint: 'Verify with <code>/actuator/configprops</code>.' },
        { title: 'Three profiles', desc: 'Create <code>dev</code>, <code>test</code>, and <code>prod</code> profiles with different log levels and maximum item counts. Run each profile and confirm via logs/an endpoint.', hint: 'Use both approaches: <code>---</code> in one file and a separate <code>application-dev.yml</code>.' },
        { title: 'Precedence', desc: 'Set <code>library.loan.max-items</code> in 4 places: yml, profile yml, an environment variable, and a command-line argument. Run it and demonstrate which source wins and which loses.', hint: 'Environment variable: <code>LIBRARY_LOAN_MAXITEMS=7</code>.' },
        { title: 'Secrets via environment variables', desc: 'Configure <code>library.api-key: ${LIBRARY_API_KEY}</code> with no default. Observe the application fail when the variable is missing, then set the variable and confirm that <code>/actuator/env</code> masks the value.', hint: 'Spring reports "Could not resolve placeholder"; this is the desired behavior.' },
      ],
      quiz: [
        { q: 'Which source has higher precedence?', options: ['<code>application.yml</code> inside the jar', 'An environment variable', 'A default value in code', 'They are all equal'], answer: 1, explain: 'Environment variables and command-line arguments override configuration files inside the jar.' },
        { q: 'What is the biggest benefit of <code>@ConfigurationProperties</code> + <code>@Validated</code>?', options: ['It runs faster', 'Bad configuration is detected at startup and values have clear types', 'No YAML file is needed', 'It is only for the dev profile'], answer: 1, explain: 'Fail fast: the application does not start if the configuration violates a constraint.' },
        { q: 'What is the right way to provide the database password to the application?', options: ['Write it straight into application.yml and commit', 'A placeholder in the yml, with the real value supplied via an environment variable/secret store', 'Write it in the Java code', 'Send it in a query string'], answer: 1, explain: 'Secrets do not go into the source repository; supply them from the deployment environment.' },
      ],
    },

    /* ───────────────────────── LESSON 33 ───────────────────────── */
    33: {
      time: '130 min', level: 'Intermediate',
      goals: [
        'Understand how a request is processed in Spring MVC (DispatcherServlet, message converters)',
        'Write REST controllers: mapping, path/query/body, ResponseEntity, status codes',
        'Use records as DTOs and Jakarta Validation to check incoming data',
        'Organize Controller → Service → Repository with the right responsibilities',
      ],
      blocks: [
        h('1. Where does a request travel?'),
        code(J`
HTTP request
   │
   ▼
Tomcat (embedded) ─► Filter chain (logging, security, CORS…)
   │
   ▼
DispatcherServlet                       ← the "front door" of Spring MVC
   │  1. HandlerMapping: GET /api/items/42 → ItemController.get(String id)
   │  2. Resolve arguments: @PathVariable, @RequestParam, @RequestBody (JSON → record via HttpMessageConverter + Jackson)
   │  3. Check @Valid
   ▼
Controller method ─► Service ─► Repository
   │
   ▼  4. Return value → HttpMessageConverter (record → JSON)
HTTP response            (errors: ExceptionHandler → ProblemDetail, lesson 34)
`, { lang: 'text' }),

        h('2. Your first REST controller'),
        p('<code>@RestController</code> = <code>@Controller</code> + <code>@ResponseBody</code>: the return value is written directly to the body (JSON) instead of looking up a view.'),
        code(J`
public record ItemResponse(String id, String title, String author, boolean available) { }

public record CreateItemRequest(
        @NotBlank @Size(max = 200) String title,
        @NotBlank @Size(max = 100) String author,
        @Min(1) @Max(90) int loanDays) { }

public record PageResponse<T>(List<T> items, int page, int size, long totalItems) { }
`, { title: 'DTOs (records)' }),
        code(J`
@RestController
@RequestMapping("/api/items")
class ItemController {

    private final ItemService service;

    ItemController(ItemService service) { this.service = service; }

    @GetMapping
    PageResponse<ItemResponse> list(@RequestParam(defaultValue = "") String query,
                                    @RequestParam(defaultValue = "0")  @Min(0) int page,
                                    @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.search(query, page, size);
    }

    @GetMapping("/{id}")
    ItemResponse get(@PathVariable String id) {
        return service.get(id);                               // throws ItemNotFoundException → 404 (lesson 34)
    }

    @PostMapping
    ResponseEntity<ItemResponse> create(@Valid @RequestBody CreateItemRequest request,
                                        UriComponentsBuilder uri) {
        ItemResponse created = service.create(request);
        URI location = uri.path("/api/items/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);      // 201 + Location header
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)                          // 204
    void delete(@PathVariable String id) {
        service.delete(id);
    }
}
`, { title: 'ItemController.java' }),
        table(['Annotation', 'Reads data from'], [
          ['<code>@PathVariable</code>', 'A part of the path: <code>/items/{id}</code>'],
          ['<code>@RequestParam</code>', 'Query string: <code>?page=2</code> (or form data)'],
          ['<code>@RequestBody</code>', 'The body, usually JSON → object'],
          ['<code>@RequestHeader</code>', 'A header: <code>@RequestHeader("X-Request-Id")</code>'],
          ['<code>@GetMapping</code>, <code>@PostMapping</code>, <code>@PutMapping</code>, <code>@PatchMapping</code>, <code>@DeleteMapping</code>', 'Bind method + path (matches the table in lesson 27)'],
        ]),
        tip('Returning a <code>record</code> directly is the most concise option for the 200 case. Use <code>ResponseEntity</code> when you need control over status/headers (201 + Location, 204, ETag). Defaults: a successful GET = 200, and a method returning <code>void</code> = 200 (add <code>@ResponseStatus</code> if you want 204).'),
        warn('A controller is a <strong>thin layer</strong>: it only translates HTTP ⇄ service calls. Do not put business logic, database access, or transactions here. Do not return internal entities/models; use dedicated DTOs so the API structure and the data structure can change independently.'),

        h('3. Validation (Jakarta Validation)'),
        p('Add <code>spring-boot-starter-validation</code>. Place constraints directly on the DTO with annotations; <code>@Valid</code> on a parameter triggers the check before the method is entered.'),
        table(['Annotation', 'Meaning'], [
          ['<code>@NotNull</code>, <code>@NotBlank</code>, <code>@NotEmpty</code>', 'Not null / not empty and not all whitespace (String) / collection not empty'],
          ['<code>@Size(min, max)</code>', 'String length or collection size'],
          ['<code>@Min</code>, <code>@Max</code>, <code>@Positive</code>, <code>@PositiveOrZero</code>', 'Numeric bounds'],
          ['<code>@Email</code>, <code>@Pattern(regexp)</code>', 'Format'],
          ['<code>@Past</code>, <code>@Future</code>', 'Dates and times'],
          ['<code>@Valid</code>', 'Recursively validate nested objects'],
        ]),
        code(J`
public record RegisterMemberRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Email String email,
        @Valid @NotNull Address address) { }

public record Address(@NotBlank String street, @Pattern(regexp = "\\d{5,6}") String postalCode) { }
`),
        code(J`
// Constraints on single parameters (@RequestParam, @PathVariable): Spring 6.1+ validates them out of the box,
// no @Validated needed on the class; a violation throws HandlerMethodValidationException (handled in lesson 34).
@GetMapping
PageResponse<ItemResponse> list(@RequestParam @Size(min = 2, max = 50) String query) { … }
`),
        note('Validation at the boundary (DTO) only checks <strong>form</strong> (length, format, value range). Business rules ("the member has already borrowed 3 items") belong in the service and are expressed with business exceptions. Final integrity is still guarded by database constraints (lesson 26).'),

        h('4. Service and Repository'),
        code(J`
interface ItemRepository {
    Optional<Item> findById(String id);
    List<Item> search(String query, int offset, int limit);
    long count(String query);
    Item save(Item item);
    void deleteById(String id);
}

@Repository
class InMemoryItemRepository implements ItemRepository {
    private final Map<String, Item> store = new ConcurrentHashMap<>();
    // … implementation; phase 5 will replace it with Spring Data JPA without changing the controller/service
}

@Service
class ItemService {
    private final ItemRepository repo;
    ItemService(ItemRepository repo) { this.repo = repo; }

    ItemResponse get(String id) {
        return repo.findById(id).map(this::toResponse)
                   .orElseThrow(() -> new ItemNotFoundException(id));
    }

    ItemResponse create(CreateItemRequest req) {
        Item item = new Item(UUID.randomUUID().toString(), req.title(), req.author(), req.loanDays());
        return toResponse(repo.save(item));
    }

    private ItemResponse toResponse(Item i) { return new ItemResponse(i.id(), i.title(), i.author(), i.available()); }
}
`, { title: 'Layering' }),
        table(['Layer', 'Responsibility', 'Must not do'], [
          ['Controller', 'HTTP: read the request, validate, call the service, return status/body', 'Business logic, database access'],
          ['Service', 'Business rules, orchestration, transactions', 'Know about HTTP (<code>HttpServletRequest</code>, status codes)'],
          ['Repository', 'Store/read data', 'Contain business rules'],
        ]),

        h('5. Try it and verify'),
        code(J`
curl -i -X POST http://localhost:8080/api/items \
     -H "Content-Type: application/json" \
     -d '{"title":"Clean Code","author":"Robert Martin","loanDays":14}'
# HTTP/1.1 201
# Location: http://localhost:8080/api/items/3f2a…
# {"id":"3f2a…","title":"Clean Code","author":"Robert Martin","available":true}

curl -i -X POST http://localhost:8080/api/items -H "Content-Type: application/json" -d '{"title":"","loanDays":500}'
# HTTP/1.1 400   (the data violates constraints; in lesson 34 you will standardize the error body)
`, { lang: 'bash' }),
        tip('Documenting with OpenAPI: the community library <code>springdoc-openapi</code> generates <code>openapi.json</code> and a Swagger UI from your controllers. Check which version is compatible with Boot 4 before using it.'),
      ],
      summary: [
        '<code>@RestController</code> + mappings + <code>@PathVariable/@RequestParam/@RequestBody</code>; Jackson converts JSON ⇄ records automatically.',
        '<code>ResponseEntity.created(location)</code> for POST; <code>@ResponseStatus(NO_CONTENT)</code> for DELETE.',
        'Dedicated DTOs + Jakarta Validation (<code>@Valid</code>) at the boundary; business rules in the service.',
        'Layering Controller → Service → Repository; keep controllers thin.',
      ],
      exercises: [
        { title: 'CRUD for Item', desc: 'Complete <code>ItemController</code>/<code>ItemService</code>/<code>InMemoryItemRepository</code> with a full GET list (pagination, <code>query</code>), GET detail, POST, PUT, DELETE. Use the correct status codes per lesson 27.', hint: 'Pagination: <code>offset = page * size</code>, and compute the total count separately.' },
        { title: 'Complete validation', desc: 'Write <code>RegisterMemberRequest</code> with a valid email, a required name, and a nested address. Try sending bad data and observe the default response.', hint: 'Put <code>@Valid</code> on nested fields too.' },
        { title: 'Borrow/return endpoints', desc: 'Add <code>POST /api/loans</code> (201 + Location) and <code>POST /api/loans/{id}/return</code>. Use an injected <code>Clock</code> to compute the due date and the fine from <code>LibraryProperties</code>.', hint: 'Inject <code>Clock</code> and <code>LibraryProperties</code> into <code>LoanService</code> right away.' },
        { title: 'Do not leak the internal model', desc: 'Add a sensitive field (for example <code>internalNotes</code>) to <code>Item</code>. Prove that, thanks to the DTO, it does not appear in the response. Then do it wrong by returning <code>Item</code> directly and observe.', hint: 'This is why entities should not go straight out through the API.' },
      ],
      quiz: [
        { q: 'Why should a create <code>POST</code> return <code>201 Created</code> with a <code>Location</code> header?', options: ['Spring requires it', 'It tells the client where the new resource lives, matching HTTP semantics', 'It runs faster', 'To avoid validation'], answer: 1, explain: '201 + Location is the standard convention: the client can GET the resource that was just created.' },
        { q: 'At which layer do <code>@NotBlank</code>/<code>@Email</code> validations belong?', options: ['Only in the database', 'At the boundary (DTO/controller) for form checks; business rules live in the service', 'Only in the repository', 'They are not needed'], answer: 1, explain: 'Check form early at the boundary; business rules and database constraints are separate lines of defense.' },
        { q: 'Why should you not return internal entities/models directly from a controller?', options: ['Because Jackson cannot read them', 'Because it exposes structure/sensitive fields and tightly couples the API to the data model', 'Because records are banned', 'Because it is slow'], answer: 1, explain: 'DTOs separate the API contract from the internal model and control exactly what is published.' },
      ],
    },

  });
})();

(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 54 ───────────────────────── */
    54: {
      time: '110 min', level: 'Advanced',
      goals: [
        'Choose correctly between polling, Server-Sent Events (SSE) and WebSocket for each problem',
        'Write an SSE endpoint with SseEmitter, managing the connection lifecycle, timeouts and heartbeats',
        'Set up WebSocket with WebSocketHandler and understand STOMP/brokers at a basic level',
        'Handle authentication, scaling to multiple instances, and the pitfalls of holding long-lived connections',
      ],
      blocks: [
        h('1. When the server needs to "push" data to the client'),
        p('Traditional HTTP is request–response: the client asks, the server answers. But a librarian wants to see a new loan <em>immediately</em>, without clicking refresh. There are three approaches:'),
        table(['Approach', 'Mechanism', 'Direction', 'Use when'], [
          ['<strong>Polling</strong>', 'The client calls repeatedly every N seconds', 'Client → server', 'Simple; updates need not be instant; few clients'],
          ['<strong>SSE</strong> (Server-Sent Events)', 'One long-lived HTTP connection; the server writes each event (<code>text/event-stream</code>)', '<strong>One-way</strong> server → client', 'Notifications, event streams, progress, live dashboards'],
          ['<strong>WebSocket</strong>', 'Upgrades the HTTP connection to a two-way channel', '<strong>Two-way</strong>', 'Chat, games, collaboration, high-frequency data in both directions'],
        ]),
        tip('Most "live update" needs are only <strong>one-way</strong>, so SSE is much simpler: it is plain HTTP, reconnects automatically, passes through proxies/CDNs more easily, and uses the browser\'s built-in <code>EventSource</code>. Choose WebSocket only when the client also sends data frequently.'),

        h('2. SSE with SseEmitter'),
        code(J`
@RestController
class EventsController {

    private final LiveFeed feed;
    EventsController(LiveFeed feed) { this.feed = feed; }

    @GetMapping(path = "/api/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    SseEmitter subscribe() {
        return feed.register();
    }
}

@Component
class LiveFeed {

    private final Set<SseEmitter> emitters = ConcurrentHashMap.newKeySet();

    SseEmitter register() {
        var emitter = new SseEmitter(0L);                    // 0 = no timeout on the Spring side (use a heartbeat, see below)
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(e -> emitters.remove(emitter));
        return emitter;
    }

    void publish(String eventName, Object data) {
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().name(eventName).id(UUID.randomUUID().toString()).data(data));
            } catch (IOException | IllegalStateException ex) {
                emitters.remove(emitter);                    // client disconnected: clean up
            }
        }
    }

    @Scheduled(fixedRate = 15_000)                           // heartbeat keeps the connection alive through proxies
    void heartbeat() {
        for (SseEmitter emitter : emitters) {
            try { emitter.send(SseEmitter.event().comment("keep-alive")); }
            catch (IOException | IllegalStateException ex) { emitters.remove(emitter); }
        }
    }
}

// Publish the event after the transaction commits (lesson 41)
@Component
class LoanFeedListener {
    private final LiveFeed feed;
    LoanFeedListener(LiveFeed feed) { this.feed = feed; }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void on(LoanCreated event) { feed.publish("loan-created", event); }
}
`, { title: 'SSE: event source and subscription' }),
        code(J`
// Browser side
const source = new EventSource("/api/events");
source.addEventListener("loan-created", (e) => console.log(JSON.parse(e.data)));
source.onerror = () => console.log("connection lost, the browser will reconnect automatically");
`, { lang: 'bash', title: 'JavaScript (EventSource)' }),
        ul([
          '<strong>Lifecycle:</strong> always register <code>onCompletion/onTimeout/onError</code> to remove the emitter from the list; otherwise you leak memory and keep sending to dead connections.',
          '<strong>Heartbeat:</strong> proxies/load balancers often cut silent connections after 30–60 seconds. Send a periodic comment (<code>: keep-alive</code>) to keep the connection open.',
          '<strong>Ordered reconnection:</strong> the browser automatically sends a <code>Last-Event-ID</code> header when reconnecting; if you must not lose events, store recent events (with an <code>id</code>) and replay from that id.',
          '<strong>Thread blocking:</strong> each SSE connection holds a long-lived thread/emitter. With regular MVC, thousands of connections require careful configuration; virtual threads (lesson 58) or WebFlux (<code>Flux&lt;ServerSentEvent&gt;</code>, lesson 53) ease the problem.',
          '<strong>Authentication:</strong> the browser\'s <code>EventSource</code> <em>does not let you set</em> the <code>Authorization</code> header. Use a session cookie (mind CSRF/CORS, lesson 49), a <code>fetch</code>-based library that can send a Bearer token, or issue a short-lived single-use token in the query string (beware of it leaking into logs).',
          '<strong>Per-event authorization:</strong> publish only to those allowed to see the event (for example, a member only receives their own events): store the <code>sub</code> together with the emitter.',
        ]),
        note('With <code>SseEmitter</code>, the framework handles the connection asynchronously so the servlet thread is not held while waiting; but you still have to manage the number of emitters and writes from multiple threads yourself (<code>send</code> is not safe to call concurrently on the same emitter: synchronize or use a per-emitter queue).'),

        h('3. WebSocket'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-websocket</artifactId>
</dependency>
`, { lang: 'xml' }),
        code(J`
GET /chat HTTP/1.1
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: …
Origin: https://library.example.com

HTTP/1.1 101 Switching Protocols          ← from here on it is a two-way channel over the same TCP connection
`, { lang: 'text', title: 'WebSocket handshake' }),
        code(J`
public class ChatHandler extends TextWebSocketHandler {

    private final Set<WebSocketSession> sessions = ConcurrentHashMap.newKeySet();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) { sessions.add(session); }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws IOException {
        for (WebSocketSession s : sessions) {
            if (s.isOpen()) {
                synchronized (s) { s.sendMessage(new TextMessage(message.getPayload())); }       // sendMessage is not thread-safe
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) { sessions.remove(session); }
}

@Configuration
@EnableWebSocket
class WebSocketConfig implements WebSocketConfigurer {

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(new ChatHandler(), "/ws/chat")
                .setAllowedOrigins("https://library.example.com");        // CONTROL the origin: WebSocket does not follow normal CORS
    }
}
`, { title: 'Plain WebSocket' }),
        warn('<strong>WebSocket is not subject to CORS</strong> the way regular HTTP requests are: the browser lets any page open a connection to your server. If you use cookie authentication, an attacker can open a connection from a malicious page (<em>Cross-Site WebSocket Hijacking</em>). <strong>Always check the <code>Origin</code></strong> (<code>setAllowedOrigins</code> with a specific list) and authenticate the user during the handshake.'),
        h3('STOMP: a messaging protocol over WebSocket'),
        p('Plain WebSocket only carries bytes/text: you define everything yourself. <strong>STOMP</strong> is a simple messaging protocol that runs on top, giving you the concept of <em>destinations</em>, subscribing (<code>SUBSCRIBE</code>), sending (<code>SEND</code>) and a built-in <em>message broker</em> to broadcast messages to many subscribers:'),
        code(J`
@Configuration
@EnableWebSocketMessageBroker
class StompConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic");                      // in-memory broker (single instance)
        registry.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws").setAllowedOrigins("https://library.example.com");
    }
}

@Controller
class ChatController {
    @MessageMapping("/chat")                                        // the client sends to /app/chat
    @SendTo("/topic/messages")                                      // broadcast to everyone subscribed to /topic/messages
    ChatMessage handle(ChatMessage message, Principal principal) {
        return new ChatMessage(principal.getName(), message.text());
    }
}
`),
        note('The full details of STOMP (external brokers such as RabbitMQ, messages to individual users with <code>SimpMessagingTemplate.convertAndSendToUser</code>, security with Spring Security) are in the "STOMP" section of the Spring Framework WebSocket documentation; check the Spring 7 documentation when applying them.'),

        h('4. Scaling and operations'),
        table(['Problem', 'Explanation', 'Approach'], [
          ['<strong>Multiple instances</strong>', 'A client\'s connection lives on <em>one</em> instance; if the event happens on another instance, the client never receives it', 'Route events through a <strong>shared broker</strong> (Redis Pub/Sub, Kafka, RabbitMQ) so every instance receives them and pushes to the clients connected to it'],
          ['<strong>Load balancing</strong>', 'Long-lived connections; WebSocket needs protocol upgrade support', 'Configure the proxy to allow <code>Upgrade</code>, raise the idle timeout; use sticky sessions for the in-memory STOMP broker'],
          ['<strong>New deployments</strong>', 'Shutting down the old instance drops every connection', 'Clients must <strong>reconnect on their own</strong> with backoff + jitter (lesson 52); avoid a "thundering herd" reconnecting all at once'],
          ['<strong>Resources</strong>', 'Each connection costs memory and file descriptors', 'Measure, cap the number of connections, close idle connections'],
          ['<strong>Large / slow messages</strong>', 'Slow clients make the send queue balloon', 'Limit the size, set <code>sendTimeLimit</code>/<code>sendBufferSizeLimit</code>, disconnect clients that are too slow'],
        ]),
        code(J`
Instance A ◄─── client 1                       Redis Pub/Sub (or Kafka/RabbitMQ)
Instance B ◄─── client 2        event happens on A ──► publish "loan-created" ──► both A and B receive it
                                                       → A sends to client 1, B sends to client 2
`, { lang: 'text' }),
        tip('Put the <strong>event-publishing logic after commit</strong> (<code>@TransactionalEventListener(AFTER_COMMIT)</code>) and treat SSE/WebSocket as a <em>delivery</em> channel that can lose messages: the client must always have a way to recover the correct state (call the API to fetch the current data on reconnect). Do not treat pushed events as the source of truth.'),
      ],
      summary: [
        'Polling is simple; SSE is one-way over HTTP (should be the default); WebSocket is two-way when you truly need it.',
        '<code>SseEmitter</code>: manage the list and clean up emitters, heartbeat, <code>id</code> for reconnecting; <code>EventSource</code> cannot send an Authorization header.',
        'WebSocket: check the <code>Origin</code> and authenticate at the handshake; STOMP adds destinations and a broker.',
        'Multiple instances need a shared broker; clients must reconnect on their own and recover state.',
      ],
      exercises: [
        { title: 'Librarian dashboard (SSE)', desc: 'Add <code>GET /api/events</code> that publishes <code>loan-created</code> and <code>loan-returned</code> events after commit. Build an HTML page that uses <code>EventSource</code> to display them live. Open two tabs and check that both receive the events.', hint: 'You need CORS if the HTML page is served from a different port (lesson 49).' },
        { title: 'Heartbeat and cleanup', desc: 'Turn off the heartbeat and watch the connection get cut by a proxy (use a local proxy with a short timeout); turn it back on. Close the browser tab and confirm the emitter is removed from the list (log the size).', hint: 'Use <code>onCompletion</code>/<code>onError</code> to log.' },
        { title: 'WebSocket chat with origin control', desc: 'Build a plain <code>ChatHandler</code> that only allows your own origin. From a page on a different origin, try to connect and observe the rejection (HTTP 403 at the handshake).', hint: '<code>setAllowedOrigins(...)</code>; try it with <code>wscat</code> or an HTML page.' },
        { title: 'Two instances', desc: 'Run two instances of the API (ports 8080 and 8081) sharing the same Redis. Use Redis Pub/Sub so that when a loan is created on instance A, a client listening to SSE on instance B still receives the event.', hint: '<code>StringRedisTemplate.convertAndSend</code> + <code>RedisMessageListenerContainer</code>.' },
      ],
      quiz: [
        { q: 'When should you choose SSE over WebSocket?', options: ['When you need high-frequency two-way communication', 'When you only need the server to push data one-way to the client', 'When using HTTP/3', 'Never'], answer: 1, explain: 'SSE is simpler: plain HTTP, automatic reconnection, passes through proxies more easily.' },
        { q: 'Why is a heartbeat needed on an SSE connection?', options: ['To compress data', 'Proxies/load balancers often cut silent connections after a while', 'To authenticate', 'To enable CORS'], answer: 1, explain: 'A periodic comment keeps the connection alive.' },
        { q: 'What is the risk of a cookie-authenticated WebSocket that does not check the Origin?', options: ['Slowness', 'A malicious page on another origin can open a connection on behalf of the user (Cross-Site WebSocket Hijacking)', 'There is no risk', 'A compile error'], answer: 1, explain: 'WebSocket is not blocked by CORS: you must check the Origin yourself.' },
        { q: 'You have two API instances; the event happens on instance A but the client is connected to B. What is the solution?', options: ['It cannot be done', 'Use a shared broker (Redis Pub/Sub, Kafka, RabbitMQ) so every instance receives the event', 'Run only one instance forever', 'Use 1-millisecond polling'], answer: 1, explain: 'Each instance pushes to the clients connected to it.' },
      ],
    },

    /* ───────────────────────── LESSON 55 ───────────────────────── */
    55: {
      time: '150 min', level: 'Advanced',
      goals: [
        'Understand why to use messaging (decoupling, asynchrony, fault tolerance) and its trade-offs',
        'Distinguish Kafka (distributed log) from RabbitMQ (queue broker) to choose correctly',
        'Send and receive messages with KafkaTemplate/@KafkaListener and RabbitTemplate/@RabbitListener in Spring Boot 4',
        'Handle failures: retry, dead-letter, idempotent consumers; understand at-least-once',
        'Test with Testcontainers',
      ],
      blocks: [
        h('1. Why messaging?'),
        p('A synchronous HTTP call (lesson 51) forces the caller to <em>wait</em> and <em>depend</em> on the receiver being alive. <strong>Messaging</strong> puts a <strong>broker</strong> in the middle: the sender writes the message to the broker and moves on; the receiver picks up the message when it is ready.'),
        code(J`
Synchronous:   LoanService ──HTTP──► NotificationService         (if notification is slow/down → borrowing a book is also slow/down)

Asynchronous: LoanService ──► [BROKER: topic loan-events] ──► NotificationService
                                                         ├─► AnalyticsService      (adding a new listener needs no change to LoanService)
                                                         └─► SearchIndexer
`, { lang: 'text' }),
        table(['Benefit', 'Cost'], [
          ['<strong>Decoupling</strong>: the sender need not know who receives, and the receiver need not be alive at the same time', 'One more system to operate, monitor and secure'],
          ['<strong>Peak smoothing</strong>: the broker acts as a buffer', '<strong>Eventual consistency</strong>: data at the receiver lags slightly'],
          ['<strong>Fault tolerance</strong>: if the receiver fails, the message stays there waiting to be reprocessed', 'Harder debugging: the processing flow spans multiple services and points in time'],
          ['<strong>Scalability</strong>: add consumers to process in parallel', 'You must handle <em>duplicate messages</em> and <em>ordering</em> (section 5)'],
        ]),

        h('2. Kafka or RabbitMQ?'),
        table(['', 'Apache Kafka', 'RabbitMQ'], [
          ['Model', '<strong>Immutable distributed log</strong> split into partitions; consumers keep their own position (offset)', '<strong>Queue</strong>: the broker pushes messages to consumers and deletes them once acknowledged (ack)'],
          ['Message retention', 'Kept by time/size; <strong>can be re-read</strong> (replay)', 'Deleted once processed'],
          ['Ordering', 'Guaranteed <em>within a partition</em> (use a key so the same key goes to the same partition)', 'Per queue (order is lost with multiple consumers/retries)'],
          ['Throughput', 'Very high (hundreds of thousands of messages/second)', 'High, lower than Kafka'],
          ['Routing', 'Simple: topic + partition', '<strong>Rich</strong>: exchanges (direct, topic, fanout, headers), bindings'],
          ['Best for', 'Event streams, event sourcing, analytics, data integration', 'Work queues, async RPC, complex routing, low per-message latency'],
        ]),
        tip('Quick rule: <strong>"an event has happened, whoever cares can read it (and can re-read it)" → Kafka</strong>; <strong>"a job to be done, hand it to one worker and delete it when finished" → RabbitMQ</strong>. For a small team that only needs a few simple background tasks, sometimes a <code>jobs</code> table in PostgreSQL + <code>FOR UPDATE SKIP LOCKED</code> is enough.'),

        h('3. Kafka with Spring Boot'),
        code(J`
docker run -d --name kafka -p 9092:9092 apache/kafka:latest          # single-node broker, KRaft mode, for development
`, { lang: 'bash' }),
        code(J`
spring:
  kafka:
    bootstrap-servers: localhost:9092
    consumer:
      group-id: library-notifications                  # consumers in the same group share the partitions
      auto-offset-reset: earliest                      # a new group reads from the beginning (property name: check Boot's appendix)
    producer:
      acks: all                                        # wait for all replicas to acknowledge (more durable)
      properties:
        enable.idempotence: true                       # the producer does not create duplicate messages when it retries on its own
`, { lang: 'yaml' }),
        note('Confirm the name of the Kafka starter (<code>spring-boot-starter-kafka</code>) and the full list of <code>spring.kafka.*</code> properties (<code>auto-offset-reset</code>, <code>acks</code>, serializers…) on Spring Initializr and in the "Common Application Properties" appendix of Boot 4.2: the Boot documentation stresses that properties without a client type (<code>producer</code>, <code>consumer</code>, <code>admin</code>) are common properties. To pass arbitrary properties, you can use <code>spring.kafka.properties[...]</code>, <code>spring.kafka.producer.properties[...]</code>, <code>spring.kafka.consumer.properties[...]</code>.'),
        h3('Sending messages'),
        code(J`
public record LoanEvent(String type, String loanId, String memberId, Instant at) { }

@Component
class LoanEventPublisher {
    private final KafkaTemplate<String, LoanEvent> kafka;
    LoanEventPublisher(KafkaTemplate<String, LoanEvent> kafka) { this.kafka = kafka; }

    void publish(LoanEvent event) {
        kafka.send("loan-events", event.memberId(), event)            // key = memberId: all events of one member go to the same partition → order is preserved
             .whenComplete((result, ex) -> {                           // CompletableFuture<SendResult>
                 if (ex != null) log.error("Failed to send event {}", event, ex);
                 else log.debug("Sent to partition {} offset {}", result.getRecordMetadata().partition(), result.getRecordMetadata().offset());
             });
    }
}

@Bean
NewTopic loanEventsTopic() {                                           // creates the topic at startup if it does not exist
    return TopicBuilder.name("loan-events").partitions(3).replicas(1).build();
}
`),
        warn('<code>kafka.send(...)</code> is <strong>asynchronous</strong>: it returns a <code>CompletableFuture</code>. If you ignore the result, send failures are swallowed. Always handle errors (or use <code>.get(timeout)</code> when you need it synchronous). More importantly: <strong>sending a message and writing to the database are not in the same transaction</strong>: see the outbox in lesson 74.'),
        h3('Receiving messages'),
        code(J`
spring:
  kafka:
    consumer:
      value-deserializer: org.springframework.kafka.support.serializer.JacksonJsonDeserializer      # Jackson 3
      properties:
        spring.json.value.default.type: com.example.notification.LoanEvent
        spring.json.trusted.packages: com.example.notification                                     # ONLY trust your own package
    producer:
      value-serializer: org.springframework.kafka.support.serializer.JacksonJsonSerializer
      properties:
        spring.json.add.type.headers: false                                                         # do not embed the Java class name in the message
`, { lang: 'yaml', title: 'JSON with Jackson 3' }),
        code(J`
@Component
class LoanNotificationListener {

    @KafkaListener(topics = "loan-events", groupId = "library-notifications", concurrency = "3")
    void on(LoanEvent event) {                                          // one message at a time; throwing a RuntimeException → error handling (section 5)
        notifications.sendFor(event);
    }

    @KafkaListener(topics = "loan-events", groupId = "library-analytics", ackMode = "MANUAL")
    void onManual(LoanEvent event, Acknowledgment ack) {                // acknowledge yourself when processing is done
        analytics.record(event);
        ack.acknowledge();
    }
}
`),
        warn('<strong>Only trust your own package:</strong> <code>spring.json.trusted.packages</code> restricts which Java classes the JSON deserializer is allowed to instantiate. Setting <code>*</code> or trusting every class can lead to deserialization vulnerabilities (lesson 36). The Jackson 3 JSON serializer classes are named <code>JacksonJsonSerializer</code>/<code>JacksonJsonDeserializer</code> (Spring Kafka 4); older articles use <code>JsonSerializer</code> (Jackson 2).'),
        ul([
          '<strong>Consumer group:</strong> consumers with the same <code>group-id</code> <em>share</em> the partitions (each partition goes to one consumer in the group); different groups <em>each receive a full copy</em>. The maximum useful number of consumers in a group equals the number of partitions.',
          '<strong><code>concurrency = "3"</code></strong> runs 3 listener threads in the same application, each taking some of the partitions.',
          '<strong>Offset</strong>: the position already read; by default Spring commits automatically after the listener finishes (<code>AckMode.BATCH</code>); <code>ackMode = "MANUAL"</code> gives fine-grained control.',
        ]),

        h('4. RabbitMQ with Spring Boot'),
        code(J`
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management           # management UI: http://localhost:15672 (guest/guest)
`, { lang: 'bash' }),
        note('Spring Boot 4.2 has <strong>three</strong> starters: <code>spring-boot-starter-rabbitmq</code> (classic AMQP 0.9.1, the most complete feature set, includes Streams: used for <code>RabbitTemplate</code>/<code>@RabbitListener</code> in this lesson), <code>spring-boot-starter-amqp-rabbitmq</code> (RabbitMQ over AMQP 1.0) and <code>spring-boot-starter-amqp</code> (generic, broker-neutral AMQP 1.0). <strong>Note:</strong> previously <code>spring-boot-starter-amqp</code> was the RabbitMQ starter; in the new version that name means something different, so pick the right starter.'),
        code(J`
spring:
  rabbitmq:
    host: localhost
    port: 5672
    username: guest
    password: guest                       # for learning only; in production use a dedicated account + a password from an environment variable
`, { lang: 'yaml' }),
        code(J`
@Configuration
class RabbitConfig {

    static final String EXCHANGE = "loan.events";
    static final String QUEUE = "notifications.loan";
    static final String DLQ = "notifications.loan.dlq";

    @Bean TopicExchange loanExchange() { return new TopicExchange(EXCHANGE); }

    @Bean Queue notificationQueue() {
        return QueueBuilder.durable(QUEUE)
                .deadLetterExchange("")                         // rejected messages → moved to the DLQ queue
                .deadLetterRoutingKey(DLQ)
                .build();
    }

    @Bean Queue deadLetterQueue() { return QueueBuilder.durable(DLQ).build(); }

    @Bean Binding binding(Queue notificationQueue, TopicExchange loanExchange) {
        return BindingBuilder.bind(notificationQueue).to(loanExchange).with("loan.*");     // receives loan.created, loan.returned…
    }

    @Bean MessageConverter jsonConverter() { return new JacksonJsonMessageConverter(); }  // JSON via Jackson 3 (instead of the Serializable-based SimpleMessageConverter)
}

@Component
class LoanEventSender {
    private final RabbitTemplate rabbit;
    LoanEventSender(RabbitTemplate rabbit) { this.rabbit = rabbit; }

    void send(LoanEvent event) { rabbit.convertAndSend(RabbitConfig.EXCHANGE, "loan." + event.type(), event); }
}

@Component
class LoanQueueListener {
    @RabbitListener(queues = RabbitConfig.QUEUE)
    void on(LoanEvent event) {                                  // throwing an exception → message rejected → DLQ (after retries if enabled)
        notifications.sendFor(event);
    }
}
`),
        ul([
          '<strong>Exchange → binding → queue:</strong> the sender sends to an <em>exchange</em> with a <em>routing key</em>; the binding decides which queue receives it. For example, a <code>TopicExchange</code> with the pattern <code>loan.*</code>.',
          '<strong>Durable</strong> queues + <strong>persistent</strong> messages survive a broker restart.',
          'By default, on a listener error the message is rejected and <em>either dropped or moved to a dead-letter exchange</em> if one is configured; <strong>retry is off by default</strong>. Configure listener retry through the <code>spring.rabbitmq.listener.simple.retry.*</code> properties (check the names in the appendix) or use your own mechanism.',
          'Use a JSON converter (<code>JacksonJsonMessageConverter</code>): by default Java messages are serialized with Java serialization, which is less safe and hard to read/integrate with other systems.',
        ]),

        h('5. Reliability: at-least-once and idempotent consumers'),
        table(['Semantics', 'Meaning', 'In practice'], [
          ['<strong>At-most-once</strong>', 'At most once: messages can be <em>lost</em>', 'Ack before processing; rarely acceptable'],
          ['<strong>At-least-once</strong>', 'At least once: nothing is lost but messages can be <em>duplicated</em>', '<strong>The practical default</strong> of most systems'],
          ['<strong>Exactly-once</strong>', 'Exactly once', 'Only achievable in a narrow scope (for example Kafka transactions); outside that scope it is <em>at-least-once + idempotent processing</em>'],
        ]),
        warn('Assume <strong>every message can arrive multiple times</strong>: a consumer dies midway after processing but before acknowledging, a rebalance, a producer retry… If the "send confirmation email" step runs twice, the user receives two emails; if it is "charge money", you have an incident. <strong>Consumers must be idempotent.</strong>'),
        code(J`
-- Flyway: table recording processed events
CREATE TABLE processed_events (
    event_id    UUID PRIMARY KEY,
    consumer    VARCHAR(100) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`, { lang: 'sql' }),
        code(J`
@KafkaListener(topics = "loan-events", groupId = "library-notifications")
@Transactional
void on(LoanEvent event) {
    // INSERT ... ON CONFLICT DO NOTHING: if already processed, skip (safe even when 2 consumers receive it)
    int inserted = jdbc.sql("INSERT INTO processed_events (event_id, consumer) VALUES (:id, 'notifications') ON CONFLICT DO NOTHING")
            .param("id", event.eventId()).update();
    if (inserted == 0) return;                                          // already processed
    notifications.sendFor(event);                                       // the side effect runs only once (DB write in the same transaction)
}
`),
        ul([
          'Each event carries a <strong>unique id</strong> (<code>eventId</code>) generated by the sender.',
          'The database <code>PRIMARY KEY</code> constraint (lessons 26, 41) is the last line of defense against duplicate processing.',
          'For external side effects (sending email) that cannot be folded into the transaction, use the target service\'s idempotency key (lesson 52) or consciously accept the rare duplicate.',
        ]),
        h3('Error handling, retry and dead-letter'),
        code(J`
@Bean
DefaultErrorHandler kafkaErrorHandler(KafkaTemplate<Object, Object> template) {
    var recoverer = new DeadLetterPublishingRecoverer(template);                  // default: failed message → topic <name>-dlt
    var handler = new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 2L)); // retry 2 times 1s apart, then send to the DLT
    handler.addNotRetryableExceptions(IllegalArgumentException.class);             // data error: do not retry, send to the DLT immediately
    return handler;                                                                // Boot wires it into the default container factory automatically
}
`),
        ul([
          'A <strong>poison message</strong> (one that always fails) retried forever will <em>block the whole partition</em>. A <strong>dead-letter topic/queue</strong> moves it elsewhere for investigation while the main flow keeps running.',
          'The default of <code>DefaultErrorHandler</code>: retry 9 times with no delay and then just log; some errors are not retried (broken JSON decoding/conversion). Only <code>RuntimeException</code> is handled; an <code>Error</code> kills the consumer.',
          '<strong>Non-blocking retry</strong> with <code>@RetryableTopic</code> + <code>@DltHandler</code>: failed messages are pushed to retry topics (with backoff) so they do not block the main flow; messages that run out of attempts go to the DLT, where <code>@DltHandler</code> handles them (log, alert, store).',
          '<strong>Monitor the DLQ:</strong> alert when the DLQ has messages: that is work to do by hand or to replay after fixing the bug.',
        ]),

        h('6. Testing'),
        code(J`
@TestConfiguration(proxyBeanMethods = false)
class KafkaTestConfig {
    @Bean
    @ServiceConnection                                          // Boot wires spring.kafka.bootstrap-servers to the container
    ConfluentKafkaContainer kafka() { return new ConfluentKafkaContainer("confluentinc/cp-kafka:7.8.0"); }       // tag: use the version you have verified
}

@SpringBootTest
@Import(KafkaTestConfig.class)
class LoanEventsIT {

    @Autowired LoanEventPublisher publisher;
    @Autowired NotificationRecorder recorder;                    // test double that records calls

    @Test
    void consumerProcessesEventExactlyOnceEvenWhenDuplicated() {
        var event = new LoanEvent(UUID.randomUUID(), "created", "L1", "M1", Instant.now());
        publisher.publish(event);
        publisher.publish(event);                                // simulate a duplicate message

        await().atMost(Duration.ofSeconds(10)).untilAsserted(() ->
                assertThat(recorder.sentFor("L1")).hasSize(1));     // Awaitility: wait for async work, do NOT use Thread.sleep
    }
}
`),
        ul([
          'Kafka/RabbitMQ containers via Testcontainers (<code>org.testcontainers.kafka.*</code>, <code>org.testcontainers.rabbitmq.RabbitMQContainer</code> in Testcontainers 2.x) combined with <code>@ServiceConnection</code>; or <code>@EmbeddedKafka</code> from <code>spring-kafka-test</code> for faster tests.',
          'Always use <strong>Awaitility</strong> (or an equivalent synchronization mechanism) for asynchronous tests; <code>Thread.sleep</code> makes tests slow and brittle (lesson 28).',
          'Test these scenarios: duplicate messages, broken messages (going to the DLT), a consumer that throws a transient error and then succeeds.',
          'Declare containers as a <code>@Bean</code> in a <code>@TestConfiguration(proxyBeanMethods = false)</code> (as in lesson 46) so they are shared and Spring manages their lifecycle.',
        ]),
      ],
      summary: [
        'Messaging decouples and tolerates failures, but in exchange you get eventual consistency, harder debugging and the need to handle duplicate messages.',
        'Kafka = a re-readable distributed log, ordered per partition/key; RabbitMQ = queues with rich routing.',
        'Spring Boot 4: <code>KafkaTemplate</code>/<code>@KafkaListener</code>; <code>RabbitTemplate</code>/<code>@RabbitListener</code> with <code>spring-boot-starter-rabbitmq</code>; JSON via <code>JacksonJson…</code> (Jackson 3); trust only your own package.',
        'Assume at-least-once: consumers must be idempotent (event id + DB constraint); failure → bounded retry → dead-letter.',
        'Test with Testcontainers + Awaitility; test duplicate and failing messages.',
      ],
      exercises: [
        { title: 'Basic publish / consume', desc: 'Run Kafka with Docker, create the <code>loan-events</code> topic (3 partitions), send a <code>LoanEvent</code> when a loan is created (after commit) and add a logging listener. Use <code>memberId</code> as the key and observe that the events of one member go to the same partition.', hint: 'Log <code>result.getRecordMetadata().partition()</code>.' },
        { title: 'Idempotent consumer', desc: 'Implement the <code>processed_events</code> table and the listener shown above. Send the same event twice and prove the processing happens only once. Also try killing the application midway.', hint: 'Use <code>ON CONFLICT DO NOTHING</code> and check the number of rows inserted.' },
        { title: 'Poison message and DLT', desc: 'Configure <code>DefaultErrorHandler</code> with <code>FixedBackOff(500, 2)</code> + <code>DeadLetterPublishingRecoverer</code>. Send a message that always throws an exception and confirm it appears in the <code>loan-events-dlt</code> topic after 3 attempts, while subsequent messages are still processed.', hint: 'Use the <code>kafka-console-consumer</code> tool inside the container to read the DLT.' },
        { title: 'The same job with RabbitMQ', desc: 'Set up the exchange/queue/DLQ as above, and send and receive <code>LoanEvent</code> as JSON. Make a listener throw an error and watch the message move to the DLQ in the management UI (port 15672). Compare the experience with Kafka.', hint: 'Add retry configuration for the listener if you want to retry before reaching the DLQ.' },
      ],
      quiz: [
        { q: 'Why must consumers be designed to be idempotent?', options: ['To run faster', 'Because messages can be delivered multiple times (at-least-once): crash before ack, rebalance, retry', 'Because Kafka forbids duplicate messages', 'To save memory'], answer: 1, explain: 'Duplicate processing must be harmless; usually done with an event id and a unique constraint.' },
        { q: 'What is the purpose of using key = <code>memberId</code> when sending to Kafka?', options: ['To encrypt the message', 'Events with the same key go to the same partition, so ordering is preserved for that member', 'To double the throughput', 'To create the topic automatically'], answer: 1, explain: 'Ordering is only guaranteed within a partition.' },
        { q: 'What is a dead-letter queue/topic used for?', options: ['Permanently storing every message', 'Moving messages that fail processing elsewhere for investigation without blocking the main flow', 'Speeding up consumers', 'Encrypting messages'], answer: 1, explain: 'A poison message retried forever would block the partition/queue.' },
        { q: 'Why is setting <code>spring.json.trusted.packages=*</code> dangerous?', options: ['It is slow', 'It allows deserializing into any Java class: a deserialization vulnerability risk', 'It causes a compile error', 'It has no effect'], answer: 1, explain: 'Trust only your own package.' },
      ],
    },

    /* ───────────────────────── LESSON 56 ───────────────────────── */
    56: {
      time: '130 min', level: 'Advanced',
      goals: [
        'Understand when to choose gRPC or GraphQL instead of REST',
        'Build a gRPC service in Spring Boot (proto → generated code → @GrpcService) and call it with a client/grpcurl',
        'Build a GraphQL API: schema, @QueryMapping/@MutationMapping/@SchemaMapping, @BatchMapping to prevent N+1, pagination',
        'Grasp the security and testing considerations of both',
      ],
      blocks: [
        h('1. REST, gRPC, GraphQL: which to choose?'),
        table(['', 'REST/JSON', 'gRPC', 'GraphQL'], [
          ['Contract', 'OpenAPI (optional)', '<strong>.proto</strong> required, generates code on both sides', 'Strongly typed <strong>schema</strong>'],
          ['Format', 'Text JSON', 'Binary Protobuf (small, fast)', 'JSON, the client picks the fields it needs'],
          ['Protocol', 'HTTP/1.1 or 2', 'HTTP/2 (bidirectional streams)', 'HTTP (usually a single <code>POST /graphql</code> endpoint)'],
          ['Streaming', 'Limited (SSE)', '<strong>Strong</strong>: server/client/bidirectional', 'Subscriptions (WebSocket/SSE)'],
          ['Browser', 'Direct', 'Needs gRPC-Web / a proxy', 'Direct'],
          ['Best for', 'Public APIs, simple, HTTP caching', 'Internal <strong>service ↔ service</strong>, high performance, multi-language', '<strong>Diverse clients</strong> (web, mobile) needing flexible data, avoiding over/under-fetching'],
          ['Pitfalls', 'Many endpoints, over/under-fetching', 'Hard to try by hand, hard to pass through old proxies', 'N+1, overly deep queries, hard HTTP caching, field-level authorization'],
        ]),
        tip('<strong>REST is still a good default for public APIs.</strong> Choose gRPC when many internal services communicate frequently with performance/streaming/strict-contract requirements. Choose GraphQL when different kinds of clients need different "slices" of data. Do not choose either just because it is new.'),

        h('2. gRPC'),
        p('gRPC is built on <strong>Protocol Buffers</strong>: you write the contract in a <code>.proto</code> file and a tool generates Java code for both server and client. Spring Boot supports gRPC (the <code>spring-boot-grpc-server</code> module and starter) since Boot 4.1, based on the Spring gRPC project.'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-grpc-server</artifactId>
</dependency>

<build>
  <plugins>
    <plugin>
      <groupId>io.github.ascopes</groupId>
      <artifactId>protobuf-maven-plugin</artifactId>             <!-- Boot manages the version; generates code from src/main/proto -->
    </plugin>
    <plugin>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-maven-plugin</artifactId>
    </plugin>
  </plugins>
</build>
`, { lang: 'xml' }),
        code(J`
// src/main/proto/library.proto
syntax = "proto3";

option java_package = "com.example.library.grpc.proto";
option java_multiple_files = true;

service ItemLookup {
    rpc GetItem (GetItemRequest) returns (ItemReply) {}
    rpc StreamOverdue (OverdueRequest) returns (stream OverdueLoan) {}        // server streaming
}

message GetItemRequest { string id = 1; }

message ItemReply {
    string id = 1;
    string title = 2;
    repeated string authors = 3;
    bool available = 4;
}

message OverdueRequest { int32 min_days = 1; }
message OverdueLoan { string loan_id = 1; string member = 2; int32 days_late = 3; }
`, { lang: 'text', title: 'library.proto' }),
        code(J`
@GrpcService
class ItemLookupService extends ItemLookupGrpc.ItemLookupImplBase {

    private final ItemService items;
    ItemLookupService(ItemService items) { this.items = items; }

    @Override
    public void getItem(GetItemRequest request, StreamObserver<ItemReply> responseObserver) {
        try {
            ItemResponse item = items.get(request.getId());
            responseObserver.onNext(ItemReply.newBuilder()
                    .setId(item.id()).setTitle(item.title()).addAllAuthors(item.authors()).setAvailable(item.available()).build());
            responseObserver.onCompleted();
        } catch (ItemNotFoundException ex) {
            responseObserver.onError(Status.NOT_FOUND.withDescription(ex.getMessage()).asRuntimeException());   // gRPC status code, not HTTP
        }
    }

    @Override
    public void streamOverdue(OverdueRequest request, StreamObserver<OverdueLoan> responseObserver) {
        reports.overdue(request.getMinDays()).forEach(row -> responseObserver.onNext(
                OverdueLoan.newBuilder().setLoanId(row.loanId()).setMember(row.member()).setDaysLate(row.daysLate()).build()));
        responseObserver.onCompleted();
    }
}
`, { title: 'Service implementation' }),
        ul([
          'The gRPC server listens on port <strong>9090</strong> by default (Netty). <code>@GrpcService</code> registers a <code>BindableService</code> bean (every generated <code>…ImplBase</code> class is a <code>BindableService</code>).',
          'Try it without writing a client: <code>grpcurl -d \'{"id":"…"}\' -plaintext localhost:9090 ItemLookup.GetItem</code>.',
          '<strong>gRPC status codes</strong> (<code>NOT_FOUND</code>, <code>INVALID_ARGUMENT</code>, <code>UNAUTHENTICATED</code>, <code>PERMISSION_DENIED</code>, <code>UNAVAILABLE</code>, <code>DEADLINE_EXCEEDED</code>…) replace HTTP codes; map business errors to them (you can register a <code>GrpcExceptionHandler</code> bean).',
          '<strong>Deadline</strong> is a central concept: the client sets a time limit, it <em>propagates</em> through the chain of services, and a service should stop when it is exceeded (the same idea as the overall timeout/deadline in lesson 52).',
          '<strong>Proto compatibility:</strong> only add new fields with <em>new numbers</em>; never change the number or type of a field already in use; mark removed fields <code>reserved</code>. This is the "additive only" rule from lesson 35 applied to a binary format.',
        ]),
        h3('Client'),
        code(J`
spring:
  grpc:
    client:
      channel:
        library:
          target: static://localhost:9090                  # property names (channel): check against the Spring gRPC documentation
`, { lang: 'yaml' }),
        code(J`
@SpringBootApplication(proxyBeanMethods = false)
@ImportGrpcClients(target = "library", types = ItemLookupGrpc.ItemLookupBlockingStub.class)       // registers the stub as a bean
class ReportingApplication { … }

@Service
class ItemCatalog {
    private final ItemLookupGrpc.ItemLookupBlockingStub stub;
    ItemCatalog(ItemLookupGrpc.ItemLookupBlockingStub stub) { this.stub = stub; }

    ItemReply find(String id) {
        return stub.withDeadlineAfter(2, TimeUnit.SECONDS)         // ALWAYS set a deadline
                   .getItem(GetItemRequest.newBuilder().setId(id).build());
    }
}
`),
        note('The current Spring gRPC documentation describes the server in Boot 4.2 (Spring gRPC 1.1.x); the client properties (<code>spring.grpc.client.channel.&lt;name&gt;.*</code>), the <code>@ImportGrpcClients</code> annotation, security configuration (<code>GrpcSecurity</code>, <code>@GlobalServerInterceptor</code>) and testing (<code>@AutoConfigureTestGrpcTransport</code>) should be checked directly against the Boot "gRPC" page and the Spring gRPC documentation, because the project is still new and changing.'),
        ul([
          '<strong>Security:</strong> enable TLS (mTLS between services) via an SSL bundle; authenticate with an interceptor (token in metadata, JWT) or Spring Security\'s <code>GrpcSecurity</code>; on a servlet server you can use a regular <code>SecurityFilterChain</code> (and disable CSRF for gRPC).',
          '<strong>Interceptors</strong> (<code>ServerInterceptor</code>) for logging, metrics, authentication and error mapping; register them globally with a bean + <code>@GlobalServerInterceptor</code>.',
          'Put the <code>.proto</code> in <strong>a shared module/repo</strong> that both server and client depend on: a single source of truth for the contract.',
        ]),

        h('3. GraphQL'),
        p('GraphQL lets the <strong>client decide which fields it needs</strong>, in a single call, from a graph of data. The server publishes a typed <em>schema</em>; the client sends a <em>query</em> describing exactly the shape of data it wants to receive.'),
        code(J`
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-graphql</artifactId>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-webmvc</artifactId>           <!-- HTTP transport for GraphQL: the POST /graphql endpoint -->
</dependency>
`, { lang: 'xml' }),
        code(J`
# src/main/resources/graphql/library.graphqls
type Query {
    itemById(id: ID!): Item
    items(first: Int, after: String): ItemConnection          # Connection-style pagination; the ItemConnection/ItemEdge/PageInfo types are generated automatically by Spring
}

type Mutation {
    addItem(input: AddItemInput!): Item!
}

type Item {
    id: ID!
    title: String!
    available: Boolean!
    authors: [Author!]!
}

type Author { id: ID!  name: String! }

input AddItemInput { title: String!  authorIds: [ID!]!  loanDays: Int }
`, { lang: 'text', title: 'Schema' }),
        code(J`
@Controller
class ItemGraphQlController {

    private final ItemService items;
    private final AuthorService authors;

    ItemGraphQlController(ItemService items, AuthorService authors) { this.items = items; this.authors = authors; }

    @QueryMapping                                                       // field Query.itemById (name taken from the method)
    ItemResponse itemById(@Argument String id) { return items.get(id); }

    @QueryMapping
    Window<ItemResponse> items(ScrollSubrange subrange) {               // Connection pagination built automatically from Spring Data's Window
        ScrollPosition position = subrange.position().orElse(ScrollPosition.offset());
        return items.scroll(position, subrange.count().orElse(20));
    }

    @MutationMapping
    ItemResponse addItem(@Argument @Valid AddItemInput input) { return items.create(input); }

    // Resolves the "authors" field of the Item type. CALLED MANY TIMES (once per Item) → N+1!
    // @SchemaMapping(typeName = "Item", field = "authors")
    // List<Author> authors(ItemResponse item) { return authors.forItem(item.id()); }

    @BatchMapping                                                       // batches many Items into ONE call: solves N+1
    Map<ItemResponse, List<Author>> authors(List<ItemResponse> items) {
        return authorService.forItems(items);                          // a single "WHERE item_id IN (...)" query (lesson 40)
    }
}
`, { title: 'GraphQL controller' }),
        code(J`
# Client call
query {
  itemById(id: "b001") {
    title
    authors { name }          # fetch only exactly what is needed
  }
}
`, { lang: 'text', title: 'Query' }),
        ul([
          'The schema lives in <code>src/main/resources/graphql/*.graphqls</code>; the default endpoint is <code>POST /graphql</code> (changeable via <code>spring.graphql.http.path</code>). The <strong>GraphiQL</strong> test UI is off by default; enable it with <code>spring.graphql.graphiql.enabled=true</code> (development only).',
          '<code>@QueryMapping</code> and <code>@MutationMapping</code> are shorthands for <code>@SchemaMapping</code>; <code>@Argument</code> maps arguments (requires <code>-parameters</code>, which Boot\'s Maven parent already enables); <code>@Valid</code> is supported.',
          'Whether an argument is <strong>required or has a default value</strong> is determined by the <em>schema</em> (<code>ID!</code>, <code>= "x"</code>), not by Java.',
          'Errors: <code>@GraphQlExceptionHandler</code> (in a <code>@ControllerAdvice</code>) turns an exception into a <code>GraphQLError</code> with an <code>ErrorType</code> (<code>NOT_FOUND</code>, <code>FORBIDDEN</code>…): note that GraphQL <strong>returns HTTP 200</strong> with an <code>errors</code> array in the body.',
        ]),
        warn('<strong>N+1 is the number-one pitfall of GraphQL</strong>: when a client requests <code>items { authors }</code>, the <code>authors</code> resolver runs for <em>each</em> item. Always use <code>@BatchMapping</code> (or a DataLoader) for relationship fields, and use a query-counting test (lesson 46).'),
        h3('Security and limits'),
        ul([
          '<strong>A single endpoint</strong> means you cannot authorize each operation by path: protect <code>/graphql</code> with Spring Security and put <code>@PreAuthorize</code> on the <strong>service</strong> methods (the security context is propagated to data fetchers). You can accept <code>Principal</code>/<code>@AuthenticationPrincipal</code> as controller parameters.',
          '<strong>Limit query depth/complexity</strong> to prevent huge nested queries from bringing the server down (configured through GraphQL Java instrumentation: check the documentation); set a page size limit.',
          '<strong>Disable introspection</strong> in production if the API is not public (<code>spring.graphql.schema.introspection.enabled=false</code>) and disable GraphiQL.',
          'HTTP caching is hard because requests are usually POSTs to one URL: compensate with caching at the data layer (lesson 44).',
          '<em>Field-level</em> authorization is easy to miss: every sensitive field needs to be checked (for example, a member\'s <code>email</code> field should only be visible to librarians).',
        ]),
        h3('Testing'),
        code(J`
@GraphQlTest(ItemGraphQlController.class)                               // slice test: only the GraphQL controller, no transport
class ItemGraphQlControllerTest {

    @Autowired GraphQlTester graphQlTester;
    @MockitoBean ItemService items;

    @Test
    void returnsItemTitle() {
        given(items.get("b001")).willReturn(new ItemResponse("b001", "Clean Code", List.of("Robert Martin"), true));

        graphQlTester.document("{ itemById(id: \"b001\") { title } }")
                .execute()
                .path("itemById.title").entity(String.class).isEqualTo("Clean Code");
    }
}
`),
        note('You need <code>spring-graphql-test</code> (and <code>spring-boot-graphql-test</code> for <code>@GraphQlTest</code> under Boot 4\'s modularization convention: package <code>org.springframework.boot.graphql.test.autoconfigure</code>). Spring GraphQL 2.x ships with Boot 4; compare the version of the documentation you are reading with your project\'s version.'),
      ],
      summary: [
        'REST is the default for public APIs; gRPC for internal services that need performance/streaming/strict contracts; GraphQL when clients need flexible data.',
        'gRPC: <code>.proto</code> → generated code → <code>@GrpcService</code> (port 9090); gRPC status codes, deadlines, proto compatibility; clients with deadlines.',
        'GraphQL: schema + <code>@QueryMapping</code>/<code>@MutationMapping</code>/<code>@SchemaMapping</code>; <code>@BatchMapping</code> prevents N+1; Connection pagination with <code>Window</code>.',
        'Security: TLS/mTLS and interceptors for gRPC; for GraphQL, <code>@PreAuthorize</code> at the service level, depth limits, and disabling introspection/GraphiQL in production.',
      ],
      exercises: [
        { title: 'gRPC item lookup service', desc: 'Write <code>library.proto</code> with <code>GetItem</code> and <code>StreamOverdue</code>, configure the protobuf plugin, implement <code>@GrpcService</code> and try it with <code>grpcurl</code> (both unary and streaming). Return <code>NOT_FOUND</code> when the id does not exist.', hint: 'Use <code>grpcurl -plaintext localhost:9090 list</code> with reflection enabled to see the services.' },
        { title: 'Deadline', desc: 'Make a gRPC method sleep for 3 seconds, call it from a client with <code>withDeadlineAfter(1, SECONDS)</code> and observe <code>DEADLINE_EXCEEDED</code>. Write code so the service checks <code>Context.current().isCancelled()</code> and stops early.', hint: 'Deadlines propagate: the service should respect them to avoid wasting resources.' },
        { title: 'GraphQL API for the Library', desc: 'Build the <code>Item</code>/<code>Author</code> schema, the <code>itemById</code> and <code>items</code> (Connection) queries, and the <code>addItem</code> mutation. Enable GraphiQL in the dev profile and try nested queries.', hint: 'Add <code>spring-boot-devtools</code> or set <code>spring.graphql.graphiql.enabled=true</code>.' },
        { title: 'Hunting N+1 in GraphQL', desc: 'Implement the <code>authors</code> field with <code>@SchemaMapping</code> and query 30 items with their authors: count the SQL statements. Switch to <code>@BatchMapping</code> and count again; write a query-counting test (lesson 46) to prevent regressions.', hint: 'Before: 1 + 30 queries; after: 2.' },
      ],
      quiz: [
        { q: 'When does gRPC make more sense than REST?', options: ['A public API for every browser', 'Internal communication between services that need performance, streaming and strict contracts', 'When you need simple HTTP caching', 'When there is only one client'], answer: 1, explain: 'Binary Protobuf, HTTP/2 and generated code suit service ↔ service communication.' },
        { q: 'What is the classic problem of GraphQL and how is it solved in Spring?', options: ['CORS; use @CrossOrigin', 'N+1 when resolving relationship fields; use @BatchMapping', '404 errors; use @ResponseStatus', 'Timeouts; use @Retryable'], answer: 1, explain: '@BatchMapping batches many resolutions into a single call.' },
        { q: 'What is the compatibility rule when editing a .proto file?', options: ['Freely change field numbers', 'Only add fields with new numbers; do not change the number/type of a field in use; use reserved when removing', 'You must rename the service every time', 'You may not add fields'], answer: 1, explain: 'Field numbers are the binary contract.' },
        { q: 'Why disable introspection and GraphiQL in production (for a non-public API)?', options: ['It runs faster', 'To avoid exposing the whole schema to attackers probing the API', 'It is required by the spec', 'To enable caching'], answer: 1, explain: 'It reduces the attack surface.' },
      ],
    },

  });
})();

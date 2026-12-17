(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 67 ───────────────────────── */
    67: {
      time: '180 min', level: 'Advanced',
      goals: [
        'Understand the core Kubernetes concepts: Pod, Deployment, Service, ConfigMap, Secret, Ingress, HPA',
        'Write a proper deployment manifest for the Library API: probes, resources, graceful shutdown, configuration, security',
        'Configure Spring Boot for Kubernetes: liveness/readiness, shutdown, configuration via ConfigMap/Secret, the JVM in a container',
        'Perform rolling updates, rollbacks, and manual and automatic scaling; diagnose basic problems with kubectl',
      ],
      blocks: [
        h('1. What problem does Kubernetes solve?'),
        p('Docker runs one container. A real system needs to: run <em>multiple replicas</em>, <em>restart automatically</em> on failure, <em>distribute load</em>, <em>update without downtime</em>, <em>scale with load</em>, and manage configuration and secrets. <strong>Kubernetes (K8s)</strong> is the container orchestration system that does all of this: you declare the <strong>desired state</strong> ("run 3 replicas of this image"), and K8s continuously adjusts reality to match it.'),
        table(['Concept', 'What it is'], [
          ['<strong>Pod</strong>', 'The smallest unit: one (or a few) containers running together and sharing a network. A Pod is <em>ephemeral</em>: it can be deleted and recreated at any time'],
          ['<strong>Deployment</strong>', 'Describes "run N Pods from this template" and manages rolling updates and rollbacks'],
          ['<strong>Service</strong>', 'A stable address plus load balancing across Pods (Pods come and go, but the Service stays the same)'],
          ['<strong>ConfigMap / Secret</strong>', 'Configuration / secrets kept outside the image and loaded into the Pod as environment variables or files'],
          ['<strong>Ingress</strong> (or Gateway API)', 'Routes HTTP(S) traffic from outside the cluster to a Service by hostname/path'],
          ['<strong>HPA</strong>', 'Horizontal Pod Autoscaler: automatically increases/decreases the number of Pods based on CPU or other metrics'],
          ['<strong>Namespace</strong>', 'A logical partition within the cluster (dev, staging, team-a)'],
        ]),
        code(J`
Internet ─► Ingress ─► Service "library-api" ─┬─► Pod library-api-7d9f-abc  (container: library-api:1.4.2)
                       (load balancing)       ├─► Pod library-api-7d9f-def
                                              └─► Pod library-api-7d9f-ghi          ◄── Deployment keeps exactly 3 Pods
                                                      │ reads configuration from ConfigMap / Secret
`, { lang: 'text' }),
        tip('To practice locally: <strong>kind</strong>, <strong>minikube</strong>, <strong>k3d</strong>, or Kubernetes in Docker Desktop create a local cluster with a single command. All the manifests in this lesson run there. The command-line tool is <code>kubectl</code>.'),

        h('2. Deployment for the Library API'),
        code(J`
apiVersion: apps/v1
kind: Deployment
metadata:
  name: library-api
  labels: { app: library-api }
spec:
  replicas: 3
  selector:
    matchLabels: { app: library-api }                 # must match the template labels; CANNOT be changed after creation
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxUnavailable: 0, maxSurge: 1 } # add 1 new Pod before removing an old one: no capacity loss during updates
  template:
    metadata:
      labels: { app: library-api }
    spec:
      terminationGracePeriodSeconds: 45               # maximum time from the stop signal until SIGKILL
      securityContext:
        runAsNonRoot: true
      containers:
        - name: library-api
          image: ghcr.io/acme/library-api:1.4.2       # IMMUTABLE TAG (or @sha256:digest), never "latest"
          ports:
            - containerPort: 8080
          envFrom:
            - configMapRef: { name: library-config }  # non-secret environment variables
          env:
            - name: SPRING_DATASOURCE_PASSWORD
              valueFrom:
                secretKeyRef: { name: library-secrets, key: db-password }
            - name: JAVA_TOOL_OPTIONS
              value: "-XX:MaxRAMPercentage=75"        # the JVM sizes the heap from the container's memory limit (lesson 21)
          resources:
            requests: { cpu: "500m", memory: "768Mi" }   # used to SCHEDULE the Pod onto a node
            limits:   { memory: "768Mi" }                # hard memory limit (see section 5)
          readinessProbe:
            httpGet: { path: /actuator/health/readiness, port: 8080 }
            periodSeconds: 5
            failureThreshold: 3
          livenessProbe:
            httpGet: { path: /actuator/health/liveness, port: 8080 }
            periodSeconds: 10
            failureThreshold: 3
          startupProbe:
            httpGet: { path: /actuator/health/liveness, port: 8080 }
            periodSeconds: 5
            failureThreshold: 30                      # allows up to 30 × 5s = 150s to start
          lifecycle:
            preStop:
              sleep: { seconds: 10 }                  # Kubernetes 1.32+: wait so the load balancer stops sending requests to this Pod
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true              # see the note about the temp directory below
            capabilities: { drop: ["ALL"] }
          volumeMounts:
            - { name: tmp, mountPath: /tmp }
      volumes:
        - name: tmp
          emptyDir: {}
`, { lang: 'yaml', title: 'k8s/deployment.yaml' }),
        ul([
          '<strong>Immutable tag</strong>: <code>1.4.2</code> or <code>@sha256:…</code>. With <code>latest</code> nobody knows which version a Pod is running, and rollback becomes meaningless (lesson 64).',
          '<strong>Rolling update (RollingUpdate)</strong> is the default: old Pods are replaced by new ones gradually. <code>maxUnavailable: 0</code> + <code>maxSurge: 1</code> guarantees full capacity during the update; a new Pod must be <em>Ready</em> (readiness probe) before an old Pod is removed.',
          '<strong><code>readOnlyRootFilesystem</code></strong> is safer, but Tomcat/the JVM needs to write to <code>/tmp</code>: mount an <code>emptyDir</code> as shown. <strong>Buildpacks images</strong> already run as non-root; with your own Dockerfile, <code>runAsNonRoot</code> requires a numeric <code>USER</code> or <code>runAsUser</code> (lesson 64).',
          '<strong>The <code>secretKeyRef</code>/<code>configMapRef</code> names</strong> refer to the objects below; if they are missing, the Pod will not start (<code>CreateContainerConfigError</code>).',
        ]),

        h('3. Service, ConfigMap, Secret, Ingress'),
        code(J`
apiVersion: v1
kind: Service
metadata:
  name: library-api
spec:
  selector: { app: library-api }                      # selects Pods with this label
  ports:
    - port: 80
      targetPort: 8080
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: library-config
data:                                                 # maps to Spring properties (lesson 32)
  SPRING_PROFILES_ACTIVE: prod
  SPRING_DATASOURCE_URL: jdbc:postgresql://postgres.db.svc:5432/library
  SPRING_DATA_REDIS_HOST: redis.cache.svc
  MANAGEMENT_ENDPOINT_HEALTH_PROBES_ADD_ADDITIONAL_PATHS: "true"
---
apiVersion: v1
kind: Secret
metadata:
  name: library-secrets
type: Opaque
stringData:                                           # K8s base64-encodes it when storing; do NOT commit this file to Git
  db-password: "change-to-real-password"
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: library-api
spec:
  ingressClassName: nginx                             # the name of your cluster's IngressClass
  rules:
    - host: library.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: library-api
                port: { number: 80 }
`, { lang: 'yaml', title: 'k8s/service-config-ingress.yaml' }),
        warn('<strong>A Kubernetes Secret is only base64, not encryption.</strong> By default it is stored unencrypted in etcd. You should: enable encryption at rest, restrict Secret read access with RBAC (least privilege), <strong>never commit Secret manifests containing real values</strong> (use Sealed Secrets, External Secrets Operator, or a secret store such as Vault/a cloud secret manager), and consider mounting it as a <em>file</em> instead of an environment variable.'),
        code(J`
# Mount the Secret as files, read it with configtree (lesson 32): safer than environment variables
spec:
  containers:
    - name: library-api
      volumeMounts:
        - { name: secrets, mountPath: /etc/secrets, readOnly: true }
  volumes:
    - name: secrets
      secret: { secretName: library-secrets }

# Application: the file /etc/secrets/db-password becomes the property "db-password"
spring.config.import=optional:configtree:/etc/secrets/
`, { lang: 'yaml' }),
        note('<strong>Ingress</strong> is still usable, but the Kubernetes documentation states that this API is <em>frozen</em> (no new features) and recommends the <strong>Gateway API</strong> for new needs. The maintenance status of each <em>ingress controller</em> (nginx, Traefik, HAProxy…) varies: check that the controller you plan to use is still supported. Cloud providers usually have their own load balancer/ingress (lesson 69).'),

        h('4. Spring Boot on Kubernetes'),
        h3('Liveness and readiness'),
        p('Boot automatically detects that it is running on Kubernetes (when the <code>*_SERVICE_HOST</code> and <code>*_SERVICE_PORT</code> environment variables are present; override with <code>spring.main.cloud-platform</code>) and enables two health groups for probes (lesson 37):'),
        table(['Probe', 'Path', 'Question', 'If it fails'], [
          ['<strong>liveness</strong>', '<code>/actuator/health/liveness</code>', 'Is the application still "alive", or stuck beyond recovery?', 'Kubernetes <strong>restarts</strong> the container'],
          ['<strong>readiness</strong>', '<code>/actuator/health/readiness</code>', 'Is it ready to receive traffic?', 'The Pod is <strong>removed from the Service</strong> (receives no requests) but is not killed'],
          ['<strong>startup</strong>', '(usually points to liveness)', 'Has startup finished?', 'Blocks liveness/readiness until it passes; if attempts run out, the container is restarted'],
        ]),
        ul([
          '<strong>Liveness must NOT depend on external systems</strong> (DB, Kafka, other APIs). If the DB is slow and liveness fails, Kubernetes restarts <em>all</em> Pods at once: a small incident becomes a cascading outage. Check only the application\'s internal state.',
          '<strong>Readiness</strong> can include dependencies required to serve traffic (this is a deliberate choice): <code>management.endpoint.health.group.readiness.include=readinessState,db</code>. Think carefully: if the DB goes down and readiness fails, all Pods stop receiving traffic at the same time.',
          'Boot\'s states: during startup readiness is <code>REFUSING_TRAFFIC</code>, once ready it is <code>ACCEPTING_TRAFFIC</code>, and <strong>during graceful shutdown readiness switches back to <code>REFUSING_TRAFFIC</code></strong> so Kubernetes stops sending traffic to the Pod that is shutting down.',
          'If you use a <strong>separate management port</strong> (<code>management.server.port</code>), a probe to that port may succeed even when the application port is broken. Enable <code>management.endpoint.health.probes.add-additional-paths=true</code> so the probes are also available on the main port (<code>/livez</code>, <code>/readyz</code>) and point the probes there.',
          'A <strong>startup probe</strong> is not required with Boot (readiness already fails until startup completes), but it is useful for slow startups (<code>failureThreshold × periodSeconds</code> = maximum startup time).',
        ]),
        h3('Graceful shutdown'),
        code(J`
Kubernetes decides to stop the Pod
 ├─ The Pod is removed from the Service (but the load balancer may take a few seconds to find out)  ◄── requests can still arrive!
 ├─ runs preStop: sleep 10s                      ← wait for the removal to propagate everywhere
 ├─ sends SIGTERM to the JVM → Spring graceful shutdown: stops accepting new requests, waits for in-flight requests (up to timeout-per-shutdown-phase)
 └─ terminationGracePeriodSeconds expires → SIGKILL (hard kill)
`, { lang: 'text', title: 'Sequence of events when a Pod is stopped' }),
        code(J`
server:
  shutdown: graceful                       # already the default for Tomcat/Jetty/Reactor Netty
spring:
  lifecycle:
    timeout-per-shutdown-phase: 25s        # maximum time to wait for in-flight requests to complete
`, { lang: 'yaml' }),
        ul([
          'Subsystems shut down <strong>in parallel</strong>, so requests can still reach a Pod that has begun shutting down. The Boot documentation recommends configuring a <strong><code>preStop</code> sleep</strong> (at least as long as your longest request) rather than <em>relying only on Boot\'s graceful shutdown</em>.',
          'Before Kubernetes 1.32 (no native <code>sleep</code>): <code>preStop: exec: command: ["sh", "-c", "sleep 10"]</code>, and the container must have a shell (an image running the <code>tiny</code> run image does not).',
          '<strong>Timing relationship:</strong> <code>terminationGracePeriodSeconds</code> must cover <code>preStop sleep</code> + <code>timeout-per-shutdown-phase</code> + a safety margin (for example 10 + 25 + 10 = 45 s as in the manifest above). If it is not enough, K8s SIGKILLs midway: users get errors.',
          'By default K8s waits 30 s after SIGTERM. Remember: SIGTERM must <em>reach the JVM</em> (array-form <code>ENTRYPOINT</code>, lesson 64).',
        ]),
        h3('Configuration and logging'),
        ul([
          'Environment variables map to Spring properties: <code>SPRING_DATASOURCE_URL</code> ↔ <code>spring.datasource.url</code>, <code>MANAGEMENT_ENDPOINT_HEALTH_PROBES_ADD_ADDITIONAL_PATHS</code> ↔ <code>management.endpoint.health.probes.add-additional-paths</code> (lesson 32).',
          'ConfigMaps/Secrets can be <strong>mounted as files</strong> and imported with <code>spring.config.import=optional:configtree:/etc/config/</code>: file name = property name.',
          '<strong>Log to stdout as JSON</strong> (lessons 37, 62): the platform collects it (an agent running on each node). Do not write logs to files inside the container.',
          'Boot 4 still lets you use the <em>Spring Cloud Kubernetes</em> library to read ConfigMaps directly from the API server; that is a separate project, so weigh it carefully: environment variables/mounted files are usually enough and simpler.',
        ]),

        h('5. Resources: requests, limits, and the JVM'),
        table(['', 'requests', 'limits'], [
          ['<strong>Meaning</strong>', 'The amount K8s <em>guarantees</em> and uses to <strong>schedule</strong> the Pod onto a node', 'The <strong>maximum</strong> the container may use'],
          ['<strong>CPU</strong>', 'CPU share under contention', 'Exceeding it gets you <strong>throttled</strong> (slowed down), not killed'],
          ['<strong>Memory</strong>', 'Guaranteed amount', 'Exceeding it gets the process <strong>OOMKilled</strong> (dies)'],
        ]),
        ul([
          '<strong>Memory:</strong> set <code>request = limit</code> for predictable behavior. The JVM uses more than the heap (metaspace, threads, direct buffers, code cache): with <code>-XX:MaxRAMPercentage=75</code> about 25% remains for non-heap memory (lesson 21). A Pod that is <code>OOMKilled</code> while the heap looks normal means non-heap memory is too large: use NMT (lesson 63).',
          '<strong>CPU:</strong> many teams <em>do not set</em> a CPU limit (only a request) to avoid throttling, which increases tail latency; this is a debated trade-off, so measure. The JVM derives the number of available cores from the container CPU limit: a limit that is too low (below 1–2 cores) leaves GC and thread pools poorly configured.',
          '<strong>Set requests based on measurement</strong> (real metrics: lessons 61–62), not guesses. Requests that are too high waste money; too low leaves nodes overloaded and Pods evicted.',
          '<strong>Startup needs more CPU than steady state</strong> (JIT, class scanning): a tight CPU limit makes startup very slow, especially with time-limited probes.',
        ]),

        h('6. Scaling, updating, and operating'),
        code(J`
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: library-api
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: library-api }
  minReplicas: 3
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: 60 }      # keep average CPU at ~60% of the REQUEST
`, { lang: 'yaml', title: 'k8s/hpa.yaml' }),
        ul([
          '<strong>HPA needs <code>resources.requests.cpu</code></strong>: without a request, utilization % cannot be computed and the HPA does nothing.',
          'Scaling on CPU is not always right for I/O-bound services with virtual threads (lesson 58): CPU stays low while the service is still overloaded waiting on the DB. You can scale on custom metrics (in-flight requests, latency) via the Prometheus adapter or KEDA.',
          '<strong>Scaling the application does not mean the DB scales with it</strong>: adding Pods increases the number of DB connections (Pods × pool size, lesson 58). Calculate the total number of connections before letting the HPA go up to 50 Pods.',
          '<strong>PodDisruptionBudget</strong> (<code>minAvailable: 2</code>): ensures that during node maintenance, K8s does not shut down too many of the application\'s Pods at once.',
        ]),
        code(J`
kubectl apply -f k8s/                                   # apply every manifest in the directory
kubectl get pods -l app=library-api -w                  # watch the Pods
kubectl rollout status deployment/library-api           # rolling update progress
kubectl set image deployment/library-api library-api=ghcr.io/acme/library-api:1.4.3     # (or change the manifest and apply)
kubectl rollout undo deployment/library-api             # ROLL BACK to the previous version
kubectl rollout history deployment/library-api
kubectl scale deployment/library-api --replicas=5       # manual scaling

# Diagnostics
kubectl describe pod <pod>                              # events: ImagePullBackOff, CrashLoopBackOff, OOMKilled, probe failures…
kubectl logs <pod> --previous                           # logs of the PREVIOUS run (when the container has just crashed)
kubectl exec -it <pod> -- sh                            # (if the image has a shell)
kubectl debug -it <pod> --image=eclipse-temurin:25-jdk --target=library-api -- bash      # diagnostic container (lesson 63)
kubectl top pods                                        # CPU/memory (requires metrics-server)
kubectl port-forward svc/library-api 8080:80            # try it out from your machine
`, { lang: 'bash' }),
        table(['Symptom', 'Usually caused by', 'Where to look'], [
          ['<code>ImagePullBackOff</code>', 'Wrong name/tag, a private registry missing <code>imagePullSecrets</code>', '<code>kubectl describe pod</code>'],
          ['<code>CrashLoopBackOff</code>', 'The application crashes on startup (bad configuration, DB unreachable, missing Secret)', '<code>kubectl logs --previous</code>'],
          ['<code>OOMKilled</code>', 'Exceeded the memory limit', '<code>describe pod</code> (Last State); heap/NMT (lesson 63)'],
          ['Pod running but <code>0/1 Ready</code>', 'Readiness probe failing (still starting, dependency not ready, wrong path/port)', '<code>describe pod</code> (probe events), <code>/actuator/health/readiness</code>'],
          ['Update stuck', 'The new Pod is not Ready, so K8s does not remove the old Pod', '<code>kubectl rollout status</code>, the new Pod\'s logs'],
          ['Constant restarts even though the app is "fine"', 'Liveness too strict or dependent on external systems; slow startup without a startup probe', '<code>describe pod</code> (Killing: liveness probe failed)'],
        ]),
        h3('Managing manifests: Kustomize and Helm'),
        ul([
          '<strong>Kustomize</strong> (built into <code>kubectl apply -k</code>): keep one <em>base</em> set of manifests and <em>overlays</em> (dev, staging, prod) that contain only the differences (replica count, resources, hostname, image tag). No template language: easy to read.',
          '<strong>Helm</strong>: packages everything as a <em>chart</em> with templates and values (<code>values.yaml</code>); popular for installing ready-made software (PostgreSQL, Kafka, Prometheus) and when you need complex parameterization.',
          'For your own services, Kustomize is usually enough and simpler; choose Helm when you need to share charts or parameterize heavily.',
        ]),
        note('This lesson is an introduction based on the manifests and recommendations in the Spring Boot and Kubernetes documentation; some YAML (Service, ConfigMap, HPA, Ingress, <code>securityContext</code>) I wrote following the standard Kubernetes structure without loading each documentation page. Try it on a local cluster (<code>kind</code>/<code>minikube</code>) and cross-check with <code>kubectl explain &lt;kind&gt;.spec</code> for your K8s version before using it for real.'),
      ],
      summary: [
        'Kubernetes orchestrates containers by desired state: Pod (ephemeral), Deployment (replicas + updates), Service (stable address), ConfigMap/Secret, Ingress/Gateway API, HPA.',
        'Spring Boot: the <code>/actuator/health/liveness</code> probe (no external dependencies) and <code>/readiness</code>; graceful shutdown + <code>preStop sleep</code> + a large enough <code>terminationGracePeriodSeconds</code>.',
        'Configuration via environment variables or mounted files (<code>configtree</code>); a Secret is only base64, so it needs real protection; log to stdout as JSON.',
        'Resources: requests for scheduling, a memory limit causes OOMKill, a CPU limit causes throttling; <code>MaxRAMPercentage</code> for the JVM; measure before setting values.',
        'Operations: rolling update, <code>rollout undo</code>, HPA needs a CPU request, <code>kubectl describe/logs --previous/debug</code> for diagnosis.',
      ],
      exercises: [
        { title: 'Deploy to a local cluster', desc: 'Create a cluster with <code>kind</code> or <code>minikube</code>, load the Library API image (<code>kind load docker-image</code>), and apply the Deployment + Service + ConfigMap + Secret. Access it with <code>kubectl port-forward</code> and call <code>/actuator/health/readiness</code>.', hint: 'For PostgreSQL in the cluster you can use a simple Deployment just for learning; production uses a managed DB service.' },
        { title: 'Zero-error rolling update', desc: 'Run <code>hey</code> continuously against the Service while changing the image to a new version. Count the failed requests <em>with</em> and <em>without</em> the readiness probe, <code>preStop sleep</code>, and graceful shutdown. Goal: 0 errors.', hint: 'Each mechanism solves half of the problem: readiness for the new Pod, preStop + graceful shutdown for the old Pod.' },
        { title: 'Deliberate breakage', desc: 'Cause each of these in turn: a wrong image tag (<code>ImagePullBackOff</code>), a missing Secret (<code>CreateContainerConfigError</code>), a memory limit that is too low (<code>OOMKilled</code>), readiness pointing at the wrong port (<code>0/1</code>), liveness pointing at the DB and then stopping the DB. For each failure, record the symptom, the diagnostic command, and the fix.', hint: 'The DB-dependent liveness failure shows why that is dangerous: mass restarts.' },
        { title: 'HPA and DB connections', desc: 'Add an HPA (2–8 Pods, CPU 60%), generate load, and watch the Pod count rise. Calculate the maximum total DB connections (Pods × pool size) and compare it with PostgreSQL\'s <code>max_connections</code>; adjust the pool/HPA to stay safe.', hint: 'PostgreSQL allows 100 connections by default; 8 Pods × 10 = 80 is already close to the limit.' },
        { title: 'Kustomize overlay', desc: 'Split the manifests into <code>base/</code> and two overlays <code>dev/</code>, <code>prod/</code> (differing in replica count, resources, image tag, hostname). Use <code>kubectl apply -k</code> and <code>kubectl diff -k</code> to compare.', hint: '<code>images:</code> in <code>kustomization.yaml</code> changes the tag without editing the base manifests.' },
      ],
      quiz: [
        { q: 'Why should a liveness probe not check the database connection?', options: ['It is slow', 'A slow DB makes liveness fail and Kubernetes restarts every Pod at once: a small incident becomes a cascading outage', 'Actuator does not support it', 'Only readiness has an endpoint'], answer: 1, explain: 'Liveness should reflect only internal state; external dependencies belong in readiness (if at all).' },
        { q: 'To keep a rolling update from dropping requests, what needs to work together?', options: ['Just increase replicas', 'A readiness probe for the new Pod, preStop sleep + graceful shutdown for the old Pod, and a large enough terminationGracePeriodSeconds', 'Just use latest', 'Turn off the probes'], answer: 1, explain: 'An old Pod may still receive requests for a few seconds after being removed from the Service; a new Pod only receives them once Ready.' },
        { q: 'What happens to a container that exceeds its <strong>memory</strong> limit?', options: ['It is slowed down', 'It is OOMKilled (the process is killed)', 'It is automatically given more', 'Nothing'], answer: 1, explain: 'Unlike CPU (which is throttled), exceeding memory gets you killed.' },
        { q: 'What level of protection does a Kubernetes Secret provide by default?', options: ['Strong encryption', 'Only base64 (obfuscation), stored unencrypted in etcd unless encryption at rest is enabled; strict RBAC and a secret store are needed', 'It cannot be read', 'Automatic rotation'], answer: 1, explain: 'Do not commit real Secrets to Git; use Sealed Secrets/External Secrets/Vault.' },
      ],
    },

    /* ───────────────────────── LESSON 68 ───────────────────────── */
    68: {
      time: '130 min', level: 'Expert',
      goals: [
        'Understand GraalVM Native Image and Spring AOT: what it does, why it is fast, and what it costs',
        'Build and run a native image for a Spring Boot 4 application (Maven, buildpacks, native test)',
        'Handle the limitations: reflection, proxies, and resources with RuntimeHints and the tracing agent',
        'Know CRaC and the JVM AOT cache as alternative ways to reduce startup time',
        'Decide whether to use a native image for each application',
      ],
      blocks: [
        h('1. Four ways to reduce startup time and memory'),
        table(['Option', 'Idea', 'Keeps JIT/JVM?', 'Main cost'], [
          ['<strong>Regular JVM</strong>', 'Default', 'Yes', 'Startup takes a few seconds, more memory'],
          ['<strong>JVM AOT cache</strong> (lesson 64, Java 25)', 'Stores the results of class loading/linking from a training run', '<strong>Yes</strong> (still a JVM)', 'Very low: one extra build step; no code changes'],
          ['<strong>CRaC</strong> (checkpoint/restore)', 'Snapshots a started JVM process (including a warmed-up JIT) and restores it', 'Yes', 'Requires a CRaC-enabled JDK, Linux only, handling resources at checkpoint'],
          ['<strong>GraalVM Native Image</strong>', 'Compiles everything ahead of time into a native executable, no JVM needed', '<strong>No</strong>', 'Long builds, "closed world" limits, platform constraints'],
        ]),
        note('Spring Boot 4 recommends: if the goal is only faster startup on Java 25, <strong>try the AOT cache first</strong> (no code changes, JVM behavior preserved). A native image is worth it when you need millisecond startup and the smallest memory footprint (serverless, scale-to-zero, hundreds of small services).'),

        h('2. GraalVM Native Image and Spring AOT'),
        p('A <strong>native image</strong> compiles the application and its libraries <em>ahead of time</em> (AOT) into an executable specific to that operating system/architecture. According to the Spring Boot documentation, a native image "generally has <strong>a smaller memory footprint and starts faster</strong>" than a JVM; the documentation\'s example: <code>Started MyApplication in 0.08 seconds</code>.'),
        table(['Aspect', 'JVM', 'Native image'], [
          ['Startup', 'Seconds', 'Milliseconds'],
          ['Memory', 'Larger (JVM + metaspace + JIT)', 'Smaller'],
          ['Deployment', 'Needs a JRE (or a JRE image)', 'A single file, no JVM needed (the image can be very small)'],
          ['Build time', 'Seconds', '<strong>Minutes</strong> (and memory-hungry during the build)'],
          ['Libraries, reflection, proxies…', 'Dynamic, flexible', '<strong>Must be declared up front</strong> (hints)'],
          ['Diagnostics', 'Full JFR, heap dump, jcmd (lesson 63)', 'More limited tooling'],
          ['Cross-platform', 'One jar runs anywhere', '<strong>No cross-compilation</strong>: build on the exact target platform'],
        ]),
        note('The Spring Boot documentation gives no figures comparing peak performance (throughput) between a native image and the JVM. In principle, the JVM has a JIT that optimizes based on runtime behavior, so after warm-up it can reach higher peak throughput in many situations; a native image wins on startup and memory. <strong>Measure on your own application</strong> (the phase capstone project has a comparison table).'),

        h('3. Spring AOT: what happens at build time'),
        p('Spring cannot work in a native image by "scanning the classpath and creating beans at startup". So <strong>AOT processing</strong> runs at build time: it <em>starts the application up to the point where bean definitions are ready (without creating instances)</em>, then <strong>generates Java source code</strong> to replace the runtime analysis of <code>@Configuration</code>/<code>@Bean</code>, along with JSON <em>hints</em> for GraalVM.'),
        ul([
          '<strong>Closed world:</strong> the classpath is fixed at build time; no lazy class loading; everything in the executable is loaded into memory at startup.',
          '<strong>Beans are fixed at build time:</strong> conditions (<code>@ConditionalOnProperty</code>, <code>.enabled</code> properties) and <code>@Profile</code> are <em>evaluated at build time</em>, so you cannot change at runtime, via properties, whether a bean is created.',
          '<strong>Reflection, resources, serialization, dynamic proxies, JNI</strong> must be declared (hints) because static analysis cannot see them. Spring generates most of them automatically; you add the rest (section 5).',
          'Output: generated source code, proxy bytecode, and the <code>reflect-config.json</code>, <code>resource-config.json</code>, <code>proxy-config.json</code>, <code>serialization-config.json</code>, <code>jni-config.json</code> files under <code>META-INF/native-image/…</code>.',
        ]),
        code(J`
# Run the generated AOT output ON THE JVM (no GraalVM needed): catches AOT errors early and fast
./mvnw -Pnative package
java -Dspring.aot.enabled=true -jar target/library-api-1.0.0.jar
`, { lang: 'bash' }),
        h3('Recommendations for AOT-friendly code'),
        ul([
          'Declare beans with a <strong>concrete type</strong> (not just an interface) and avoid beans defined with lambdas/method references as instance suppliers; avoid dynamic <code>registerSingleton()</code>.',
          'If there are multiple constructors, mark the preferred one with <code>@Autowired</code>; avoid circular dependencies (use <code>@Lazy</code>/<code>ObjectProvider</code>).',
          'With JPA, declare a <code>PersistenceManagedTypes</code> bean.',
          '<code>@ConfigurationProperties</code> with nested objects that are not inner classes must be annotated with <code>@NestedConfigurationProperty</code> (including record parameters) and use public getters/setters (lesson 32).',
          'Not every library supports native images: check beforehand (the Spring Boot wiki on GraalVM and GraalVM\'s reachability metadata repository).',
        ]),

        h('4. Building a native image'),
        p('<strong>Requirements (Boot 4):</strong> GraalVM (or Liberica NIK) version <strong>25</strong>; Buildpacks need JDK 25 or later because they use the same <code>native-image</code> version as the compiling JDK. Install with SDKMAN: <code>sdk install java 25.r25-nik</code> (depends on the distribution: see <code>sdk list java</code>). Windows needs Visual Studio Build Tools + the Windows SDK and the "x64 Native Tools Command Prompt".'),
        code(J`
<!-- pom.xml: use spring-boot-starter-parent (which already declares the "native" and "nativeTest" profiles) + add the plugin -->
<plugin>
  <groupId>org.graalvm.buildtools</groupId>
  <artifactId>native-maven-plugin</artifactId>
</plugin>
`, { lang: 'xml' }),
        code(J`
# Option 1: build a container image containing the native executable (needs Docker; uses Buildpacks)
./mvnw -Pnative spring-boot:build-image
docker run --rm -p 8080:8080 docker.io/library/library-api:1.0.0

# Option 2: build the executable directly on your machine (needs GraalVM 25)
./mvnw -Pnative native:compile
target/library-api                                       # run it

# Run tests as a native image (slow: use in periodic CI)
./mvnw -PnativeTest test
`, { lang: 'bash' }),
        ul([
          'The easiest way to start a new project: pick the <strong>"GraalVM Native Support"</strong> dependency at start.spring.io.',
          'Buildpacks native images use the run image <code>paketobuildpacks/ubuntu-resolute-run-tiny</code> (small, no shell); if you need diagnostic tools, use the <code>…-run</code> variant.',
          '<strong>Build time</strong> is long and <strong>memory-hungry</strong> (needs several GB of RAM; on macOS give Docker ≥ 8 GB). The documentation advises running most tests on the JVM and running native tests in periodic CI (for example nightly), not on every save.',
          '<strong>No cross-compilation:</strong> to get a Linux executable, build on Linux (Linux CI or buildpacks containers), not on Windows.',
        ]),

        h('5. Declaring hints when something is missing'),
        p('When the native image runs but reports errors like "class not found / no such method" caused by reflection, you are missing a hint. Here is how to declare it:'),
        code(J`
public class LibraryRuntimeHints implements RuntimeHintsRegistrar {

    @Override
    public void registerHints(RuntimeHints hints, ClassLoader classLoader) {
        hints.resources().registerPattern("templates/email/*.html");                       // dynamically read resources
        hints.reflection().registerType(LegacyPluginImpl.class, MemberCategory.INVOKE_PUBLIC_CONSTRUCTORS);
        hints.proxies().registerJdkProxy(PaymentGateway.class);                            // dynamic proxy
        hints.serialization().registerType(CachedSession.class);                           // Java serialization
    }
}

@SpringBootApplication
@ImportRuntimeHints(LibraryRuntimeHints.class)
class LibraryApplication { … }

// Types used for JSON (de)serialization where Spring cannot infer them (for example through RestClient)
@RegisterReflectionForBinding({IsbnInfoDto.class, ReviewRequest.class})
@Component
class IsbnLookup { … }
`),
        code(J`
// Test hints right on the JVM, no native build needed
@Test
void registersEmailTemplates() {
    var hints = new RuntimeHints();
    new LibraryRuntimeHints().registerHints(hints, getClass().getClassLoader());

    assertThat(RuntimeHintsPredicates.resource().forResource("templates/email/welcome.html")).accepts(hints);
}
`),
        h3('Finding missing hints with the tracing agent'),
        code(J`
# Run the application (with AOT) alongside GraalVM's tracing agent, exercise every feature, then stop with Ctrl+C
java -Dspring.aot.enabled=true \
     -agentlib:native-image-agent=config-output-dir=/path/to/config/ \
     -jar target/library-api-1.0.0.jar
# Copy the generated files into src/main/resources/META-INF/native-image/<groupId>/<artifactId>-additional-hints/
`, { lang: 'bash' }),
        ul([
          'Spring already generates most hints; the tracing agent is for <em>finding what is still missing</em> from libraries or your own dynamic code. Put hand-written JSON hints in a directory with the <code>-additional-hints</code> suffix so they do not collide with the auto-generated AOT directory.',
          'For unsupported libraries: check the <strong>GraalVM Reachability Metadata repository</strong> (community-contributed metadata); the Native Build Tools plugin has an <code>add-reachability-metadata</code> goal.',
          'Hints and native tests should be part of CI: hint errors often only show up on rarely executed code paths.',
        ]),

        h('6. CRaC and the AOT cache'),
        p('<strong>CRaC (Coordinated Restore at Checkpoint)</strong> is an OpenJDK project based on CRIU that lets you <em>snapshot the state of the whole JVM</em> (including memory and the JIT\'s warm-up state) to disk and restore it very quickly, possibly on another machine with a similar OS and CPU. Unlike a native image, the application is still a JVM and can continue optimizing with the JIT after restore.'),
        ul([
          '<strong>Requirements:</strong> a CRaC-enabled JDK (for example BellSoft Liberica or Azul Zulu builds with CRaC), <strong>Linux</strong>, the <code>org.crac:crac</code> library on the classpath; the flags <code>-XX:CRaCCheckpointTo=PATH</code> and <code>-XX:CRaCRestoreFrom=PATH</code>.',
          '<strong>Automatic checkpoint at startup:</strong> <code>-Dspring.context.checkpoint=onRefresh</code> (after singletons are instantiated, before the lifecycle starts). <strong>On demand:</strong> <code>jcmd &lt;app.jar&gt; JDK.checkpoint</code>. Spring calls <code>stop</code> before and <code>start</code> after restore.',
          '<strong>Caveats:</strong> Boot only manages sockets/files/thread pools to a limited extent; your libraries and code may need lifecycle handling (<code>org.crac.Resource</code>). Checkpoint files contain <em>the entire JVM memory</em> (which may include secrets/configuration): treat them as sensitive data. <code>@Scheduled(fixedRate)</code> may "catch up" on missed runs after restore: prefer <code>fixedDelay</code> or <code>cron</code>.',
          '<code>-Dspring.context.exit=onRefresh</code> exits at the same phase without needing CRaC: handy for checking that external services are not being wired up too early and for running AOT cache training (lesson 64).',
        ]),
        h('7. Deciding'),
        table(['Situation', 'Recommendation'], [
          ['A long-running service that rarely restarts; a few seconds of startup is acceptable', '<strong>Regular JVM</strong> (optionally + AOT cache). Keep full diagnostics (JFR, heap dump)'],
          ['You want somewhat faster startup, no code changes, Java 25', '<strong>AOT cache</strong>: the cheapest option'],
          ['Scale-to-zero, serverless/FaaS, hundreds of small services needing minimal RAM, CLIs that must start instantly', '<strong>Native image</strong>: accept slow builds and the limitations'],
          ['You need fast startup but want to keep the JIT/JVM, on controlled Linux infrastructure', '<strong>CRaC</strong> (after evaluating its maturity with your stack)'],
          ['An application with many dynamic libraries (plugins, heavy reflection, complex AOP)', 'A native image will cost a lot of hint work: think carefully'],
        ]),
        tip('Do not pick a native image just because it is "faster". Start with the <strong>question of need</strong>: is startup really a problem (autoscaling, cold start, RAM cost)? If not, the JVM + virtual threads + AOT cache is the simplest, easiest to operate, and has the fullest diagnostic tooling.'),
      ],
      summary: [
        'Four options: regular JVM, AOT cache (cheapest, keeps the JIT), CRaC (snapshots JVM state), native image (fastest, many constraints).',
        'Spring AOT runs at build time: beans are fixed, conditions/profiles are evaluated at build time, code and hints are generated; closed world; no cross-compilation; slow builds that use a lot of RAM.',
        'Build: <code>-Pnative spring-boot:build-image</code> or <code>-Pnative native:compile</code> (GraalVM 25); <code>-PnativeTest test</code>; try AOT on the JVM with <code>-Dspring.aot.enabled=true</code>.',
        'Missing hints: <code>RuntimeHintsRegistrar</code> + <code>@ImportRuntimeHints</code>, <code>@RegisterReflectionForBinding</code>, the tracing agent, reachability metadata; test hints with <code>RuntimeHintsPredicates</code>.',
        'CRaC: Linux + a supporting JDK, <code>-Dspring.context.checkpoint=onRefresh</code>; the checkpoint contains JVM memory. Measure and choose according to real needs.',
      ],
      exercises: [
        { title: 'Run AOT on the JVM', desc: 'Build with <code>-Pnative</code> (to get AOT) and run <code>java -Dspring.aot.enabled=true -jar …</code>. Compare startup time with running without AOT, and look at the <code>target/spring-aot</code> directory (the generated source code).', hint: 'Read one <code>*__BeanDefinitions.java</code> file to see how <code>@Bean</code> is converted into Java code.' },
        { title: 'Your first native image', desc: 'Install GraalVM 25 (SDKMAN) or use Buildpacks, and build a native image for a small application (no JPA/Kafka at first). Measure build time, file size, startup time, and RSS (memory).', hint: '<code>docker stats</code> or <code>ps -o rss</code> to measure memory.' },
        { title: 'A missing hint', desc: 'Add a reflection call or a dynamic resource read that Spring does not know about (for example <code>Class.forName(...)</code>). Run the native image to see the error, fix it with a <code>RuntimeHintsRegistrar</code>, and write a <code>RuntimeHintsPredicates</code> test.', hint: 'Also try the tracing agent and compare it with writing the hint yourself.' },
        { title: 'Native or not?', desc: 'On the Library API, which already has JPA, Kafka, and Security: try a native build, record the problems you hit (build time, hint errors, unsupported libraries), then produce a comparison table of JVM / AOT cache / native: startup time, RSS, image size, build time, throughput under load (<code>hey</code>), and diagnosability. Give a recommendation for this application.', hint: 'Measure throughput after warming up the JVM; compare both cold (just started) and after 5 minutes.' },
      ],
      quiz: [
        { q: 'How must a Spring Boot native image be built to run on Linux?', options: ['Build on Windows and run on Linux', 'Build on Linux (cross-compilation is not supported), usually via Linux CI or buildpacks', 'It does not matter', 'Only a JRE is needed'], answer: 1, explain: 'A native image is an executable specific to an operating system/architecture; there is no cross-compilation.' },
        { q: 'Why is <code>@ConditionalOnProperty</code> hard to use with a native image?', options: ['Because Java does not support it', 'The condition is evaluated at build time (AOT), so whether a bean is created is already fixed and cannot be changed by a runtime property', 'Because Docker is missing', 'Because it is slow'], answer: 1, explain: 'Closed world: bean definitions are fixed at build time.' },
        { q: 'If you only want faster startup on Java 25 without changing code and while keeping the JIT, what is the cheapest option?', options: ['Native image', 'The JVM AOT cache (JEP 483)', 'Rewrite in Go', 'Turn off Spring'], answer: 1, explain: 'The AOT cache only adds a training step at build time.' },
        { q: 'What security risk should you remember about a CRaC checkpoint file?', options: ['None', 'It contains the entire JVM memory, which may include secrets/configuration: it must be treated as sensitive data', 'It slows down the CPU', 'It only contains logs'], answer: 1, explain: 'A checkpoint is a snapshot of the process memory.' },
      ],
    },

    /* ───────────────────────── LESSON 69 ───────────────────────── */
    69: {
      time: '110 min', level: 'Advanced',
      goals: [
        'Distinguish the cloud deployment models (IaaS, CaaS, PaaS, FaaS) and choose one for a Spring Boot application',
        'Map the Library components to managed cloud services (DB, cache, messaging, identity, secrets)',
        'Grasp the foundational concepts: IAM, private networking, regions/AZs, backup and recovery, cost',
        'Understand infrastructure as code (IaC) and the 12-factor principles; configure Spring Boot for the cloud',
        'Plan a deployment with security, reliability, and cost in mind',
      ],
      blocks: [
        h('1. Deployment models'),
        table(['Model', 'You manage', 'The provider manages', 'Example service types', 'Suited for'], [
          ['<strong>IaaS</strong> (virtual machines)', 'OS, runtime, application, networking, patching', 'Hardware, virtualization', 'EC2, Azure VM, Compute Engine', 'Maximum control; a lot of operational work'],
          ['<strong>CaaS / managed Kubernetes</strong>', 'Containers, manifests, part of the cluster', 'Control plane, (optionally) nodes', 'EKS, AKS, GKE', 'Many services, teams that already have K8s skills (lesson 67)'],
          ['<strong>Container PaaS</strong>', 'Image + configuration', 'Servers, scaling, load balancing, HTTPS', 'Cloud Run, Azure Container Apps, AWS App Runner/ECS Fargate', '<strong>A good starting point for Spring Boot</strong>: little operations, autoscaling'],
          ['<strong>Code/buildpack PaaS</strong>', 'Code/jar', 'Almost everything', 'Heroku, Cloud Foundry, Elastic Beanstalk, App Service', 'Simple applications, small teams'],
          ['<strong>FaaS / serverless</strong>', 'Functions', 'Everything else, pay per invocation', 'AWS Lambda, Azure Functions, Cloud Functions', 'Short tasks, events; needs fast startup (native/CRaC, lesson 68)'],
        ]),
        ul([
          'The Spring Boot documentation says: an <strong>executable jar</strong> fits PaaS platforms that ask you to "bring your own container"; Heroku and Cloud Foundry use buildpacks. Ideally the application is <em>fully self-contained</em> and takes its configuration from the environment.',
          '<strong>Choose the highest level of abstraction that meets your needs</strong>: the higher you go, the less operational work (OS patching, scaling, HA), in exchange for less control and sometimes higher cost at large scale.',
          '<strong>Shared responsibility:</strong> the provider takes care of the physical infrastructure and platform; <em>you remain responsible</em> for the application\'s code, configuration, data, identity, access, and network.',
        ]),

        h('2. Library in the cloud: managed services'),
        p('In lesson 65 you ran PostgreSQL, Redis, Kafka, and Keycloak yourself in Compose. In production, <strong>do not operate stateful infrastructure yourself if you can use a managed service</strong>: backups, patching, HA, and scaling come built in.'),
        table(['Library component', 'Managed service (type)', 'Examples (names vary by provider)'], [
          ['Library API application (container)', 'Container PaaS or managed Kubernetes', 'Cloud Run, Azure Container Apps, ECS/EKS, GKE, AKS'],
          ['PostgreSQL', 'Managed relational database (automatic backups, replicas, HA)', 'Amazon RDS/Aurora, Cloud SQL, Azure Database for PostgreSQL'],
          ['Redis', 'Managed cache', 'ElastiCache, Memorystore, Azure Cache for Redis'],
          ['Kafka', 'Managed Kafka or a compatible service', 'Amazon MSK, Confluent Cloud, Azure Event Hubs (Kafka interface)'],
          ['Keycloak / identity', 'A managed identity service (or self-run Keycloak in a container with a managed DB)', 'Cognito, Entra ID, Auth0, Okta'],
          ['Secrets (<code>DB_PASSWORD</code>…)', 'A managed secret store, loaded into the application at runtime', 'Secrets Manager, Secret Manager, Key Vault'],
          ['Logs, metrics, traces (lessons 61–62)', 'A managed observability service or managed Grafana/Prometheus', 'CloudWatch, Cloud Monitoring/Logging, Azure Monitor, or OpenTelemetry → a SaaS service'],
          ['Image registry', 'The provider\'s registry or GHCR', 'ECR, Artifact Registry, ACR'],
          ['HTTPS, load balancing, WAF, CDN', 'Load balancers and edge services', 'ALB/CloudFront, Cloud Load Balancing/CDN, Front Door'],
        ]),
        warn('Each managed service has its own <strong>versions, connection limits, backup policies, and pricing</strong>, and sometimes subtle differences from the open-source version (for example supported PostgreSQL versions, available extensions, <code>max_connections</code> limits by instance size, lesson 67). Read the limits carefully before designing, and <strong>test your Flyway migrations and extensions (lesson 45) on that exact service</strong>.'),

        h('3. Key fundamentals to know'),
        h3('Identity and access (IAM)'),
        ul([
          '<strong>Least privilege</strong> (lessons 47, 66): each application/pipeline has only the permissions it needs to do its job; avoid "admin" roles for everything.',
          '<strong>Workload identity:</strong> an application running in the cloud gets a <em>managed role/identity</em> (workload identity) to access the DB, secret store, and queues <em>without long-lived access keys</em> in configuration.',
          '<strong>CI/CD signs in with OIDC</strong> (lesson 66): short-lived tokens instead of keys stored in secrets.',
          '<strong>Human users</strong>: SSO + MFA; enable audit logs for every administrative action.',
        ]),
        h3('Networking'),
        ul([
          '<strong>A virtual private network (VPC/VNet)</strong> with <strong>public subnets</strong> (load balancer only) and <strong>private subnets</strong> (application, DB): the DB <em>never</em> has a public address.',
          '<strong>Security groups / firewalls:</strong> deny by default; open ports only from the sources that need them (application → DB:5432).',
          '<strong>Private connectivity</strong> to managed services (private endpoint/service connection) instead of going over the Internet.',
          '<strong>HTTPS at the edge</strong>: certificates issued/rotated by the platform; the application reads <code>X-Forwarded-*</code> (lesson 49). The Spring Boot documentation states: forwarded headers are enabled automatically on cloud platforms; if your instances are not reachable only from a trusted network, set <code>server.request.header.forwarded.strategy</code> to <code>none</code> so forged headers are not trusted.',
        ]),
        h3('Reliability and recovery'),
        table(['Concept', 'Meaning', 'Application'], [
          ['<strong>Region / Availability Zone (AZ)</strong>', 'A region is a geographic area; an AZ is a separate data center within a region', 'Run the application and the DB (replica) in <strong>≥ 2 AZs</strong> to survive the failure of one data center'],
          ['<strong>RPO</strong> (Recovery Point Objective)', 'The maximum amount of data (measured in time) you accept losing', 'Determines backup frequency/replica lag'],
          ['<strong>RTO</strong> (Recovery Time Objective)', 'The maximum downtime you accept', 'Determines the HA architecture and recovery process'],
          ['<strong>Backups</strong>', 'Copies of data used for recovery', '<strong>Test restores regularly</strong>: a backup you have never test-restored is not a backup'],
          ['<strong>Off-region backups</strong>', 'Copies in another region/account', 'Protect against disasters, accidental deletion, and a compromised account'],
        ]),
        h3('Cost (FinOps)'),
        ul([
          '<strong>Set budgets and cost alerts from day one</strong>: a surprise bill is the number one risk for newcomers.',
          '<strong>Big costs usually come from</strong>: large DB instances running 24/7, NAT gateways/outbound data transfer, high-volume logs/metrics (lesson 62), minimum-size K8s clusters, load balancers, and forgotten services left running.',
          '<strong>Optimization:</strong> right-size based on real metrics (lessons 61–62); shut down dev/staging environments outside working hours; scale-to-zero if the platform supports it (and startup is fast enough, lesson 68); reduce log/trace volume (sampling, lesson 61); long-term commitments/discounted pricing for steady workloads.',
          '<strong>Tag resources</strong> by service/environment/team to know where the money goes.',
        ]),

        h('4. Infrastructure as Code (IaC)'),
        p('Creating infrastructure by clicking in a web console is not reproducible, not reviewable, and has no history. <strong>Infrastructure as Code</strong> describes infrastructure in files stored in Git (like the K8s manifests in lesson 67) and uses tools to apply them:'),
        table(['Tool', 'Notes'], [
          ['<strong>Terraform / OpenTofu</strong>', 'Multi-cloud, declarative language (HCL); state is kept in a shared backend'],
          ['<strong>Pulumi</strong>', 'Write infrastructure in a real programming language (including Java)'],
          ['<strong>CloudFormation / CDK</strong> (AWS), <strong>Bicep</strong> (Azure)', 'Each provider\'s own tools, deeply integrated'],
          ['<strong>Kustomize / Helm</strong> (lesson 67)', 'For what is <em>inside</em> the Kubernetes cluster'],
        ]),
        ul([
          '<strong>Every infrastructure change goes through a PR</strong>: review, history, rollback; run <code>plan</code> (preview the changes) in CI before <code>apply</code>.',
          '<strong>Separate environments</strong> (separate accounts/subscriptions/projects for dev, staging, prod) so a bug or compromise in dev cannot touch production.',
          '<strong>IaC state contains secrets</strong> (generated DB passwords): store it in an encrypted backend with strict access control.',
        ]),

        h('5. Spring Boot and the cloud'),
        ul([
          '<strong>12-factor</strong> (lessons 32, 37): configuration via the environment, logs to stdout, stateless processes, a port provided by the platform (<code>server.port=${PORT:8080}</code> for PaaS platforms that set the <code>PORT</code> variable), fast shutdown/fast startup, dev ≈ prod.',
          '<strong>Platform auto-detection:</strong> Boot detects Kubernetes through <code>*_SERVICE_HOST</code>/<code>*_SERVICE_PORT</code>, and detects AWS ECS, Cloud Foundry, and others through their characteristic environment variables; override with <code>spring.main.cloud-platform</code>.',
          '<strong>Connecting to managed services:</strong> <code>spring.datasource.url</code> points to the managed DB endpoint, <strong>TLS required</strong> (<code>?sslmode=require</code>/<code>verify-full</code> with PostgreSQL), and the password or IAM token comes from the secret store.',
          '<strong>Cloud integration libraries</strong> (Spring Cloud AWS, Spring Cloud GCP, Azure Spring): optional, they let you use S3/SQS/Secret Manager… in the Spring way; check compatibility with Boot 4 before using them. Often using the official SDKs or open standards (JDBC, Kafka, OpenTelemetry, OIDC) locks you in less.',
          '<strong>Health and graceful shutdown</strong> (lessons 37, 67): the cloud uses the load balancer\'s health checks and <code>SIGTERM</code> when scaling down/updating; keep graceful shutdown.',
          '<strong>Practical vendor lock-in avoidance</strong>: use open standards and containers; accept lock-in on managed services that deliver great value (a managed DB); avoid "multi-cloud" as mere insurance, because it doubles cost and complexity.',
        ]),
        code(J`
# application-prod.yml: the application takes its configuration from the platform environment
server:
  port: §{PORT:8080}
spring:
  datasource:
    url: jdbc:postgresql://§{DB_HOST}:5432/library?sslmode=require        # TLS to the managed DB
    username: §{DB_USER}
    password: §{DB_PASSWORD}                                              # loaded by the platform from the secret store
management:
  endpoints:
    web:
      exposure:
        include: health,info                                               # prometheus via a separate port/path if needed
`, { lang: 'yaml' }),

        h('6. Deployment planning: a checklist'),
        ol([
          '<strong>Choose the model</strong> (container PaaS? managed K8s?) based on team skills, scale, and cost; write down the reasons.',
          '<strong>Architecture diagram</strong> covering: the edge (DNS, CDN/WAF, LB), networking (public/private subnets), the application (replica count, AZs), data (DB, replica, backups), secrets, observability.',
          '<strong>Security:</strong> least-privilege IAM, workload identity, DB in a private subnet, TLS everywhere, secrets in a store, image/dependency scanning, audit logs, WAF/rate limiting at the edge.',
          '<strong>Reliability:</strong> ≥ 2 AZs, probes/graceful shutdown, RPO/RTO targets, backups that have been <em>test-restored</em>, a rollback plan (lesson 66).',
          '<strong>Observability and operations:</strong> metrics/traces/logs, alerts + runbooks (lessons 62–63), an incident process, who is on call.',
          '<strong>Cost:</strong> a monthly estimate, a budget + alerts, resource tags, a plan for shutting down unused environments.',
          '<strong>Codify the infrastructure (IaC)</strong> and a CI/CD deployment pipeline using OIDC, with approvals for production.',
        ]),
        note('The service names, limits, and prices in the tables are only <em>general examples</em> and change constantly: for a real design, rely on the current documentation and price list of the provider you choose, and build a trial in a small environment (with a capped budget) before committing.'),
      ],
      summary: [
        'IaaS → CaaS → PaaS → FaaS: the higher, the less operational work; container PaaS is a good starting point for Spring Boot; shared responsibility still leaves code, configuration, data, and identity with you.',
        'Use managed services for stateful infrastructure (DB, cache, messaging, secrets); check their limits/versions.',
        'Fundamentals: least-privilege IAM + workload identity; private networking, no public DB, TLS; ≥ 2 AZs, RPO/RTO, test-restored backups; budgets and cost alerts.',
        'IaC (Terraform/OpenTofu, Pulumi, CloudFormation/Bicep): every infrastructure change through a PR; separate environments.',
        '12-factor and Spring Boot configuration for the cloud (PORT, TLS to the DB, secrets from a store, forwarded headers); avoid unnecessary multi-cloud.',
      ],
      exercises: [
        { title: 'Choose a deployment model', desc: 'For the Library API (2 instances, PostgreSQL, Redis, Kafka, Keycloak), compare three options: container PaaS, managed Kubernetes, and a VM + Compose. Build a table covering: operational effort, estimated cost, scalability, security, and required team skills; pick one and explain why.', hint: 'Do not overlook the human operating cost, not just the cloud bill.' },
        { title: 'Production architecture diagram', desc: 'Draw a deployment diagram of the Library on a provider of your choice: DNS, load balancer, public/private subnets, the application in 2 AZs, a managed DB with a replica, Redis, a secret store, observability. Mark the network flows and trust boundaries.', hint: 'Every arrow is a flow that needs a firewall rule and (where applicable) TLS.' },
        { title: 'Backup and recovery plan', desc: 'Set reasonable RPO and RTO values for the Library (state your reasons). From them choose the backup frequency, replicas, and recovery procedure, and describe how you will regularly <em>test</em> restores. Actually try it on a local PostgreSQL: <code>pg_dump</code>, then restore into an empty DB and verify the data.', hint: 'Managed services usually offer point-in-time recovery: read its limits.' },
        { title: 'Cost estimate', desc: 'Use a provider\'s pricing calculator to estimate the monthly cost of the architecture from exercise 2 at two scales: dev/staging and production. Identify the 3 biggest items and 3 ways to reduce them.', hint: 'Do not forget outbound data transfer, logs, and networking components.' },
        { title: 'Deployment security review', desc: 'For your architecture, build a security checklist: IAM for each component, who/what can reach the DB, where secrets live and how they are loaded, where TLS is used, audit logs, image scanning. Mark the highest-risk points and the mitigations.', hint: 'Reuse the OWASP checklist (lesson 50) and the least-privilege principle.' },
      ],
      quiz: [
        { q: 'What should you do about stateful infrastructure (DB, Redis…) in production?', options: ['Always install and run it yourself on virtual machines', 'Prefer managed services to get backups, patching, HA, and scaling out of the box; check their limits and versions', 'Run it in the same container as the application', 'No backups are needed'], answer: 1, explain: 'Operating data stores is heavy and risky work; managed services take much of that burden off you.' },
        { q: 'What does RPO mean?', options: ['The maximum acceptable recovery time', 'The maximum amount of data (measured in time) you accept losing during an incident', 'The number of retries', 'The monthly cost'], answer: 1, explain: 'RTO is the acceptable downtime; RPO is the maximum point in data you can afford to lose.' },
        { q: 'Why use workload identity/OIDC instead of long-lived access keys?', options: ['It runs faster', 'There is no long-lived secret to leak; tokens are short-lived and permissions are least-privilege per workload', 'It is cheaper', 'Spring requires it'], answer: 1, explain: 'It reduces the attack surface and the impact of a leak.' },
        { q: 'Why do backups need to be "test-restored" regularly?', options: ['To incur extra cost', 'A backup that has never been test-restored may be corrupt/incomplete, and you only find out when it is too late', 'It is required by law', 'To test the network'], answer: 1, explain: 'What has value is the ability to recover, not the existence of a backup.' },
      ],
    },

    /* ─────────────────────── PHASE 9 PROJECT ─────────────────────── */
    p9: {
      time: '18–26 hours', level: 'Capstone',
      project: true,
      goals: [
        'Package the Library API as an optimized, secure image; bring up the whole system with Compose',
        'Build a complete CI/CD pipeline: build, test, scan, push the image, deploy to staging with approval',
        'Deploy to local Kubernetes with probes, graceful shutdown, configuration/secrets, HPA, and rolling updates that drop no requests',
        'Compare JVM / AOT cache / native image using data, and draft a well-reasoned cloud deployment plan',
      ],
      blocks: [
        h('1. The brief'),
        p('Take the <strong>Library API</strong> (with isbn-service and notification-service) from "runs on the dev machine" to a system that is <strong>packaged, automatically deployed, and operable</strong> on Kubernetes, with measured evidence for your choices.'),

        h('2. Requirements'),
        h3('A. Packaging (lesson 64)'),
        ul([
          'A multi-stage Dockerfile for all three services: layered jar, JRE only in the run image, non-root user, <code>.dockerignore</code>, array-form <code>ENTRYPOINT</code>.',
          'A variant with an <strong>AOT cache</strong> (Java 25) whose training step uses <code>-Dspring.context.exit=onRefresh</code>, with the same base image in both stages.',
          'A build using <strong>Buildpacks</strong> (<code>spring-boot:build-image</code>) for comparison.',
          'A comparison table of Dockerfile / Buildpacks / AOT cache: image size, build time (first build and a build after changing a single line of code), startup time (average of 5 runs), the user it runs as.',
          'Vulnerability scanning (Trivy or equivalent) for every image; no unfixed CRITICAL findings (or an explanation); <strong>no secrets in any layer</strong> (verify with <code>docker history</code>).',
        ]),
        h3('B. Local environment (lesson 65)'),
        ul([
          '<code>compose.yaml</code> bringing up everything: the application, PostgreSQL, Redis, Kafka, Keycloak (realm import), isbn-service, notification-service; healthchecks + <code>depends_on: service_healthy</code>; publish only the necessary ports, bind infrastructure to <code>127.0.0.1</code>; pinned image versions; secrets via an uncommitted <code>.env</code>.',
          '<code>compose.observability.yaml</code> (lesson 62) merged with <code>-f</code>; one command to bring up the whole system, one to tear it down.',
          'Support for <code>spring-boot-docker-compose</code> when running from the IDE (dev profile only, excluded from the image).',
        ]),
        h3('C. CI/CD (lesson 66)'),
        ul([
          '<code>ci.yml</code>: Java 25 (Temurin) + Maven cache + <code>./mvnw -B verify</code> (including Testcontainers tests and contract tests), report upload, minimal <code>permissions</code>, <code>concurrency</code>, <code>timeout-minutes</code>.',
          '<code>publish.yml</code>: build the image → <strong>Trivy scan (fail on CRITICAL/HIGH with a fix available)</strong> → push to GHCR with the <strong>commit SHA</strong> tag and a version tag on <code>v*</code>; <code>packages: write</code> only where needed.',
          'Every third-party action is <strong>pinned by SHA</strong> (with a tag comment); <code>dependabot.yml</code> for <code>maven</code>, <code>github-actions</code>, <code>docker</code>; no interpolating <code>github.event.*</code> into <code>run:</code>; no <code>pull_request_target</code> with fork code.',
          '<code>deploy.yml</code>: automatic deployment to <strong>staging</strong> (a local/kind cluster running on the runner, or a real cluster if you have one) and <strong>production with an <code>environment</code> requiring reviewers</strong>; run smoke tests after deployment; the deployed image is <em>exactly the image that was built and scanned</em> (same digest).',
          'Branch protection for <code>main</code>: require green checks + review.',
        ]),
        h3('D. Kubernetes (lesson 67)'),
        ul([
          'Manifests for all three services using <strong>Kustomize</strong> (<code>base/</code> + <code>dev/</code>, <code>prod/</code> overlays differing in replica count, resources, image tag, hostname): Deployment, Service, ConfigMap, Ingress/Gateway, HPA, PodDisruptionBudget.',
          '<strong>Probes</strong>: readiness, liveness (no external dependencies), startup; <code>preStop</code> sleep; <code>terminationGracePeriodSeconds</code> large enough for <code>sleep + timeout-per-shutdown-phase</code>; <code>server.shutdown=graceful</code>.',
          '<strong>Configuration and secrets</strong>: ConfigMap via environment variables; Secret mounted as files and read with <code>configtree</code>; <em>never commit a real Secret</em> (use Sealed Secrets / External Secrets or create the Secret outside Git).',
          '<strong>Pod safety</strong>: <code>runAsNonRoot</code>, <code>readOnlyRootFilesystem</code> (+ <code>emptyDir</code> for <code>/tmp</code>), dropped capabilities, <code>allowPrivilegeEscalation: false</code>; requests/limits based on measurement (lessons 61–62), <code>MaxRAMPercentage</code>.',
          '<strong>Rolling update that drops no requests:</strong> run <code>hey</code> continuously while changing the image, with a result of 0 errors; <code>kubectl rollout undo</code> returns to the previous version within seconds (record the time).',
          '<strong>HPA</strong> works, and you can calculate the maximum total DB connections (Pods × pool) against <code>max_connections</code>.',
          'Prove it with failure scenarios: kill a Pod (the service keeps serving), a wrong tag (<code>ImagePullBackOff</code>), a missing Secret, OOMKilled: each failure has a diagnostic write-up.',
        ]),
        h3('E. Native image and comparison (lesson 68)'),
        ul([
          'Try building a native image for <strong>at least one service</strong> (preferably the smaller notification-service or isbn-service; the full Library API is a stretch challenge). Record every problem (hints, unsupported libraries) and how you handled it.',
          'A <strong>JVM / AOT cache / native</strong> comparison table for that service: build time, image size, startup time, RSS after startup and under load, throughput and p95/p99 under load (<code>hey</code>/<code>k6</code>, warmed up), diagnosability (is JFR available?).',
          'A data-backed conclusion: which service should use which configuration and why.',
        ]),
        h3('F. Cloud plan (lesson 69)'),
        ul([
          '<code>CLOUD-PLAN.md</code>: the chosen deployment model and the reasons; a production architecture diagram (edge, networking, application in 2 AZs, data, secrets, observability); IAM and workload identity; TLS; RPO/RTO + a backup/recovery plan (with a local PostgreSQL restore test done using <code>pg_dump</code>/restore); dev/staging/prod cost estimates and ways to reduce them; the biggest risks and mitigations.',
          'Optional: part of the infrastructure described as IaC (Terraform/OpenTofu or Pulumi) with a working <code>plan</code> (no <code>apply</code> needed).',
        ]),
        h3('G. Operations documentation'),
        ul([
          '<code>DEPLOYMENT.md</code>: how to build, run locally (Compose), deploy to the cluster, roll back, change configuration/secrets, check health, and the commonly used diagnostic <code>kubectl</code> commands.',
          '<code>RELEASE.md</code>: the release process (tagging, release notes, approvals, post-deployment monitoring, rollback criteria), with links to the lesson 62 dashboards and alerts.',
        ]),

        h('3. Suggested structure'),
        code(J`
library/
├── Dockerfile, Dockerfile.aot, .dockerignore
├── compose.yaml, compose.observability.yaml, .env.example
├── .github/
│   ├── workflows/  ci.yml  publish.yml  deploy.yml
│   └── dependabot.yml
├── k8s/
│   ├── base/       deployment.yaml service.yaml configmap.yaml hpa.yaml pdb.yaml ingress.yaml kustomization.yaml
│   └── overlays/   dev/  prod/  (kustomization.yaml + patch)
├── infra/          (optional) Terraform / OpenTofu / Pulumi
├── DEPLOYMENT.md, RELEASE.md, CLOUD-PLAN.md
└── benchmarks/     hey/k6 scripts + result tables (JVM / AOT / native)
`, { lang: 'text' }),

        h('4. Roadmap'),
        table(['Stage', 'Work to do', 'Suggested time'], [
          ['1', 'Dockerfile (layered, non-root), AOT cache, Buildpacks; comparison table; vulnerability scanning', '4 hours'],
          ['2', 'Full Compose + observability; <code>spring-boot-docker-compose</code>', '3 hours'],
          ['3', 'CI (<code>ci.yml</code>), publish with Trivy scanning, workflow hardening, Dependabot', '4 hours'],
          ['4', 'Kubernetes manifests (Kustomize), probes, graceful shutdown, Secret/ConfigMap, run on kind', '5 hours'],
          ['5', 'Zero-error rolling update, rollback, HPA, failure scenarios and diagnostic notes; <code>deploy.yml</code> with approval', '4 hours'],
          ['6', 'Native image experiment + comparison table; <code>CLOUD-PLAN.md</code>; operations documentation', '4 hours'],
        ]),

        h('5. Self-assessment criteria'),
        ul([
          'Clone onto a clean machine and <code>docker compose up -d</code> brings up the entire system; <code>docker compose down -v</code> cleans it up completely.',
          'Change a single line of code: the pipeline rebuilds and pushes the image within minutes, and the log shows that only the <code>application</code> layer was pushed anew.',
          'The image does not run as root; <code>docker history</code> reveals no secrets; Trivy reports no unhandled CRITICAL findings.',
          'Workflows have minimal <code>permissions</code>, actions are pinned by SHA, there is no script injection, and no <code>pull_request_target</code> with fork code.',
          'Change the image while <code>hey</code> is running: <strong>0 failed requests</strong>; <code>rollout undo</code> works; deleting a Pod does not interrupt the service.',
          'Liveness does not depend on the DB; when the DB is stopped, the Pod becomes <code>NotReady</code> (if readiness includes the DB) or stays Ready (if not) exactly as the documented design says, and is <strong>not</strong> mass-restarted.',
          'The JVM/AOT/native table has real data, analysis, and a conclusion; <code>CLOUD-PLAN.md</code> can answer "what if this AZ goes down?" and "how much will this cost per month?".',
          'No real secrets in Git (check <code>git log -p</code>) or in the image.',
        ]),
        h3('Extensions'),
        ul([
          'GitOps: install Argo CD or Flux on the local cluster and let a deployment configuration repository drive the cluster (lesson 66).',
          'Canary/blue-green deployment (Argo Rollouts or two Deployments + a Service) with automatic rollback when an error-rate alert fires (lesson 62).',
          'A lightweight service mesh or mTLS between services; a <code>NetworkPolicy</code> that allows only the necessary paths.',
          'A real cluster on a provider (within the free tier/a capped budget) with OIDC from GitHub Actions, then tear it all down when finished.',
          'Build a pipeline that automatically measures startup time and image size, and alerts on regressions.',
        ]),
      ],
      summary: [
        'The Library now has a complete path: code → tests → a scanned, secure image → an approved deployment → running on Kubernetes with probes, graceful shutdown, decoupled configuration, and fast rollback.',
        'Your choices (Dockerfile or Buildpacks, JVM or AOT or native, PaaS or K8s) have data and recorded reasons behind them.',
        'Phase 10 moves up to the architecture level: layered/hexagonal/clean, DDD, Spring Modulith, microservices, event-driven, system design.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

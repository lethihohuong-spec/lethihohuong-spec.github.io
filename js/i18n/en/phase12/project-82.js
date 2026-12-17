(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;
  // Backticks cannot be written inside a template literal: use §§§ and convert back.
  const md = (s) => s.replace(/§§§/g, '```');

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── PROJECT 5 (lesson 82) ───────────────────────── */
    82: {
      time: '12–20 hours', level: 'Capstone',
      project: true,
      goals: [
        'Turn a project into a professional GitHub repository: a README that runs in 5 minutes, a license, community docs, a clean history',
        'Generate, check, and publish OpenAPI documentation from code, so the API contract never drifts from reality',
        'Build a complete CI/CD pipeline: build + test, security scanning (CodeQL, dependency review, Dependabot), and image release with attestation',
        'Protect the main branch and the secrets store; self-assess through a stranger\'s eyes',
      ],
      blocks: [
        note('This lesson gathers everything "around the code" that turns a project into a product other people can trust. The GitHub and springdoc facts come from the official documentation I read on 2026-12-08; many long pages were truncated, so I marked <strong>[unconfirmed]</strong> wherever I only had a summary. Action versions and options change quickly: <strong>check the current documentation</strong> and <strong>pin actions by commit SHA</strong> (lesson 66). Which features are available for your repo also depends on your account type and repo type (public/private): check your own <em>Settings</em>.'),

        h('1. The brief'),
        p('Pick <strong>one</strong> of the projects you have built (78–81 or the final project of an earlier phase) and put it on GitHub as a <strong>public repository</strong> that meets the bar: "a stranger opens it and understands and runs it in 5 minutes, and trusts it in 15 minutes". The deliverable consists of: a clean repo, a README, a license, community docs, controlled OpenAPI, CI/CD, security scanning, branch protection, and a tagged release with an image on GHCR.'),
        warn('<strong>Pushing code to a public repo is hard to undo:</strong> the content can be copied, indexed, and cached even if you delete it afterwards. So you must <strong>audit for secrets and personal data BEFORE pushing</strong> (section 2), not after. If a secret was ever committed, <em>treat it as leaked</em>: revoke/rotate the key immediately, and do not rely only on rewriting history.'),

        h('2. Audit before going public'),
        table(['Check', 'How'], [
          ['<strong>Secrets in history</strong>', 'Browse <code>git log -p</code> for API keys, passwords, tokens, connection strings, private keys; check all branches and tags too; also use a secret scanner (for example gitleaks, trufflehog: general knowledge, I have not looked up their documentation)'],
          ['<strong>Files that should not be there</strong>', '<code>.env</code>, <code>*.pem</code>, <code>*.jks</code>, DB dumps, personal IDE config files, <code>target/</code>, logs, sample data containing real information; finish <code>.gitignore</code> before the first commit'],
          ['<strong>Sample configuration</strong>', 'Provide <code>.env.example</code>/<code>application-example.yml</code> with fake, commented values; every real secret comes from environment variables (lessons 32, 66)'],
          ['<strong>Personal data</strong>', 'Sample/seed data is entirely fake; no real emails, names, or phone numbers; screenshots do not reveal internal domain names or real data'],
          ['<strong>Third-party content</strong>', 'Do not put other people\'s copyrighted code/data/documents in the repo; credit the source and license of anything you reuse'],
          ['<strong>Commit history</strong>', 'Meaningful messages; no mass of "fix", "wip" commits hiding intent. Squashing <em>before the first public release</em> is acceptable; once public, do not rewrite the main branch history'],
          ['<strong>Keys and tokens already used</strong>', 'If any real key was ever in the repo/history: <strong>revoke it and issue a new one</strong>'],
        ]),
        ul([
          '<strong>Secret scanning</strong> runs automatically and for free on public repos (per GitHub documentation), scanning the entire Git history on every branch plus issues/PRs/discussions/wiki; secrets from some partners are reported to the provider instead of appearing in your alerts. <strong>Push protection for users</strong> is on by default on GitHub.com and blocks you from pushing secrets to public repos; <em>repo-level</em> push protection requires GitHub Secret Protection and is off by default. Do not treat this as a reason to relax your audit: they only recognize known <em>patterns</em>.',
        ]),

        h('3. README: the project\'s cover page'),
        p('Per GitHub documentation, the README is looked up in the hidden <code>.github</code> folder, the root, or <code>docs</code> (in that order of priority); content beyond 500 KiB is truncated. A typical README answers: what the project does, why it is useful, how to get started, where to get help, who maintains/contributes. The docs also advise that the README should contain only what is needed to get started and contribute; longer material goes in <code>docs/</code>/wiki.'),
        ul([
          '<strong>Relative links</strong> (<code>docs/CONTRIBUTING.md</code>, <code>/docs/adr/</code>): GitHub rewrites them per branch and they do not break in clones; the link text must be on a single line.',
          '<strong>Auto-generated table of contents:</strong> every rendered Markdown file has an "Outline" in the corner of the page; each heading has an automatic anchor: no need to write a table of contents yourself.',
          '<strong>Mermaid diagrams</strong> render directly on GitHub (in Markdown files, issues, PRs, wikis, discussions): use a code block with the <code>mermaid</code> identifier. An architecture diagram in text form lives in Git and can be <em>reviewed</em> like code, which beats a screenshot. The docs warn that third-party Mermaid plugins may cause errors.',
          '<strong>Workflow status badge:</strong> <code>https://github.com/OWNER/REPO/actions/workflows/FILE-NAME.yml/badge.svg</code> (you can add <code>?branch=…</code>, <code>?event=push</code>); by default it shows the default branch. Badges of private repos are not accessible from outside.',
          '<strong>The most important section is "Run in 5 minutes"</strong>, containing only commands that can be copied and run verbatim, plus the prerequisites (Docker, JDK). This is the part an evaluator tries first: if it is broken, they will not read on.',
        ]),
        code(md(J`
# DocChat — Q&A over your own documents (Spring Boot 4 · Java 25)

[![CI](https://github.com/OWNER/REPO/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/REPO/actions/workflows/ci.yml)
[![CodeQL](https://github.com/OWNER/REPO/actions/workflows/codeql.yml/badge.svg)](https://github.com/OWNER/REPO/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> One sentence: what the app does, for whom, and what makes it different. (e.g. "Multi-tenant RAG, verifiable citations, no leakage between organizations")

![Demo](docs/images/demo.gif)

## Run in 5 minutes

Requirements: Docker 27+ (or whichever version you have tested), ports 8080 and 5432 free.

§§§bash
git clone https://github.com/OWNER/REPO.git && cd REPO
cp .env.example .env            # sample values for a learning environment; do NOT use in production
docker compose up -d --wait
curl -s http://localhost:8080/actuator/health
# API docs: http://localhost:8080/swagger-ui.html
§§§

## Architecture

§§§mermaid
flowchart LR
  Client --> API[API (Spring Boot)]
  API --> DB[(PostgreSQL + pgvector)]
  API --> Kafka[[Kafka]]
  Kafka --> Worker[Ingestion worker]
§§§

Rationale for the main decisions: see [docs/adr](docs/adr/) (for example [ADR-0002: modular monolith](docs/adr/0002-modulith.md)).

## Tech stack
Java 25 · Spring Boot 4 · PostgreSQL · Flyway · Testcontainers · Docker · GitHub Actions

## Development
- Run tests: ./mvnw verify  (needs Docker for Testcontainers)
- Directory layout, conventions: [CONTRIBUTING.md](CONTRIBUTING.md)
- Security & reporting vulnerabilities: [SECURITY.md](SECURITY.md)

## Known limitations and what I would do differently
(Be honest: this list makes the repo more trustworthy, not less.)

## License
MIT — see [LICENSE](LICENSE).
`), { lang: 'text', title: 'README.md (suggested skeleton)' }),
        tip('The "Known limitations and what I would do differently" section is what sets apart the profile of someone who understands the work: it shows you can see your own weaknesses (and have measured them, lesson 75), instead of showing off a "perfect" system.'),

        h('4. License and community docs'),
        table(['File', 'Location recognized by GitHub', 'Notes'], [
          ['<code>LICENSE</code> (<code>.txt</code>, <code>.md</code>, <code>.rst</code>)', 'Repo root', 'There is no way to have a default license in the <code>.github</code> repo: every repo must have its own LICENSE. GitHub detects it using Licensee, comparing against a short list of known licenses: <strong>keep the LICENSE file simple</strong> (verbatim); put anything complicated in the README'],
          ['<code>CONTRIBUTING.md</code>', 'Root, <code>docs/</code> or <code>.github/</code> (<code>.github</code> takes priority, then root, then <code>docs</code>)', 'GitHub links to it when opening an issue/PR; state how to run tests, commit/branch conventions, how to submit a PR'],
          ['<code>CODE_OF_CONDUCT.md</code>', 'Root, <code>docs/</code> or <code>.github/</code>', 'Can be added from a GitHub template; the community profile counts it only if the file is non-empty'],
          ['<code>SECURITY.md</code>', 'Root, <code>docs/</code> or <code>.github/</code>', 'State which versions are supported and <strong>how to report vulnerabilities privately</strong> (not through public issues)'],
          ['Issue templates (<code>.md</code> or <code>.yml</code> form)', '<code>.github/ISSUE_TEMPLATE/</code> (default branch)', 'Counts toward the community profile when it has <code>name:</code> + <code>about:</code> (md) or <code>name:</code> + <code>description:</code> (form); labels declared in the template must already exist; <code>config.yml</code> customizes the chooser'],
          ['PR template (<code>pull_request_template.md</code>)', 'Root, <code>docs/</code> or <code>.github/</code>', 'Checklist: tests added, docs, breaking changes'],
        ]),
        ul([
          '<strong>Choosing a license is your decision</strong> (this is not legal advice). Per GitHub documentation: <em>without a license, default copyright law applies</em>: the author retains all rights and nobody may reproduce, distribute, or create derivative works; GitHub users can still view and fork under the Terms of Service. For a portfolio project that you want others to reuse, common licenses such as MIT or Apache-2.0 are typically chosen; read the terms carefully, and check what the dependencies you use require (for example copyleft licenses) before deciding.',
          '<strong>The default <code>.github</code> repo</strong> (public, named <code>.github</code>) lets you share CODE_OF_CONDUCT, CONTRIBUTING, SECURITY, and issue/PR templates across all of your account\'s repos that have no file of their own: useful when you have many portfolio repos. If a repo has its own valid issue templates, the default ones are <em>not</em> used.',
          'Check progress on the <em>Insights → Community standards</em> tab (the community profile) [menu names may change: check in your own UI].',
        ]),

        h('5. OpenAPI: an API contract generated from code and kept under control'),
        h3('5.1. springdoc for Spring Boot 4'),
        table(['Spring Boot', 'springdoc-openapi', 'Notes'], [
          ['<strong>4.x</strong>', '<strong>3.x</strong> (latest version I saw: <strong>3.2.1</strong>; the example in the README still says 3.2.0)', 'From 3.2.1 it runs on <strong>Jackson 3</strong>'],
          ['3.x', '2.x (2.10.1 was the last version I saw)', 'The older line for Boot 3'],
          ['2.x and 1.x', '1.8.0', 'Open-source support has ended'],
        ]),
        code(J`
<dependency>
  <groupId>org.springdoc</groupId>
  <artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>     <!-- Swagger UI + API docs (MVC). If you only need JSON/YAML: ...-webmvc-api -->
  <version>3.2.1</version>                                         <!-- check the latest version when you do this -->
</dependency>
`, { lang: 'xml' }),
        ul([
          '<strong>Default URLs:</strong> UI at <code>/swagger-ui.html</code>, JSON at <code>/v3/api-docs</code>, YAML at <code>/v3/api-docs.yaml</code>. Change them with <code>springdoc.swagger-ui.path</code> and <code>springdoc.api-docs.path</code>; disable with <code>springdoc.api-docs.enabled=false</code> and <code>springdoc.swagger-ui.enabled=false</code>.',
          '<strong>Limiting scope:</strong> <code>springdoc.packagesToScan</code> and <code>springdoc.pathsToMatch</code> (the docs write them in camelCase; the kebab-case form probably works too thanks to relaxed binding, but I have not confirmed it); <code>@Hidden</code> hides an endpoint. <strong>Do not let internal admin endpoints leak into the public docs.</strong>',
          '<strong>Behind a proxy</strong>, remember to configure forwarded headers so the URLs in the docs are right (<code>server.forward-headers-strategy=framework</code>; the springdoc page says that with Boot 4.2 you use <code>server.request.header.forwarded.strategy=framework</code>: lesson 69).',
          '<strong>Specification version:</strong> the latest OpenAPI Specification I saw is <strong>3.2.1</strong> (2026-09-10), but the springdoc README only states support for <strong>OpenAPI 3.0 and 3.1</strong>: the generated file will be 3.0/3.1; your tools (linting, client generation) must be able to read that version.',
          '<strong>Documenting errors and security:</strong> declare a JWT bearer scheme (springdoc allows <code>@OpenAPIDefinition</code> + <code>@SecurityScheme</code> on a Spring bean, or an <code>OpenAPI</code> bean; the Swagger annotation package is usually <code>io.swagger.v3.oas.annotations</code> but I have <em>not confirmed it from the documentation I read</em>, so check); describe error codes with the Problem Details schema (lesson 34); add example values to schemas; use <code>@Operation(summary=…)</code> in moderation: let DTO/method names speak for themselves, and do not sprinkle annotations to the point of hiding the code.',
        ]),
        code(J`
// Declare JWT bearer security for the docs (a common form; check the annotation names in the springdoc/Swagger docs for the version you use)
@Configuration
@OpenAPIDefinition(info = @Info(title = "DocChat API", version = "1.0.0", description = "Q&A over your own documents"))
@SecurityScheme(name = "bearerAuth", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
class OpenApiConfig { }
`),
        h3('5.2. Keep the contract from drifting: commit the OpenAPI file and check it in CI'),
        p('The live document at <code>/v3/api-docs</code> always matches the code, but <strong>nobody can review its changes</strong>. A better way: generate a <code>docs/openapi.yaml</code> file, <strong>commit it to Git</strong>, and have CI fail when the committed file differs from the code. Every API change becomes a change visible in the PR.'),
        code(J`
// Contract generate/check test: no dependency on a Maven plugin (I have not confirmed the springdoc plugin coordinates)
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class OpenApiContractTest {

    @Autowired MockMvc mvc;

    @Test
    void committedOpenApiMatchesCode() throws Exception {
        String generated = mvc.perform(get("/v3/api-docs.yaml"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        Path committed = Path.of("docs/openapi.yaml");
        if (Boolean.getBoolean("openapi.update")) {                       // ./mvnw test -Dopenapi.update=true to update deliberately
            Files.writeString(committed, generated);
            return;
        }
        assertThat(generated).isEqualToIgnoringNewLines(Files.readString(committed));   // drift → the PR must fix the file (and the reviewer sees the change)
    }
}
`),
        ul([
          'The names of the test annotations (<code>@AutoConfigureMockMvc</code>, <code>MockMvc</code> or <code>MockMvcTester</code>/<code>RestTestClient</code>) depend on your Boot 4 version (lesson 59): adjust to your project. Make sure the YAML string is <em>stable</em> (key order) to avoid false drift reports.',
          '<strong>Detecting breaking changes:</strong> compare the PR\'s <code>docs/openapi.yaml</code> with the main branch. Tools like <strong>vacuum</strong> have a <code>change-detection</code> command in their command list; I have not read the installation/usage details. If you do not use a tool, at minimum the reviewer must read the diff of the OpenAPI file.',
          'springdoc also has a <strong>Maven plugin</strong> that generates the file at build time (documented in section 7.1 of the main page; <em>I have not read the coordinates, version, or configuration</em>, see springdoc.org/plugins.html). The test approach above is the plugin-independent option.',
          '<strong>Spring Framework 7 API versioning</strong> (<code>ApiVersionConfigurer</code>, the <code>version</code> attribute on mappings) appears only as a summary in the report I received, and I have <em>not confirmed</em> that springdoc 3.x understands the new <code>version</code> attribute. If you use it, check that the generated OpenAPI reflects the versions correctly.',
        ]),
        h3('5.3. Contract linting'),
        table(['Tool', 'What it is', 'How to run it (per documentation/README)'], [
          ['<strong>Spectral</strong> (Stoplight)', 'A JSON/YAML linter driven by rulesets, supporting OpenAPI (the README lists v2, v3.0, v3.1, and 3.2 in another place)', '<code>npm install -g @stoplight/spectral-cli</code>; create <code>.spectral.yaml</code> with <code>extends: ["spectral:oas"]</code>; <code>spectral lint docs/openapi.yaml</code>. Docker: <code>stoplight/spectral</code>. There is a GitHub Action <code>stoplightio/spectral-action</code>. Telemetry can be disabled with <code>DO_NOT_TRACK=1</code>'],
          ['<strong>vacuum</strong> (quobix)', 'A fast OpenAPI/AsyncAPI/JSON Schema linter written in Go; has an OWASP ruleset; commands <code>lint</code>, <code>report</code>, <code>change-detection</code>…', 'Has a GitHub Action; I have not read the install/getting-started page: see their documentation'],
        ]),
        h3('5.4. Generating code from the contract (contract-first, optional)'),
        ul([
          '<strong>OpenAPI Generator</strong> (<code>org.openapitools:openapi-generator-maven-plugin</code>) has a <code>spring</code> generator (server stubs) and clients; Docker: <code>openapitools/openapi-generator-cli</code>. The README mentions master version 7.29.0 but elsewhere the latest stable is 7.28.0: <em>check Maven Central</em>. I have not confirmed the <code>interfaceOnly</code> option; list options with <code>config-help -g spring</code>. Support for OpenAPI 3.1/3.2 is unconfirmed.',
          '<strong>Which direction to choose?</strong> Code-first (springdoc, as above) is simple and enough for APIs where you own both sides; contract-first fits when several teams agree on the contract up front (combined with contract tests, lesson 60). Do not do both for the same API.',
        ]),
        h3('5.5. Publishing the docs'),
        ul([
          'The simple way: the README links to <code>docs/openapi.yaml</code> (GitHub renders YAML) and explains how to run Swagger UI locally via Compose.',
          '<strong>GitHub Pages</strong> (free for public repos) to publish a static rendering: use a separate workflow with <code>actions/configure-pages@v5</code>, <code>actions/upload-pages-artifact@v4</code>, <code>actions/deploy-pages@v4</code>, permissions <code>pages: write</code> + <code>id-token: write</code> (and <code>contents: read</code>), <code>environment: github-pages</code>; you must set the publishing source to "GitHub Actions" in Settings (a separate guide page, which I have not read). The part that <em>renders YAML into a static HTML page</em> needs a tool (Swagger UI dist, Redoc…): I have not researched it, so pick one and check its license/usage. A Pages artifact must be a gzip containing a single tar, under 10 GB, with no symlinks/hardlinks.',
          '<strong>Do not publish docs of an internal system to the Internet</strong> without checking which endpoints are exposed (an API description is a map for attackers): publish only what is genuinely a public API.',
        ]),

        h('6. CI/CD'),
        p('Building on lesson 66: here we split into small workflows, each with one purpose, <strong>minimal permissions</strong> at the workflow level, and <strong>unique job names</strong> across workflows (GitHub documentation notes that duplicate job names make required check results ambiguous).'),
        warn('<strong>Action versions:</strong> the tags I saw in the documentation today: <code>actions/checkout@v6</code>, <code>github/codeql-action/*@v4</code>, <code>actions/dependency-review-action@v5</code>, <code>actions/attest@v4</code>, <code>actions/configure-pages@v5</code>, <code>actions/upload-pages-artifact@v4</code>, <code>actions/deploy-pages@v4</code>. They change, and the documentation is inconsistent in places (lesson 66). <strong>Pin by commit SHA with the tag in a comment</strong> and let Dependabot update them.'),
        h3('6.1. ci.yml: build + test'),
        code(J`
name: CI
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read                          # minimal permissions for the whole workflow

concurrency:
  group: ci-§{{ github.workflow }}-§{{ github.ref }}
  cancel-in-progress: true

jobs:
  build-test:                             # UNIQUE JOB NAME across the whole repo (used as the "required check")
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@<SHA>      # v6 — pin the SHA
      - uses: actions/setup-java@<SHA>    # see lesson 66: tags in the docs are inconsistent
        with:
          distribution: temurin
          java-version: '25'
          cache: maven
      - name: Build & test (Testcontainers needs Docker, available on Ubuntu runners)
        run: ./mvnw -B verify
      - name: Upload test reports
        if: failure()
        uses: actions/upload-artifact@<SHA>
        with:
          name: surefire-reports
          path: target/surefire-reports
`, { lang: 'yaml', title: '.github/workflows/ci.yml' }),
        h3('6.2. CodeQL: scanning the source code'),
        ul([
          'The language identifier for Java/Kotlin is <code>java-kotlin</code> (or <code>java</code>/<code>kotlin</code>). The CodeQL page says Java <strong>7 to 26</strong> is analyzed and standard features of Java 8–26 are understood, but <strong>preview/incubator features are not supported</strong>: if your code enables Java preview features, CodeQL may not understand that part.',
          '<strong>Build modes for Java:</strong> <code>none</code> (no build needed, the default for Java-only repos; can be less accurate if code is generated at build time), <code>autobuild</code> (looks for Gradle, then Maven, then Ant; if both are present Gradle wins) or <code>manual</code>. Kotlin supports only <code>autobuild</code>/<code>manual</code>; if Kotlin is present, the default setup uses <code>autobuild</code>.',
          '<strong>Query suites:</strong> <code>default</code> (high precision, runs by default), <code>security-extended</code> (adds queries of lower precision/severity), <code>security-and-quality</code> (adds maintainability/reliability; via advanced setup). <strong>Requirement:</strong> advanced setup needs GitHub Actions enabled and a public repo (or GitHub Code Security).',
        ]),
        code(J`
name: CodeQL
on:
  push:
    branches: [main]
  pull_request:
  schedule:
    - cron: '17 3 * * 1'                  # weekly: catch new vulnerabilities in the queries

permissions:
  contents: read

jobs:
  codeql-analyze:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      security-events: write              # write scan results [docs: from a summary, verify]
    steps:
      - uses: actions/checkout@<SHA>
      - uses: actions/setup-java@<SHA>
        with: { distribution: temurin, java-version: '25' }
      - uses: github/codeql-action/init@<SHA>        # v4
        with:
          languages: java-kotlin
          build-mode: none
          queries: security-extended
      - uses: github/codeql-action/analyze@<SHA>     # v4
`, { lang: 'yaml', title: '.github/workflows/codeql.yml' }),
        h3('6.3. Dependency review and Dependabot'),
        code(J`
name: Dependency Review
on: [pull_request]
permissions:
  contents: read
jobs:
  dependency-review:                      # public repos only (or with GitHub Advanced Security)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<SHA>
      - uses: actions/dependency-review-action@<SHA>      # v5
        with:
          fail-on-severity: high          # the default is low; choose deliberately
`, { lang: 'yaml', title: '.github/workflows/dependency-review.yml' }),
        code(J`
# .github/dependabot.yml  — version updates; the ecosystem values below come from a documentation summary [verify]
version: 2
updates:
  - package-ecosystem: "maven"
    directory: "/"
    schedule:
      interval: "weekly"
  - package-ecosystem: "github-actions"        # updates the 'uses:' references in workflows
    directory: "/"
    schedule:
      interval: "weekly"
  - package-ecosystem: "docker"
    directory: "/"
    schedule:
      interval: "weekly"
`, { lang: 'yaml' }),
        ul([
          '<strong>Dependabot alerts</strong> watch the default branch and notify when a new advisory appears (only GitHub-reviewed advisories; archived repositories are not scanned; for GitHub Actions only actions with semver versions). <strong>Security updates</strong> (need the dependency graph + alerts) open a PR for every alert that has a fix. <strong>Version updates</strong> are enabled by committing <code>dependabot.yml</code> (required keys: <code>version: 2</code>, <code>updates</code>, <code>package-ecosystem</code>, <code>directory</code>, <code>schedule.interval</code>); the default cooldown for version updates is 3 days, which does not apply to security updates.',
          '<strong>Do not auto-merge dependency PRs without green tests;</strong> require green CI (section 7) so Dependabot PRs are verified like any other PR.',
        ]),
        h3('6.4. Release: tag → image on GHCR → attestation → release'),
        ul([
          '<strong>Releases are based on Git tags</strong>; only people with write access can manage them; GitHub automatically adds zip/tar source files; at most 1000 assets per release, each file under 2 GiB.',
          '<strong>Auto-generated notes:</strong> the "Generate release notes" button lists merged PRs and contributors; group them with <code>.github/release.yml</code> (<code>changelog.categories[*].title</code> + <code>labels</code>, <code>exclude.labels</code>…). Label your PRs (<code>enhancement</code>, <code>breaking-change</code>, <code>dependencies</code>…) so the notes are meaningful.',
          '<strong>GHCR:</strong> name <code>ghcr.io/NAMESPACE/IMAGE:TAG</code>; <strong>the first publish is private by default</strong>, change visibility in the package settings if you want it public; publishing from a workflow with <code>GITHUB_TOKEN</code> automatically links the package to the repo; when pushing from the CLI, add <code>LABEL org.opencontainers.image.source=https://github.com/OWNER/REPO</code> to the Dockerfile (along with <code>…description</code> up to 512 characters, <code>…licenses</code> as SPDX); a linked package inherits the repo\'s permissions. CLI authentication needs a <em>classic</em> PAT with <code>write:packages</code>; image names are lowercase (lesson 66).',
          '<strong>Attestation</strong> (<code>actions/attest@v4</code>): a signed certification of the build\'s provenance (workflow, repo, commit SHA, triggering event…); on its own it reaches "SLSA v1.0 Build Level 2"; public repos use the Sigstore Public Good Instance with a public transparency log. The docs warn: an attestation does <em>not</em> guarantee the artifact is safe, it only proves where it was built from.',
        ]),
        code(J`
name: Release
on:
  push:
    tags: ['v*']

permissions:
  contents: read

jobs:
  publish-image:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write                     # push to GHCR
      id-token: write                     # attestation (OIDC)
      attestations: write
    steps:
      - uses: actions/checkout@<SHA>
      - uses: docker/login-action@<SHA>
        with:
          registry: ghcr.io
          username: §{{ github.actor }}
          password: §{{ secrets.GITHUB_TOKEN }}
      - id: build
        uses: docker/build-push-action@<SHA>
        with:
          context: .
          push: true
          tags: ghcr.io/§{{ github.repository }}:§{{ github.ref_name }}     # [GHCR requires lowercase names: handle this if OWNER has uppercase letters]
      - uses: actions/attest@<SHA>        # v4
        with:
          subject-name: ghcr.io/§{{ github.repository }}      # WITHOUT the tag
          subject-digest: §{{ steps.build.outputs.digest }}
          push-to-registry: true
`, { lang: 'yaml', title: '.github/workflows/release.yml (abridged: add a Trivy scan step before pushing, as in lesson 66)' }),
        code(J`
# Users verify the image was built from the right repo/workflow
gh attestation verify oci://ghcr.io/OWNER/IMAGE:TAG -R OWNER/REPO
`, { lang: 'bash' }),
        note('Manual procedure for the first release: (1) merge everything into <code>main</code> with green CI; (2) update the CHANGELOG/version; (3) <code>git tag v1.0.0 && git push origin v1.0.0</code>; (4) the Release workflow runs; (5) create the Release on GitHub from the tag with "Generate release notes", attaching the jar if you like; (6) try installing the image following the README on a clean machine. Using <code>gh release create</code> with the option to generate notes automatically is the command-line way according to general knowledge (I did not look up its documentation).'),

        h('7. Protecting the main branch'),
        p('Goal: nobody (including you when tired) pushes code that has not passed CI straight into <code>main</code>. GitHub has <strong>rulesets</strong> (new) and classic <strong>branch protection</strong>, which can be layered. Rules per the documentation:'),
        table(['Rule', 'Effect', 'Notes'], [
          ['<strong>Require a pull request before merging</strong>', 'Forces changes through a PR; optional number of reviewers, dismissing stale approvals on new commits, code owner review, the last pusher cannot approve their own, all conversations must be resolved', 'Alone in a personal repo: you cannot approve yourself, so you may only need a PR + required checks'],
          ['<strong>Require status checks to pass</strong>', 'Must pass <code>build-test</code>, <code>codeql-analyze</code>, <code>dependency-review</code>; strict mode ("branch must be up to date") or loose', 'Job names are unique across workflows'],
          ['<strong>Require linear history</strong>', 'Only allows squash or rebase merges', '<code>main</code> history stays tidy, one meaningful commit per PR'],
          ['<strong>Block force pushes</strong> · <strong>Restrict deletions</strong>', 'Forbid overwriting history and deleting the branch', 'Enabled by default in rulesets'],
          ['<strong>Require code scanning results</strong>', 'Blocks merging based on the severity of CodeQL alerts', 'Requires code scanning to be set up'],
          ['<strong>Require signed commits</strong>', 'Only accepts signed commits', 'Optional; you need to set up commit signing'],
        ]),
        ul([
          'Path: <em>Settings → Rulesets → New ruleset → New branch ruleset</em> (branch patterns use fnmatch; you can import a ready-made ruleset from <code>github/ruleset-recipes</code>); or <em>Settings → Branches → Add classic branch protection rule</em>. A repo has at most 75 rulesets; when several rulesets apply, <em>the strictest version of each rule wins</em>. Rulesets also have an <em>Evaluate</em> status to try them before enforcing (per the ruleset creation page).',
          '<strong>Bypass:</strong> rulesets allow a bypass list (repo admins, roles, teams, GitHub Apps, Dependabot); with classic branch protection, a bypass list can only be added when the repo belongs to an organization, and <em>admins can still bypass by default</em> unless you choose "Do not allow bypassing the above settings". For a portfolio project, blocking yourself too is a way to practice discipline.',
          '<strong>Availability by plan:</strong> in the pages I read I did <em>not</em> find a statement that rulesets/branch protection are free for public repos on a personal Free account; some features (such as organization-wide rulesets) are for Team/Enterprise. <strong>Open your own repo\'s Settings</strong> to see what you have.',
          '<strong>The chain is on:</strong> after enabling, try pushing straight to <code>main</code> and opening a PR with a red test: both must be blocked. A rule you have not tested is a rule that does not exist.',
        ]),

        h('8. Repo security: summary'),
        table(['Layer', 'Tool', 'State to reach'], [
          ['Secrets', 'Manual audit + secret scanning + push protection', 'No secrets in the repo; secret alerts = 0 or revoked'],
          ['Dependencies', 'Dependabot alerts + security updates + version updates; dependency review on PRs', 'No unaddressed high-severity vulnerabilities; dependency PRs go through CI'],
          ['Source code', 'CodeQL (<code>security-extended</code>) weekly and on every PR', 'Alerts are triaged and fixed/dismissed with a recorded reason'],
          ['Build supply chain', 'SHA-pinned actions; minimal workflow permissions; attestation for the image', 'No unpinned actions; <code>permissions</code> declared in every workflow'],
          ['Process', 'Ruleset protecting <code>main</code>; SECURITY.md', 'A private vulnerability reporting channel and an expected response time exist'],
        ]),
        warn('<strong>Security of the workflow itself:</strong> do not interpolate <code>github.event.*</code> (PR titles, branch names…) into <code>run:</code>; do not use <code>pull_request_target</code> with code from forks; secrets must not be printed to logs; <code>GITHUB_TOKEN</code> should get only the permissions it needs (lesson 66). A public repo being attacked through CI by a malicious PR from a fork is a real incident.'),

        h('9. Check through "a stranger\'s eyes"'),
        ol([
          '<strong>Clean machine:</strong> clone the repo into a folder/machine/container without your personal configuration; follow the README <em>exactly</em>, skipping no step. Time it.',
          '<strong>Ask someone else</strong> (a classmate, a colleague) to do the same without asking you. Record every place they stumble: those are README bugs.',
          '<strong>Read the README like a recruiter:</strong> in the first 30 seconds, do you understand what the project is, what is different about it, and whether it runs? Does a demo image/GIF help?',
          '<strong>Read the repo like a maintainer:</strong> is the structure easy to understand, do the ADRs explain "why", do tests run with one command, is the commit history readable?',
          '<strong>Read like an attacker:</strong> what does the OpenAPI doc expose, are the workflows vulnerable, did any secret slip in, could a sample password easily be mistakenly used in production?',
        ]),

        h('10. Presenting your project portfolio'),
        ul([
          '<strong>Repo description and topics</strong> in the About section: one clear sentence + a few topics (<code>spring-boot</code>, <code>java</code>, …); pin your best repos on your profile (how to set this up and the "profile README" feature are outside the pages I read, except that the README of the <code>&lt;username&gt;/&lt;username&gt;</code> repo shows on the profile).',
          '<strong>Few but good:</strong> two or three fully finished repos (README, tests, CI, ADRs, measurements) are worth more than ten abandoned ones. For abandoned repos, archive them or state their status clearly.',
          '<strong>Tell the technical story:</strong> each project should have a paragraph about <em>the hardest problem you faced</em> (concurrent inventory, leakage between tenants, a stuck saga…), how you measured, solved it, and what you learned: this is the part recruiters remember.',
          '<strong>Live demo:</strong> only once you have set a limited budget and cost alerts, disabled dangerous endpoints, and <em>not</em> left real data in it (lessons 69, 75). A demo that gets abused, spikes the bill, or leaks data does more harm than no demo.',
        ]),

        h('11. Self-assessment rubric'),
        table(['Category', 'Weight', 'Passes when'], [
          ['<strong>README & a stranger can run it</strong>', '25%', 'Runs in 5 minutes on a clean machine (tried by someone else); has architecture (Mermaid), known limitations, ADR links'],
          ['<strong>OpenAPI</strong>', '15%', 'Generated from code, file committed and CI checks for drift; lint passes; security scheme + error descriptions; no internal endpoints exposed'],
          ['<strong>CI/CD</strong>', '20%', 'Build + test green on a clean runner; minimal permissions; SHA-pinned actions; tag-based release to GHCR with attestation (<code>gh attestation verify</code> succeeds)'],
          ['<strong>Repo security</strong>', '20%', 'No secrets in history; CodeQL + dependency review + Dependabot working; secret scanning enabled; ruleset blocks direct pushes and red PRs (tested)'],
          ['<strong>Community docs & license</strong>', '10%', 'Valid LICENSE (recognized by GitHub), CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, issue/PR templates; complete community profile'],
          ['<strong>Presentation</strong>', '10%', 'Description + topics, demo/screenshots, clean commit history, a first release with meaningful notes'],
        ]),
        h3('Extensions'),
        ul([
          'Publish static API docs to GitHub Pages with a separate workflow and verify via the public URL.',
          'Add an SBOM (attestation supports SBOM records; the docs mention <code>anchore-sbom-action</code> to generate one) and scan the image with Trivy before release (lesson 66).',
          'Set up a default <code>.github</code> repo for shared community files.',
          'Contract-test against a fake consumer (Pact, lesson 60) running in CI.',
          'Automate release notes by PR labels, with a <code>.github/release.yml</code> grouping "Breaking Changes", "Features", "Dependencies".',
        ]),
      ],
      summary: [
        'A public repo is a product: the README answers "what it does / how to run it" in 5 minutes (Mermaid, badges, relative links), a clear license, SECURITY/CONTRIBUTING/CODE_OF_CONDUCT/issue-PR templates; audit for secrets and personal data BEFORE going public.',
        'OpenAPI: springdoc 3.x for Boot 4 (Jackson 3); commit <code>docs/openapi.yaml</code> and let a test/CI flag drift; lint with Spectral/vacuum; publish only the public API portion; unconfirmed details (Maven plugin, annotation package names, API versioning) need cross-checking.',
        'CI/CD splits into small workflows, minimal permissions, unique job names, SHA-pinned actions: <code>ci.yml</code>, CodeQL (<code>java-kotlin</code>, no preview feature support), dependency review, Dependabot, release by tag → GHCR → <code>actions/attest</code>.',
        'Protect <code>main</code> with a ruleset (PR, status checks, linear history, block force push) and actually test it; check through "a stranger\'s eyes"; present few but good projects, tell the technical story, and be honest about limitations.',
      ],
      exercises: [
        { title: 'Milestone 1: audit and clean the repo', desc: 'Browse <code>git log -p</code> for secrets and personal data, run a secret scanner, finish <code>.gitignore</code>, add <code>.env.example</code>, replace sample data with fake data. If you find any real key: revoke it and issue a new one before continuing.', hint: 'Check all branches, tags, and screenshots in docs too.' },
        { title: 'Milestone 2: README and community docs', desc: 'Write the README following the skeleton (5-minute run, Mermaid, badges, known limitations), add LICENSE (the verbatim text of the license you chose), CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, issue and PR templates. Check the Community standards page.', hint: 'Keep LICENSE verbatim so GitHub can recognize it.' },
        { title: 'Milestone 3: controlled OpenAPI', desc: 'Add springdoc 3.x, declare the JWT scheme, describe Problem Details; write a test that generates/compares <code>docs/openapi.yaml</code>; add a Spectral lint step to CI. Deliberately change a DTO and watch CI flag the drift; hide internal endpoints with <code>@Hidden</code> or <code>pathsToMatch</code>.', hint: 'Make sure key order is stable to avoid false drift reports.' },
        { title: 'Milestone 4: CI/CD and security scanning', desc: 'CI workflow, CodeQL (<code>security-extended</code>), dependency review, <code>dependabot.yml</code> (maven, github-actions, docker). Pin every action by SHA, declare minimal <code>permissions</code>, give jobs unique names. Record the first CodeQL alert and how you handled it.', hint: 'Use Dependabot to update the pinned SHAs.' },
        { title: 'Milestone 5: release', desc: 'Add <code>.github/release.yml</code>, a Release workflow (tag → build → GHCR → attestation), create the <code>v1.0.0</code> tag, and create a Release with auto-generated notes. Verify with <code>gh attestation verify</code> and pull the image to run it following the README.', hint: 'Remember the <code>org.opencontainers.image.source</code> LABEL and set the package visibility if you want it public.' },
        { title: 'Milestone 6: branch protection and stranger check', desc: 'Create a ruleset for <code>main</code> (PR, required status checks, linear history, block force push). Try pushing straight to main and opening a PR with a red test to confirm they are blocked. Finally, ask someone else to clone and run following the README; record every place they stumble and fix it.', hint: 'If rulesets are not available for your account, note that and use branch protection or process discipline instead.' },
      ],
      quiz: [],
    },

  });
})();

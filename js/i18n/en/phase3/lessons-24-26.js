(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 24 ───────────────────────── */
    24: {
      time: '100 min', level: 'Intermediate',
      goals: [
        'Read and write pom.xml / build.gradle.kts for a Java 25 project',
        'Understand the Maven build lifecycle and dependency scopes',
        'Manage versions consistently with properties, dependencyManagement and BOMs',
        'Organize multi-module projects; use profiles; diagnose dependency conflicts',
        'Compare Maven and Gradle to choose the right tool',
      ],
      blocks: [
        h('1. What problem does a build tool solve?'),
        p('You cannot type <code>javac</code> by hand for a project with 500 classes and 40 external libraries. A build tool handles four jobs: <strong>compiling</strong>, <strong>dependency management</strong> (downloading libraries and the libraries they depend on), <strong>running tests</strong> and <strong>packaging</strong> (jar), all in the same way on your machine, your teammates\' machines and CI.'),
        table(['', 'Maven', 'Gradle'], [
          ['Configuration', 'Declarative XML (<code>pom.xml</code>)', 'Kotlin/Groovy code (<code>build.gradle.kts</code>)'],
          ['Philosophy', 'Strict conventions, little customization, easy to read', 'Flexible, powerful, requires discipline'],
          ['Large build speed', 'Slower, less caching', 'Faster: incremental builds, build cache, daemon'],
          ['Spring ecosystem', 'Very common, the default in Spring Initializr', 'Also fully supported'],
          ['When to choose', 'Teams that need uniform conventions, mid-sized projects', 'Large monorepos, heavily customized builds, Android'],
        ]),
        note('This course uses <strong>Maven</strong> as the main tool (almost all Spring Boot documentation starts with Maven) and includes a Gradle section so you can read it when you run into it.'),

        h('2. Maven: pom.xml'),
        code(J`
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <!-- Unique coordinates of the artifact: groupId : artifactId : version -->
  <groupId>com.example</groupId>
  <artifactId>library</artifactId>
  <version>1.0.0-SNAPSHOT</version>
  <packaging>jar</packaging>

  <properties>
    <maven.compiler.release>25</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    <junit.version>5.13.4</junit.version>
  </properties>

  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <version>§{junit.version}</version>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
`, { lang: 'xml', title: 'Minimal pom.xml' }),
        p('Default directory layout (<em>convention over configuration</em>):'),
        code(J`
library/
├── pom.xml
└── src/
    ├── main/java/…          source code
    ├── main/resources/…     config files, resources
    ├── test/java/…          test code
    └── test/resources/…
`, { lang: 'text' }),
        warn('The version numbers in this course are for illustration only. Look up the latest stable version on <a href="https://central.sonatype.com/" target="_blank" rel="noopener noreferrer">Maven Central</a> when you create a real project.'),

        h('3. Lifecycle and common commands'),
        table(['Phase', 'What it does'], [
          ['<code>validate</code>', 'Checks the project configuration'],
          ['<code>compile</code>', 'Compiles <code>src/main</code>'],
          ['<code>test</code>', 'Runs unit tests (Surefire plugin)'],
          ['<code>package</code>', 'Packages into a jar'],
          ['<code>verify</code>', 'Runs integration tests and quality checks (Failsafe)'],
          ['<code>install</code>', 'Installs the artifact into the local repository <code>~/.m2</code>'],
          ['<code>deploy</code>', 'Pushes to a shared repository (Nexus/Artifactory)'],
        ]),
        p('Running a phase runs <strong>every phase before it</strong>. For example, <code>mvn package</code> already includes compile and test.'),
        code(J`
./mvnw clean verify                  # clean target/, then build + test + integration test
./mvnw test -Dtest=OrderServiceTest  # run a single test class
./mvnw package -DskipTests           # package, skipping tests (only when truly needed)
./mvnw dependency:tree               # show the dependency tree
./mvnw -pl core -am test             # only the core module and the modules it depends on
./mvnw -P prod package               # activate the "prod" profile
`, { lang: 'bash' }),
        tip('Always use the <strong>Maven Wrapper</strong> (<code>./mvnw</code>, <code>mvnw.cmd</code>), files committed with the project that automatically download the right Maven version. That way the whole team and CI use the same version without a manual install. Create it with <code>mvn wrapper:wrapper</code>.'),

        h('4. Dependencies: scope and version management'),
        table(['Scope', 'Available at compile?', 'Available at runtime?', 'Packaged?', 'Example'], [
          ['<code>compile</code> (default)', '✓', '✓', '✓', 'Business libraries'],
          ['<code>provided</code>', '✓', 'Supplied by the environment', '✗', 'Servlet API when running on an external Tomcat'],
          ['<code>runtime</code>', '✗', '✓', '✓', 'JDBC driver (code only uses the <code>java.sql</code> interfaces)'],
          ['<code>test</code>', 'Tests only', 'Tests only', '✗', 'JUnit, Mockito, AssertJ'],
        ]),
        p('With many modules or many libraries from the same family, put the version in <strong>one single place</strong>. A <strong>BOM</strong> (Bill of Materials) is a pom that only contains a list of compatible versions; you <em>import</em> it and then declare dependencies without writing a version:'),
        code(J`
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.junit</groupId>
      <artifactId>junit-bom</artifactId>
      <version>5.13.4</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>

<dependencies>
  <dependency>
    <groupId>org.junit.jupiter</groupId>
    <artifactId>junit-jupiter</artifactId>   <!-- no version needed: taken from the BOM -->
    <scope>test</scope>
  </dependency>
</dependencies>
`, { lang: 'xml' }),
        note('This is exactly how Spring Boot works: <code>spring-boot-starter-parent</code> (or <code>spring-boot-dependencies</code>) is a huge BOM, so you declare <code>spring-boot-starter-web</code> without a version, and all the accompanying libraries are compatible with each other.'),

        h('5. Dependency conflicts'),
        p('Dependencies have dependencies of their own (<em>transitive</em>). When two branches pull in two different versions of the same library, Maven picks the <strong>version nearest to the root</strong> of the tree ("nearest wins"), while Gradle by default picks the <strong>highest version</strong>. The result can be a <code>NoSuchMethodError</code> or <code>ClassNotFoundException</code> at runtime.'),
        code(J`
./mvnw dependency:tree -Dverbose -Dincludes=com.google.guava   # who pulls in guava, and which version was omitted?
`, { lang: 'bash' }),
        code(J`
<dependency>
  <groupId>com.example</groupId>
  <artifactId>some-lib</artifactId>
  <version>2.0</version>
  <exclusions>
    <exclusion>                                   <!-- remove a transitive dependency -->
      <groupId>commons-logging</groupId>
      <artifactId>commons-logging</artifactId>
    </exclusion>
  </exclusions>
</dependency>
`, { lang: 'xml' }),
        ul([
          '<code>mvn dependency:analyze</code> points out libraries that are declared but unused, or used but not declared.',
          'Use Dependabot or Renovate to receive automatic pull requests when security patches are released.',
          '<strong>Supply chain:</strong> only add libraries with a clear community and maintenance; every dependency is code you have to trust.',
          '<code>SNAPSHOT</code> is a version under development that changes continuously; a release version (<code>1.2.0</code>) is immutable. Do not use SNAPSHOT in production.',
        ]),

        h('6. Multiple modules and profiles'),
        code(J`
<!-- root pom.xml (parent) -->
<groupId>com.example</groupId>
<artifactId>library-parent</artifactId>
<version>1.0.0-SNAPSHOT</version>
<packaging>pom</packaging>

<modules>
  <module>core</module>     <!-- domain + business logic -->
  <module>cli</module>      <!-- command-line interface, depends on core -->
</modules>
`, { lang: 'xml' }),
        code(J`
<!-- cli/pom.xml -->
<parent>
  <groupId>com.example</groupId>
  <artifactId>library-parent</artifactId>
  <version>1.0.0-SNAPSHOT</version>
</parent>
<artifactId>cli</artifactId>

<dependencies>
  <dependency>
    <groupId>com.example</groupId>
    <artifactId>core</artifactId>
    <version>§{project.version}</version>
  </dependency>
</dependencies>
`, { lang: 'xml' }),
        p('Profiles let you switch configuration on or off per environment:'),
        code(J`
<profiles>
  <profile>
    <id>integration</id>
    <build>
      <plugins>
        <plugin>
          <artifactId>maven-failsafe-plugin</artifactId>
        </plugin>
      </plugins>
    </build>
  </profile>
</profiles>
`, { lang: 'xml' }),
        tip('Do not stuff too much logic into profiles (for example per-environment DB connection strings). Application configuration should come from environment variables or <code>application.yml</code> by Spring profile (lesson 32), not at build time.'),

        h('7. Gradle (Kotlin DSL) for reading'),
        code(J`
// build.gradle.kts
plugins {
    java
}

group = "com.example"
version = "1.0.0-SNAPSHOT"

java {
    toolchain { languageVersion = JavaLanguageVersion.of(25) }   // Gradle downloads the right JDK itself
}

repositories { mavenCentral() }

dependencies {
    implementation("com.google.guava:guava:33.4.0-jre")     // on compile + runtime classpath, not exposed to modules that use this one
    runtimeOnly("org.postgresql:postgresql:42.7.7")
    testImplementation(platform("org.junit:junit-bom:5.13.4"))   // BOM
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.test { useJUnitPlatform() }
`, { lang: 'kotlin', title: 'build.gradle.kts' }),
        table(['Gradle', 'Maven equivalent'], [
          ['<code>implementation</code>', '<code>compile</code> (not exposed to modules that depend on you)'],
          ['<code>api</code> (<code>java-library</code> plugin)', '<code>compile</code> and exposed to users of the module'],
          ['<code>compileOnly</code>', '<code>provided</code>'],
          ['<code>runtimeOnly</code>', '<code>runtime</code>'],
          ['<code>testImplementation</code>', '<code>test</code>'],
        ]),
        code(J`
./gradlew build                    # compile + test + package
./gradlew test --tests "*OrderServiceTest"
./gradlew dependencies             # dependency tree
./gradlew :cli:run                 # run a task in the cli module
`, { lang: 'bash' }),
        note('Gradle has a <strong>version catalog</strong> (<code>gradle/libs.versions.toml</code>) for centralized version management and a <strong>build cache</strong> to avoid redoing work that was already done. With toolchains, you declare "Java 25" and Gradle finds or downloads the JDK for you.'),
      ],
      summary: [
        'Maven: declare in <code>pom.xml</code>; standard directory conventions; <code>compile → test → package → verify → install</code>.',
        'Use the wrapper (<code>mvnw</code>/<code>gradlew</code>) and commit it with the project.',
        'Versions in one place: properties + <code>dependencyManagement</code> + BOM (Spring Boot is exactly a BOM).',
        'Dependency conflicts: use <code>dependency:tree</code>; beware of SNAPSHOTs and the supply chain.',
        'Maven and Gradle solve the same problem; choose based on your team and needs.',
      ],
      exercises: [
        { title: 'Your first Maven project', desc: 'Create a Maven project <code>library</code> (without an IDE wizard), configure Java 25, add JUnit, write a simple test and run <code>./mvnw clean verify</code>.', hint: '<code>mvn archetype:generate -DarchetypeArtifactId=maven-archetype-quickstart</code> and then edit <code>pom.xml</code>; or create the directories by hand following the convention.' },
        { title: 'Split into modules', desc: 'Split the project into <code>core</code> and <code>cli</code>. Run <code>./mvnw -pl cli -am package</code> and observe the build order.', hint: 'The <code>cli</code> module declares a dependency on <code>core</code> using <code>${project.version}</code>; the parent sets <code>packaging = pom</code>.' },
        { title: 'Cause and resolve a conflict', desc: 'Add two libraries that each pull in a different version of a shared dependency. Use <code>dependency:tree -Dverbose</code> to find it, then force the version with <code>dependencyManagement</code> or <code>exclusions</code>.', hint: 'For example, a pair of libraries that both depend on Guava or SLF4J.' },
        { title: 'Translate to Gradle', desc: 'Translate your <code>pom.xml</code> into <code>build.gradle.kts</code> (by hand first, then try <code>gradle init</code> to compare) and confirm the same test results.', hint: 'Use <code>java.toolchain</code> in place of <code>maven.compiler.release</code>.' },
      ],
      quiz: [
        { q: 'Which scope suits a JDBC driver (code only uses <code>java.sql.*</code>)?', options: ['<code>test</code>', '<code>provided</code>', '<code>runtime</code>', '<code>compile</code> is mandatory'], answer: 2, explain: 'The driver is only needed at runtime; the code compiles against the JDK\'s standard interfaces.' },
        { q: 'What is a BOM used for?', options: ['Packaging a jar', 'Providing a list of compatible versions so you do not have to write a version for each dependency', 'Running tests', 'Creating the wrapper'], answer: 1, explain: 'Importing a BOM in <code>dependencyManagement</code> unifies versions; Spring Boot provides its own BOM.' },
        { q: 'When two dependency branches pull in two different versions, which does Maven choose by default?', options: ['The highest version', 'The lowest version', 'The version nearest to the root of the tree (nearest wins)', 'Both'], answer: 2, explain: 'Maven applies "nearest wins". Gradle picks the highest version by default. Use <code>dependency:tree</code> to diagnose.' },
        { q: 'Why should you commit the Maven Wrapper to the project?', options: ['To run faster', 'So everyone and CI use the same Maven version without a manual install', 'It is required by Maven rules', 'To skip tests'], answer: 1, explain: 'The wrapper downloads the exact Maven version specified, which makes builds reproducible.' },
      ],
    },

    /* ───────────────────────── LESSON 25 ───────────────────────── */
    25: {
      time: '100 min', level: 'Intermediate',
      goals: [
        'Understand Git\'s data model: working tree, staging area, commit, branch, remote',
        'Master the daily workflow: branch, commit, push, pull request, review',
        'Distinguish merge from rebase; resolve conflicts',
        'Undo safely: restore, reset, revert, reflog',
        'Write good commit messages; set up .gitignore for a Java project',
      ],
      blocks: [
        h('1. The mental model'),
        code(J`
Working tree  ──git add──►  Staging area (index)  ──git commit──►  Local repository  ──git push──►  Remote (origin)
 (files you edit)          (changes that will go in the commit)    (commit history)                  (GitHub/GitLab)
`, { lang: 'text' }),
        ul([
          'Each <strong>commit</strong> is a snapshot of the whole project, along with the author, time, message and a <strong>pointer to its parent commit</strong>. The history is a graph.',
          'A <strong>branch</strong> is just a label pointing to a commit; creating a branch is very cheap. <code>HEAD</code> points to the branch you are on.',
          'The <strong>staging area</strong> lets you choose exactly which changes go into the next commit.',
        ]),

        h('2. Setup and the daily loop'),
        code(J`
git config --global user.name  "Your Name"
git config --global user.email "you@example.com"
git config --global init.defaultBranch main
git config --global pull.rebase true          # pull = fetch + rebase, for a cleaner history

git init                                      # create a new repo   (or: git clone <url>)
git status                                    # always check before doing anything
git add src/main/java/App.java                # add a file to staging (git add -p to pick hunks)
git commit -m "feat(loan): reject loans beyond member limit"
git log --oneline --graph --decorate -15
git diff                                      # unstaged changes
git diff --staged                             # changes that will go into the commit
`, { lang: 'bash' }),

        h('3. .gitignore for a Java project'),
        code(J`
# Build
target/
build/
out/
*.class
*.jar
!.mvn/wrapper/maven-wrapper.jar

# IDE
.idea/
*.iml
.vscode/
.settings/
.classpath
.project

# Operating system
.DS_Store
Thumbs.db

# Secrets and local config: NEVER commit
.env
*.pem
application-local.yml
`, { lang: 'bash', title: '.gitignore' }),
        warn('<strong>Never commit passwords, API keys or tokens.</strong> Deleting them in a later commit is not enough: the history remains, and bots scan GitHub for keys constantly. If you committed one by mistake, <strong>revoke/rotate the key immediately</strong> and only then clean up the history.'),

        h('4. Branches and workflows'),
        code(J`
git switch main
git pull                                      # update main
git switch -c feature/loan-limit              # create and switch to a new branch

# … edit code, commit several times …

git push -u origin feature/loan-limit         # push, setting the upstream the first time
# Open a Pull Request on GitHub/GitLab → review → merge → delete the branch
`, { lang: 'bash' }),
        table(['Model', 'Characteristics', 'Best for'], [
          ['<strong>Trunk-based</strong>', 'Short-lived branches (a few hours), merged into main often; uses feature flags', 'Teams with good CI/CD and continuous delivery'],
          ['<strong>GitHub Flow</strong>', 'Main is always deployable; one branch + PR per change', 'Most web/service teams (recommended starting point)'],
          ['<strong>Gitflow</strong>', 'Several long-lived branches (develop, release, hotfix)', 'Versioned software releases, supporting multiple old versions'],
        ]),
        tip('The longer a branch lives, the more painful its conflicts. Keep branches small and short, and rebase or merge main into them often.'),

        h('5. Merge and rebase'),
        code(J`
Before:           main:    A───B───C
                                \
                  feature:       D───E

Merge (main into feature, or feature into main):
                  main:    A───B───C───────M
                                \         /
                  feature:       D───E───┘          keeps the real history, with a merge commit M

Rebase feature onto main:
                  main:    A───B───C
                                    \
                  feature:           D'──E'         "moves" D, E to after C (new commits D', E')
`, { lang: 'text' }),
        table(['', 'merge', 'rebase'], [
          ['History', 'Preserved, with a merge commit', 'Linear, clean'],
          ['Rewrites commits', 'No', 'Yes (new commits, new hashes)'],
          ['Safe on a shared branch', 'Yes', '<strong>No</strong>: do not rebase anything others have already pulled'],
        ]),
        code(J`
git switch feature/loan-limit
git fetch origin
git rebase origin/main                        # bring your branch up to the tip of main
git push --force-with-lease                   # only when the branch is YOURS ALONE after rebasing
`, { lang: 'bash' }),
        warn('Golden rule: <strong>only rebase commits you have not shared with anyone</strong>. Use <code>--force-with-lease</code> instead of <code>--force</code>: it refuses if someone else has pushed anything to that branch.'),

        h('6. Resolving conflicts'),
        p('A conflict happens when two sides change the same piece of code. Git marks it in the file:'),
        code(J`
<<<<<<< HEAD
    private static final int MAX_LOANS = 3;
=======
    private static final int MAX_LOANS = 5;
>>>>>>> feature/loan-limit
`, { lang: 'text' }),
        ol([
          'Open the file, choose (or combine) the correct content, and delete the <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code>, <code>=======</code>, <code>&gt;&gt;&gt;&gt;&gt;&gt;&gt;</code> lines.',
          '<code>git add file</code> and then <code>git rebase --continue</code> (or <code>git commit</code> if you are merging).',
          'Run the tests before pushing: conflicts often break logic without any compile error.',
          'To give up: <code>git rebase --abort</code> / <code>git merge --abort</code>.',
        ]),

        h('7. Undoing and recovering data'),
        table(['Goal', 'Command', 'Notes'], [
          ['Discard uncommitted changes in a file', '<code>git restore file</code>', 'Changes are lost and cannot be recovered'],
          ['Remove a file from staging', '<code>git restore --staged file</code>', 'Keeps the file contents'],
          ['Fix the latest commit (not pushed)', '<code>git commit --amend</code>', 'Rewrites the commit'],
          ['Undo a commit that has been shared', '<code>git revert &lt;hash&gt;</code>', 'Creates a reversing commit, safe for shared history'],
          ['Move a local branch back to an older commit', '<code>git reset --hard &lt;hash&gt;</code>', 'Dangerous: discards uncommitted changes'],
          ['Temporarily set aside work in progress', '<code>git stash</code> / <code>git stash pop</code>', 'Useful when you need to switch branches urgently'],
          ['Find a "lost" commit', '<code>git reflog</code>', 'Git records every HEAD movement (for about 90 days)'],
          ['Find the commit that introduced a bug', '<code>git bisect</code>', 'Binary search between a good and a bad version'],
        ]),
        tip('Did a <code>reset --hard</code> by mistake? Run <code>git reflog</code>, find the earlier hash and then <code>git reset --hard &lt;hash&gt;</code>. Most "losses" in Git can be recovered if the work was committed.'),

        h('8. Good commit messages and Pull Requests'),
        ul([
          '<strong>One commit = one meaningful change</strong> that runs and passes tests. Do not mix "bug fix + reformatting + new feature".',
          'First line ≤ 72 characters, in the imperative mood: "Add loan limit", not "Added" or "fixes".',
          'Use <strong>Conventional Commits</strong>: <code>feat:</code>, <code>fix:</code>, <code>refactor:</code>, <code>test:</code>, <code>docs:</code>, <code>chore:</code>, optionally with a scope such as <code>feat(loan):</code>. Tools can generate the changelog and version number automatically.',
          'The commit body explains <strong>why</strong>, not a repeat of the diff.',
          'Keep PRs small (under ~400 lines); describe the context, how to verify, and add screenshots if there is a UI; review your own diff before asking others.',
          'When reviewing: comment on the code, not the person; distinguish "must fix" from "suggestion".',
        ]),
        code(J`
feat(loan): reject loans beyond member limit

A member could borrow unlimited items because LoanService only
checked availability. Add a per-member limit (default 3) and a
LoanLimitExceededException so the CLI can show a clear message.

Closes #12
`, { lang: 'text', title: 'Example of a good commit' }),
        code(J`
git tag -a v1.0.0 -m "First stable release"
git push origin v1.0.0                        # a tag marks a release
`, { lang: 'bash' }),
      ],
      summary: [
        'Working tree → staging → commit → push. A branch is just a pointer, very cheap.',
        'One short branch per change, via a Pull Request; main is always in a working state.',
        'Rebase for private branches, merge for shared ones; never rebase what others have pulled.',
        'Undo safely: <code>restore</code>, <code>revert</code>; recover with <code>reflog</code>.',
        'Never commit secrets; write small commits with clear messages.',
      ],
      exercises: [
        { title: 'Your first repo', desc: 'Create a repo for the Library project, write a proper <code>.gitignore</code>, make the initial commit, create an empty repo on GitHub and push to it.', hint: 'Use <code>git status</code> to check that the <code>target/</code> directory and IDE files are not tracked.' },
        { title: 'Create and resolve a conflict', desc: 'Create two branches that edit the same line of the same file, merge both into main and resolve the conflict yourself. Repeat with rebase to see the difference.', hint: 'Run <code>git log --oneline --graph --all</code> before and after to compare the shape of the history.' },
        { title: 'Rescue a lost commit', desc: 'Make 3 commits, run <code>git reset --hard HEAD~2</code>, then use <code>reflog</code> to restore both commits.', hint: '<code>git reflog</code> shows the hash of each step; <code>git reset --hard &lt;hash&gt;</code>.' },
        { title: 'A complete PR workflow', desc: 'Build three small features, each on its own branch, open PRs, review them yourself and use <code>squash and merge</code> or <code>rebase and merge</code>. Write commit messages following Conventional Commits.', hint: 'Enable branch protection on <code>main</code> to practice a real workflow.' },
      ],
      quiz: [
        { q: 'You accidentally committed an API key to GitHub. What is the FIRST thing to do?', options: ['Delete the file and commit again', 'Revoke/rotate the key immediately', 'Delete the repo', 'Rename the branch'], answer: 1, explain: 'An exposed key must be treated as compromised: revoke it first, then clean up the history. Bots scan public repos within minutes.' },
        { q: 'When should you NOT rebase?', options: ['On a personal branch that has not been pushed', 'On commits that a teammate has already pulled', 'When you want a linear history', 'When updating your branch onto the latest main'], answer: 1, explain: 'Rebase creates new commits with new hashes; others who built on the old commits will end up with conflicting history.' },
        { q: 'What is the safe way to undo the effect of a commit that has already been pushed to a shared branch?', options: ['<code>git reset --hard</code> and then <code>push --force</code>', '<code>git revert &lt;hash&gt;</code>', 'Delete the .git folder', '<code>git stash</code>'], answer: 1, explain: '<code>revert</code> creates a new commit that reverses the change without rewriting shared history.' },
        { q: 'Which command helps you find a commit that seems lost after <code>reset --hard</code>?', options: ['<code>git log</code>', '<code>git reflog</code>', '<code>git blame</code>', '<code>git status</code>'], answer: 1, explain: '<code>reflog</code> records every position HEAD has been at, including commits that are no longer on any branch.' },
      ],
    },

    /* ───────────────────────── LESSON 26 ───────────────────────── */
    26: {
      time: '150 min', level: 'Intermediate',
      goals: [
        'Design tables with primary keys, foreign keys and constraints',
        'Write SELECT queries with WHERE, JOIN, GROUP BY, subqueries, CTEs and window functions',
        'Understand indexes and read execution plans with EXPLAIN',
        'Grasp transactions, ACID and isolation levels; understand why SQL injection happens and how to prevent it',
        'Call a database from Java using JDBC with PreparedStatement',
      ],
      blocks: [
        h('1. Setting up the environment'),
        p('This lesson uses <strong>PostgreSQL</strong> (standard syntax that works in almost any relational database). The fastest way is to run it with Docker:'),
        code(J`
docker run --name pg -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=shop -p 5432:5432 -d postgres:17
docker exec -it pg psql -U postgres -d shop      # open the SQL command line
`, { lang: 'bash' }),
        note('The password <code>dev</code> is only for your personal machine while learning. Never use a password like that in a real environment.'),

        h('2. Table design (DDL)'),
        code(J`
CREATE TABLE customers (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email       VARCHAR(255) NOT NULL UNIQUE,
    name        VARCHAR(100) NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE products (
    id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name   VARCHAR(200)  NOT NULL,
    price  NUMERIC(12,2) NOT NULL CHECK (price >= 0),
    stock  INT           NOT NULL DEFAULT 0 CHECK (stock >= 0)
);

CREATE TABLE orders (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id  BIGINT      NOT NULL REFERENCES customers(id),
    status       VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
    order_id    BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id  BIGINT NOT NULL REFERENCES products(id),
    quantity    INT    NOT NULL CHECK (quantity > 0),
    unit_price  NUMERIC(12,2) NOT NULL,         -- snapshot of the price at purchase time
    PRIMARY KEY (order_id, product_id)
);
`, { lang: 'sql', title: 'schema.sql' }),
        ul([
          'A <strong>primary key</strong> uniquely identifies each row; a <strong>foreign key</strong> (<code>REFERENCES</code>) guarantees valid references; <code>UNIQUE</code>, <code>NOT NULL</code>, <code>CHECK</code> put rules right in the database: this is the last line of defense, which cannot be bypassed by a bug in the Java code.',
          'Use <code>NUMERIC(p,s)</code> for money, not <code>FLOAT/DOUBLE</code> (same reason as <code>BigDecimal</code> in Java).',
          'Use <code>TIMESTAMPTZ</code> for time (stored in UTC): it matches <code>Instant</code> from lesson 16.',
          'Store <code>unit_price</code> in <code>order_items</code> because a product\'s price may change later.',
        ]),

        h('3. Inserting, updating, deleting data (DML)'),
        code(J`
INSERT INTO customers (email, name) VALUES
    ('an@example.com', 'An'),
    ('binh@example.com', 'Binh');

INSERT INTO products (name, price, stock) VALUES
    ('Laptop', 1500.00, 5), ('Mouse', 20.00, 100), ('Keyboard', 45.50, 40);

UPDATE products SET stock = stock - 1 WHERE id = 1;           -- ALWAYS include WHERE
DELETE FROM products WHERE stock = 0;                          -- first check with a SELECT using the same WHERE

INSERT INTO products (name, price) VALUES ('Headphones', 80)
RETURNING id;                                                  -- PostgreSQL: get the id just created
`, { lang: 'sql' }),
        warn('An <code>UPDATE</code> or <code>DELETE</code> without <code>WHERE</code> affects the <strong>entire table</strong>. A good habit: write a <code>SELECT</code> with the same condition, check the result, and only then switch it to <code>UPDATE/DELETE</code>; run it inside a transaction so you can <code>ROLLBACK</code>.'),

        h('4. SELECT queries'),
        code(J`
SELECT name, price
FROM products
WHERE price BETWEEN 20 AND 100 AND stock > 0
ORDER BY price DESC
LIMIT 10 OFFSET 0;

SELECT name FROM products WHERE name ILIKE '%mouse%';          -- case-insensitive search
SELECT * FROM customers WHERE email IS NULL;                   -- NULL requires IS NULL, not = NULL
`, { lang: 'sql' }),
        note('<strong>NULL is not a value, it means "unknown".</strong> <code>NULL = NULL</code> yields NULL (not true); <code>COUNT(column)</code> ignores NULLs while <code>COUNT(*)</code> does not; any calculation involving NULL yields NULL. This is a very common source of business logic bugs.'),
        h3('JOIN'),
        code(J`
-- INNER JOIN: only rows that match on both sides
SELECT o.id, c.name, o.status
FROM orders o
JOIN customers c ON c.id = o.customer_id;

-- LEFT JOIN: keep every customer, even those without orders (order columns are NULL)
SELECT c.name, COUNT(o.id) AS order_count
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id, c.name;
`, { lang: 'sql' }),
        table(['JOIN', 'Result'], [
          ['<code>INNER JOIN</code>', 'Only pairs that satisfy the condition'],
          ['<code>LEFT JOIN</code>', 'Everything from the left side, NULL on the right if there is no match'],
          ['<code>RIGHT JOIN</code>', 'The opposite (rarely used; swap the tables and use LEFT)'],
          ['<code>FULL JOIN</code>', 'Everything from both sides'],
          ['<code>CROSS JOIN</code>', 'Cartesian product (every pair)'],
        ]),
        h3('Grouping and aggregation'),
        code(J`
-- Revenue per customer, only customers above 1000
SELECT c.name,
       SUM(oi.quantity * oi.unit_price) AS revenue,
       COUNT(DISTINCT o.id)             AS orders
FROM customers c
JOIN orders o       ON o.customer_id = c.id
JOIN order_items oi ON oi.order_id   = o.id
WHERE o.status <> 'CANCELLED'                 -- filter rows BEFORE grouping
GROUP BY c.id, c.name
HAVING SUM(oi.quantity * oi.unit_price) > 1000   -- filter groups AFTER grouping
ORDER BY revenue DESC;
`, { lang: 'sql' }),
        h3('Subqueries, CTEs and window functions'),
        code(J`
-- CTE (WITH): name a subquery to make it easier to read
WITH revenue AS (
    SELECT o.customer_id, SUM(oi.quantity * oi.unit_price) AS total
    FROM orders o JOIN order_items oi ON oi.order_id = o.id
    GROUP BY o.customer_id
)
SELECT c.name, r.total
FROM revenue r JOIN customers c ON c.id = r.customer_id
WHERE r.total > (SELECT AVG(total) FROM revenue);          -- subquery: above average

-- Window function: compute over a "window" of rows without collapsing them
SELECT name, price,
       RANK()      OVER (ORDER BY price DESC)  AS price_rank,
       ROW_NUMBER() OVER (ORDER BY id)         AS seq,
       price - AVG(price) OVER ()              AS diff_from_avg
FROM products;

-- Latest order for each customer
SELECT * FROM (
    SELECT o.*, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC) AS rn
    FROM orders o
) t WHERE rn = 1;
`, { lang: 'sql' }),

        h('5. Indexes and EXPLAIN'),
        p('Without an index, the database has to read the <strong>entire table</strong> (sequential scan). An index (B-tree by default) is like a book\'s table of contents: it finds rows quickly by column value, at the cost of extra storage and slower writes.'),
        code(J`
CREATE INDEX idx_orders_customer ON orders (customer_id);          -- columns often used in JOIN/WHERE
CREATE INDEX idx_orders_status_created ON orders (status, created_at DESC);   -- multi-column index: column order matters

EXPLAIN ANALYZE
SELECT * FROM orders WHERE customer_id = 42 ORDER BY created_at DESC LIMIT 20;
-- Look for "Index Scan" (good) versus "Seq Scan" (reads the whole table) and the real time "actual time"
`, { lang: 'sql' }),
        ul([
          'Primary keys and <code>UNIQUE</code> constraints get an index automatically. <strong>Foreign keys do not</strong> in PostgreSQL: create an index for foreign key columns that are often used in JOINs.',
          'A multi-column index <code>(a, b)</code> helps queries that filter by <code>a</code> or by <code>a and b</code>, but <em>not</em> queries that filter only by <code>b</code>.',
          'A function wrapped around a column (<code>WHERE lower(email) = …</code>) usually makes the index useless, unless you create an index on that expression.',
          'Do not create indexes "just in case": every index slows down <code>INSERT/UPDATE</code>. Measure with <code>EXPLAIN ANALYZE</code> on a large enough data set.',
        ]),

        h('6. Transactions and ACID'),
        p('A transaction groups several statements into <strong>one unit</strong>: either all of them succeed, or nothing happens.'),
        code(J`
BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
UPDATE accounts SET balance = balance + 100 WHERE id = 2;
COMMIT;            -- or ROLLBACK; if something goes wrong midway
`, { lang: 'sql', title: 'Transferring money' }),
        table(['Letter', 'Meaning', 'Practical implication'], [
          ['<strong>A</strong>tomicity', 'Atomic', 'All or nothing'],
          ['<strong>C</strong>onsistency', 'Consistent', 'Constraints always hold after each transaction'],
          ['<strong>I</strong>solation', 'Isolated', 'Concurrent transactions do not "see" each other\'s unfinished data'],
          ['<strong>D</strong>urability', 'Durable', 'Once committed, it is not lost even if the system crashes'],
        ]),
        table(['Isolation level', 'Dirty read', 'Non-repeatable read', 'Phantom read'], [
          ['READ COMMITTED (PostgreSQL default)', 'No', 'Possible', 'Possible'],
          ['REPEATABLE READ', 'No', 'No', 'No (in PostgreSQL)'],
          ['SERIALIZABLE', 'No', 'No', 'No'],
        ]),
        note('The higher the isolation level, the safer it is, but the more conflicts you have to retry. Most applications use the default and rely on locks/constraints for the important cases (for example <code>SELECT … FOR UPDATE</code> when decrementing stock). Phase 5 (lesson 41) will come back to this with <code>@Transactional</code>.'),

        h('7. Design: normalization'),
        ul([
          '<strong>Normalization</strong> = every fact is stored in exactly one place, avoiding duplicated and contradictory data. For example, do not store the customer name in every order row; store only <code>customer_id</code>.',
          'Many-to-many relationships need a <strong>join table</strong> (like <code>order_items</code> linking orders and products).',
          '<strong>Deliberate denormalization</strong> (storing <code>unit_price</code>, aggregate columns) when you need history or performance; document the reason.',
        ]),

        h('8. SQL from Java: safe JDBC'),
        warn('<strong>SQL injection</strong>: concatenating user input into a statement lets an attacker change the meaning of the query. For example, entering <code>x\' OR \'1\'=\'1</code> in an email field. <strong>Always use parameterization (<code>PreparedStatement</code>)</strong>, never string concatenation.'),
        code(J`
// WRONG: string concatenation
String sql = "SELECT * FROM customers WHERE email = '" + email + "'";

// RIGHT: parameterized
String sql = "SELECT id, name FROM customers WHERE email = ?";
try (Connection conn = DriverManager.getConnection(url, user, password);
     PreparedStatement ps = conn.prepareStatement(sql)) {
    ps.setString(1, email);
    try (ResultSet rs = ps.executeQuery()) {
        while (rs.next()) {
            System.out.println(rs.getLong("id") + " " + rs.getString("name"));
        }
    }
}
`),
        code(J`
// Transaction in JDBC
try (Connection conn = dataSource.getConnection()) {
    conn.setAutoCommit(false);
    try (var debit  = conn.prepareStatement("UPDATE accounts SET balance = balance - ? WHERE id = ?");
         var credit = conn.prepareStatement("UPDATE accounts SET balance = balance + ? WHERE id = ?")) {
        debit.setBigDecimal(1, amount);  debit.setLong(2, from);  debit.executeUpdate();
        credit.setBigDecimal(1, amount); credit.setLong(2, to);   credit.executeUpdate();
        conn.commit();
    } catch (SQLException e) {
        conn.rollback();
        throw e;
    }
}
`),
        tip('Opening a connection is expensive, so real applications use a <strong>connection pool</strong> (HikariCP, the default in Spring Boot). In Spring you will not write this raw JDBC anymore, but understanding it helps you understand what JPA/Spring Data is doing underneath.'),
      ],
      summary: [
        'Constraints (PK, FK, UNIQUE, CHECK, NOT NULL) are the most important layer of data protection.',
        '<code>WHERE</code> filters rows before grouping; <code>HAVING</code> filters groups after grouping; NULL needs <code>IS NULL</code>.',
        'JOINs, CTEs and window functions solve most reporting queries.',
        'Indexes speed up reads and slow down writes; measure with <code>EXPLAIN ANALYZE</code>.',
        'Transactions provide integrity; ACID; the default is usually enough.',
        'Always use <code>PreparedStatement</code>; never concatenate SQL strings.',
      ],
      exercises: [
        { title: 'Build the schema and sample data', desc: 'Run PostgreSQL with Docker, create the schema above and add at least 5 customers, 10 products and 20 orders with multiple items.', hint: 'Use <code>generate_series(1, 1000)</code> to generate bulk data for experimenting with indexes.' },
        { title: 'Reporting queries', desc: 'Write the queries: (1) the 3 best-selling products, (2) customers who have never bought anything, (3) revenue by month, (4) for each customer, their most recent order.', hint: '(2) use <code>LEFT JOIN … WHERE o.id IS NULL</code>; (3) <code>date_trunc(\'month\', created_at)</code>; (4) <code>ROW_NUMBER() OVER (PARTITION BY …)</code>.' },
        { title: 'Measure the effect of an index', desc: 'Generate 1 million rows in the <code>orders</code> table. Run <code>EXPLAIN ANALYZE</code> filtering by <code>customer_id</code> before and after creating the index; compare the time and the scan type.', hint: 'Remember to run <code>ANALYZE orders;</code> after loading the data to update statistics.' },
        { title: 'Attack and defense', desc: 'Write a Java method that finds a customer by email using string concatenation, and show that the input <code>x\' OR \'1\'=\'1</code> returns every customer. Then fix it with <code>PreparedStatement</code>.', hint: 'Only try this on your own learning database.' },
      ],
      quiz: [
        { q: 'Why does <code>WHERE email = NULL</code> return no rows?', options: ['Wrong syntax', 'Comparing equal to NULL yields NULL (not true)', 'Email cannot be NULL', 'You need to use LIKE'], answer: 1, explain: 'Use <code>IS NULL</code>. Every ordinary comparison with NULL results in "unknown".' },
        { q: 'What is the difference between <code>WHERE</code> and <code>HAVING</code>?', options: ['There is no difference', '<code>WHERE</code> filters rows before grouping; <code>HAVING</code> filters groups after grouping', '<code>HAVING</code> is only used with JOIN', '<code>WHERE</code> is only used for numbers'], answer: 1, explain: 'Conditions on the result of an aggregate function (SUM, COUNT…) must go in HAVING.' },
        { q: 'What is the most effective way to prevent SQL injection?', options: ['Strip single quotes from the input', 'Use PreparedStatement with parameters', 'Block the string "OR"', 'Use uppercase'], answer: 1, explain: 'Parameterization separates SQL code from data, so data is never interpreted as a statement.' },
        { q: 'Which query does the multi-column index <code>(status, created_at)</code> NOT help?', options: ['<code>WHERE status = \'A\'</code>', '<code>WHERE status = \'A\' ORDER BY created_at</code>', '<code>WHERE created_at > …</code> (no filter on status)', 'Both of the first two'], answer: 2, explain: 'A multi-column index follows the "left prefix" rule: it is effective when the query uses the first column.' },
      ],
    },

  });
})();

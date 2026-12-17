(function () {
  const { J, h, h3, p, ul, ol, code, note, tip, warn, table } = window.B;

  window.LESSONS_EN = window.LESSONS_EN || {};
  Object.assign(window.LESSONS_EN, {

    /* ───────────────────────── LESSON 1 ───────────────────────── */
    1: {
      time: '120 min', level: 'Beginner',
      goals: [
        'Know the tools you need and the role of each: JDK, IDE, Maven/Gradle, Git, Docker, terminal',
        'Install and verify JDK 25; set JAVA_HOME and PATH correctly',
        'Install and configure IntelliJ IDEA (or an alternative IDE) so it can run Java 25',
        'Install Git, create an SSH key, connect to GitHub; install Docker and run your first container',
        'Use basic terminal commands and diagnose common installation problems on your own',
      ],
      blocks: [
        h('1. What do you need?'),
        table(['Tool', 'What it is for', 'When you need it'], [
          ['<strong>JDK 25</strong>', 'Compile and run Java (includes <code>javac</code>, <code>java</code>, <code>jshell</code>, <code>jar</code>…)', 'From the very first lesson'],
          ['<strong>IDE</strong> (IntelliJ IDEA)', 'Write code, get suggestions, debug, refactor, run tests', 'From the very first lesson'],
          ['<strong>Maven / Gradle</strong>', 'Build and manage libraries', 'From Phase 3 (lesson 24); set up in lesson 2'],
          ['<strong>Git</strong> + GitHub account', 'Keep history, work in a team, submit assignments', 'From Phase 1 (the end-of-phase project)'],
          ['<strong>Docker</strong>', 'Run PostgreSQL, Redis, Kafka… without installing them on your machine', 'From Phase 3 (SQL) onward'],
          ['<strong>Terminal</strong>', 'Run commands, read logs, work with Git/Docker/Maven', 'All the time'],
        ]),
        note('You can do the first lessons of the course with just a <strong>JDK + a text editor</strong>. But it is better to install everything now: setting up the environment is where beginners hit the most problems, and doing it once saves interruptions later.'),

        h('2. Install JDK 25'),
        h3('Choose a distribution'),
        p('<strong>OpenJDK</strong> is the shared source code; many organizations build and distribute it. For programming, they are practically the same: all follow the Java SE 25 standard. Java 25 is an <strong>LTS</strong> release (long-term support, released in September 2025) and is the version this course targets.'),
        table(['Distribution', 'Notes'], [
          ['<strong>Eclipse Temurin</strong> (Adoptium)', 'Popular, vendor-neutral, free, stable: the default choice for beginners'],
          ['Amazon Corretto', 'From AWS, free, a good fit if you deploy on AWS'],
          ['Microsoft Build of OpenJDK', 'From Microsoft, integrates well with Azure/Windows'],
          ['Azul Zulu', 'Many package options, commercial editions available'],
          ['Oracle JDK', 'Oracle\'s build; check the license terms before using it at a company'],
        ]),
        warn('You need a <strong>JDK</strong> (which includes the <code>javac</code> compiler), not just a JRE. If <code>java -version</code> works but <code>javac -version</code> says "not recognized", you installed without the development tools.'),
        h3('Windows 11 (PowerShell)'),
        code(J`
# Option 1: winget (built into Windows 11). Look up the exact package name first:
winget search Temurin
winget install EclipseAdoptium.Temurin.25.JDK       # if the package name differs, use the id from the search command

# Option 2: download the .msi installer from https://adoptium.net  (remember to tick "Set JAVA_HOME variable" and "Add to PATH")
`, { lang: 'bash', title: 'Install the JDK' }),
        h3('macOS and Linux'),
        code(J`
# macOS (Homebrew)
brew install --cask temurin@25

# Linux: prefer SDKMAN (lesson 2) so you can switch versions easily; or your distribution's package manager:
sudo apt install openjdk-25-jdk        # if your Ubuntu/Debian repository already has this package
`, { lang: 'bash' }),
        note('Package names and exact versions change over time. If one of the commands above says the package was not found, that is normal: use <code>winget search</code> / <code>brew search</code> / the Adoptium download page to get the right name.'),
        h3('JAVA_HOME and PATH'),
        p('Many tools (Maven, Gradle, IDEs) find the JDK through the <code>JAVA_HOME</code> environment variable, while the <code>java</code>/<code>javac</code> commands are found through <code>PATH</code>. Installers usually handle this; if not, set them manually:'),
        code(J`
# Windows PowerShell — set permanently for the current user (adjust the path to match your machine)
[Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Eclipse Adoptium\jdk-25.0.1.8-hotspot", "User")
# Add %JAVA_HOME%\bin to Path: Settings → System → About → Advanced system settings → Environment Variables → Path → New
# Open a NEW PowerShell window, then check:
echo $env:JAVA_HOME
`, { lang: 'bash' }),
        code(J`
# macOS / Linux — add to ~/.zshrc or ~/.bashrc
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"      # macOS
# export JAVA_HOME=/usr/lib/jvm/temurin-25-jdk-amd64     # Linux (example)
export PATH="$JAVA_HOME/bin:$PATH"
`, { lang: 'bash' }),
        h3('Verify'),
        code(J`
java -version
javac -version
`, { lang: 'bash', out: 'openjdk version "25.0.x" 2025-09-16 LTS\nOpenJDK Runtime Environment Temurin-25.0.x (build 25.0.x+y-LTS)\nOpenJDK 64-Bit Server VM Temurin-25.0.x (build 25.0.x+y-LTS, mixed mode, sharing)\njavac 25.0.x' }),
        p('Both commands must report <strong>25</strong>. If <code>java -version</code> shows a different version, an older JDK is still ahead of it in your <code>PATH</code>.'),
        table(['Symptom', 'Common cause', 'Fix'], [
          ['<code>java</code> is not recognized (Windows)', 'The JDK is not in <code>PATH</code>, or you are using a terminal window opened before the installation', 'Add <code>%JAVA_HOME%\\bin</code> to <code>Path</code>; close and reopen the terminal'],
          ['<code>javac</code> not found, <code>java</code> works', 'Only a JRE is installed', 'Install a JDK'],
          ['<code>java -version</code> shows 17 or 21', 'An older JDK comes first in <code>PATH</code>', 'Run <code>where java</code> (Windows) or <code>which -a java</code> to see the order; put JDK 25 first or remove the old one'],
          ['<code>UnsupportedClassVersionError</code>', 'The class was compiled with a newer Java than the JVM running it', 'Run with a JDK ≥ the version used to compile'],
          ['Maven/IDE reports "release version 25 not supported"', 'Maven/IDE is using an older JDK', 'Fix <code>JAVA_HOME</code> / choose SDK 25 in the IDE'],
        ]),

        h('3. IDE: IntelliJ IDEA'),
        p('An IDE helps you write code faster and with far fewer mistakes than a plain editor: code completion, instant error detection while typing, navigation, safe refactoring, debugging, running tests. <strong>IntelliJ IDEA</strong> is the most popular choice for Java/Spring.'),
        table(['IDE', 'Notes'], [
          ['<strong>IntelliJ IDEA</strong>', 'The best Java/Spring support. The free edition is enough for this course; check the JetBrains download page for how the current editions are split (JetBrains is changing how the editions are packaged)'],
          ['VS Code + Extension Pack for Java', 'Lightweight, free; add the Spring Boot Extension Pack for Spring'],
          ['Eclipse', 'Free and long-established; Spring Tools is available'],
        ]),
        ol([
          'Install IntelliJ IDEA (from the JetBrains site, or <code>winget install JetBrains.IntelliJIDEA.Community</code> if that package still exists; use <code>winget search IntelliJ</code> to check).',
          '<strong>New Project</strong> → choose Java, build system <strong>Maven</strong>, <strong>JDK 25</strong> (if it is missing: JDK field → <em>Download JDK</em> → choose Temurin 25 right in the IDE).',
          'Set Group to <code>com.example</code>, Artifact to <code>hello</code>; untick sample code generation if you want to write it yourself.',
          'Go to <strong>File → Project Structure</strong> and check: <em>SDK</em> = 25 and <em>Language level</em> = 25.',
          'Turn on formatting on save: <em>Settings → Tools → Actions on Save → Reformat code</em> and <em>Optimize imports</em>.',
        ]),
        table(['Task', 'Shortcut (Windows/Linux)', 'macOS'], [
          ['Search everything (files, classes, actions, settings)', 'Press <code>Shift</code> twice', 'Same'],
          ['Fix suggestions / quick actions', '<code>Alt+Enter</code>', '<code>⌥↩</code>'],
          ['Run the program', '<code>Shift+F10</code>', '<code>⌃R</code>'],
          ['Debug', '<code>Shift+F9</code>', '<code>⌃D</code>'],
          ['Go to definition', '<code>Ctrl+B</code> or <code>Ctrl+Click</code>', '<code>⌘B</code>'],
          ['Reformat code', '<code>Ctrl+Alt+L</code>', '<code>⌘⌥L</code>'],
          ['Safe rename (refactor)', '<code>Shift+F6</code>', '<code>⇧F6</code>'],
          ['Generate code (getters, constructors…)', '<code>Alt+Insert</code>', '<code>⌘N</code>'],
          ['Quickly type <code>main</code>, <code>sout</code>', 'type <code>psvm</code>, <code>sout</code> + <code>Tab</code>', 'Same'],
        ]),
        tip('Learn <strong>Alt+Enter</strong> and <strong>Shift Shift</strong> first: these two keys solve most "how do I…?" situations. Then add the <code>Shift+F6</code> refactor. Do not try to memorize everything; add two shortcuts each week.'),

        h('4. Maven and Gradle'),
        ul([
          'The sample projects in later lessons (and every Spring Initializr project) <strong>come with a wrapper</strong> (<code>mvnw</code>/<code>gradlew</code>): run it with <code>./mvnw …</code> and it downloads the right version automatically, so installing Maven/Gradle globally is <strong>not required</strong>.',
          'IntelliJ bundles its own Maven; you only need to install Maven on your machine if you want to type <code>mvn</code> anywhere or to create the wrapper the first time (<code>mvn wrapper:wrapper</code>).',
        ]),
        code(J`
# If you want a global install (optional). Package names may change: use search to check
winget search Maven                    # Windows
brew install maven                     # macOS
sdk install maven                      # SDKMAN (lesson 2)

mvn -v                                 # verify: you should see "Java version: 25..."
`, { lang: 'bash' }),
        note('The <code>Java version</code> line in the output of <code>mvn -v</code> tells you which JDK Maven is using: if it is not 25, recheck <code>JAVA_HOME</code>.'),

        h('5. Git and GitHub'),
        code(J`
winget search Git.Git                  # then: winget install Git.Git     (Windows; or download from git-scm.com)
brew install git                       # macOS

git --version

git config --global user.name  "Your Name"
git config --global user.email "you@example.com"
git config --global init.defaultBranch main
git config --global core.autocrlf true            # Windows: converts line endings automatically; on macOS/Linux use: input
`, { lang: 'bash' }),
        p('Connect to GitHub with an <strong>SSH key</strong> (safer than typing a password):'),
        code(J`
ssh-keygen -t ed25519 -C "you@example.com"       # press Enter to accept the default path; setting a passphrase is recommended
cat ~/.ssh/id_ed25519.pub                         # PowerShell: Get-Content ~/.ssh/id_ed25519.pub
# Copy the printed line → GitHub → Settings → SSH and GPG keys → New SSH key → paste it in

ssh -T git@github.com                             # verify: "Hi <name>! You've successfully authenticated…"
`, { lang: 'bash' }),
        warn('Only share the <strong>.pub</strong> file (the public key). The <code>id_ed25519</code> file (the private key) must <strong>never</strong> be sent to anyone, uploaded to GitHub, or placed in a project folder.'),
        tip('The GitHub CLI (<code>gh</code>) lets you create repos and open Pull Requests right from the terminal: <code>gh auth login</code>, <code>gh repo create</code>, <code>gh pr create</code>. Very handy when following the workflow in lesson 25.'),

        h('6. Docker'),
        p('Docker runs applications in <strong>containers</strong>: pre-packaged, isolated environments that are identical on every machine. In this course you mainly use it to run <strong>PostgreSQL, Redis, Kafka</strong>… with a single command, then delete them without leaving any mess behind.'),
        table(['Option', 'Notes'], [
          ['<strong>Docker Desktop</strong>', 'Easiest for beginners (Windows/macOS). Large companies may need a paid license: check the terms'],
          ['Rancher Desktop / Podman Desktop', 'Free alternatives; the commands are nearly identical'],
          ['Linux', 'Install Docker Engine directly through your package manager'],
        ]),
        ul([
          '<strong>Windows:</strong> Docker Desktop uses <strong>WSL 2</strong>. If prompted, enable WSL 2 and restart; you must enable virtualization in the BIOS if it is not already on.',
          'Allocate just enough resources (for example 4 GB of RAM) in Docker Desktop settings, otherwise your machine will slow down.',
        ]),
        code(J`
docker --version
docker run hello-world                              # pulls a tiny image, runs it and prints a greeting: Docker works

# Try a real database (used in Phase 3):
docker run --name pg -e POSTGRES_PASSWORD=dev -p 5432:5432 -d postgres:17
docker ps                                           # which containers are running
docker logs pg                                      # view the logs
docker stop pg && docker rm pg                      # stop and remove when done
`, { lang: 'bash' }),
        warn('<code>docker system prune</code> removes stopped containers, networks and unused images: useful when your disk is full, but it <strong>deletes data</strong> if you keep important data in a container without a volume. Read the confirmation prompt carefully before typing <code>y</code>.'),

        h('7. Terminal basics'),
        p('Most tools in this course use the command line. On Windows, use <strong>Windows Terminal</strong> with PowerShell (or Git Bash; or WSL 2 if you prefer a Linux environment). Commonly used commands:'),
        table(['Task', 'PowerShell', 'bash (macOS/Linux/Git Bash)'], [
          ['Current directory', '<code>pwd</code>', '<code>pwd</code>'],
          ['List files', '<code>ls</code> (or <code>dir</code>)', '<code>ls -la</code>'],
          ['Change directory', '<code>cd folder</code>, <code>cd ..</code>', 'Same'],
          ['Create a directory', '<code>mkdir hello</code>', '<code>mkdir -p hello</code>'],
          ['View a file\'s contents', '<code>cat file</code> / <code>Get-Content file</code>', '<code>cat file</code>'],
          ['Search for a string in a file', '<code>Select-String "x" file</code>', '<code>grep "x" file</code>'],
          ['Environment variable', '<code>$env:JAVA_HOME</code>', '<code>$JAVA_HOME</code>'],
          ['Find a program in PATH', '<code>where.exe java</code> or <code>Get-Command java</code>', '<code>which java</code>'],
          ['Stop a running program', '<code>Ctrl+C</code>', '<code>Ctrl+C</code>'],
        ]),
        tip('Press <strong>Tab</strong> to autocomplete file/folder names, the up arrow to recall previous commands, and <code>Ctrl+R</code> (bash) to search commands you have typed. After a few days it becomes second nature.'),

        h('8. End-of-lesson checklist'),
        code(J`
java -version            # → 25
javac -version           # → 25
git --version
docker --version
docker run hello-world   # → "Hello from Docker!"
ssh -T git@github.com    # → "successfully authenticated"
mvn -v                   # (if installed globally) → "Java version: 25"
`, { lang: 'bash' }),
        p('If every line passes, your environment is ready. The next lesson sets up your first project.'),
      ],
      summary: [
        'You need JDK 25 (with javac), an IDE, Git (+GitHub), Docker, and some comfort with the terminal; Maven/Gradle are already available through the wrapper.',
        '<code>java -version</code> and <code>javac -version</code> must both report 25; if not, check <code>PATH</code> and <code>JAVA_HOME</code>.',
        'Use an SSH key for GitHub; never share your private key.',
        'Docker is used to run supporting services (PostgreSQL…) without installing them on your machine.',
      ],
      exercises: [
        { title: 'Install and verify JDK 25', desc: 'Install JDK 25, open a <em>new</em> terminal window, run <code>java -version</code> and <code>javac -version</code>, and print <code>JAVA_HOME</code>. Take a screenshot of the result (or paste it into your notes).', hint: 'Use <code>where.exe java</code> or <code>which -a java</code> to see every java in PATH and their priority order.' },
        { title: 'Create a project in IntelliJ', desc: 'Create a Maven project <code>hello</code> with JDK 25, write a class with <code>main</code> that prints "Hello", and run it with <code>Shift+F10</code>. Try deliberately mistyping a word to see how the IDE reports errors, and use <code>Alt+Enter</code> to fix it.', hint: 'Type <code>psvm</code> + Tab and <code>sout</code> + Tab to generate code quickly.' },
        { title: 'GitHub over SSH', desc: 'Create an SSH key, add it to GitHub, and verify with <code>ssh -T git@github.com</code>. Create an empty repo named <code>java-spring-journey</code> and <code>git clone</code> it using the SSH address.', hint: 'The SSH address looks like <code>git@github.com:your-name/java-spring-journey.git</code>.' },
        { title: 'Your first container', desc: 'Run <code>hello-world</code>, then PostgreSQL with <code>docker run</code> as shown above. Use <code>docker exec -it pg psql -U postgres</code> to enter the SQL prompt, type <code>SELECT version();</code>, then stop and remove the container.', hint: 'If port 5432 is already taken, change it to <code>-p 5433:5432</code>.' },
      ],
      quiz: [
        { q: 'Why does <code>javac -version</code> report "not recognized" even though <code>java -version</code> works?', options: ['The operating system is broken', 'Only a JRE is installed, or the JDK\'s <code>bin</code> is not in PATH', 'Maven needs to be installed', 'Java 25 does not include javac'], answer: 1, explain: 'Only a JDK has the <code>javac</code> compiler. Install a JDK and make sure its <code>bin</code> folder is in PATH.' },
        { q: 'Which file of the SSH key pair should you share with GitHub?', options: ['<code>id_ed25519</code> (private key)', '<code>id_ed25519.pub</code> (public key)', 'Both', 'Neither, use a password'], answer: 1, explain: 'Only the public key (.pub) goes to GitHub. The private key must be kept absolutely secret.' },
        { q: 'What is the main purpose of Docker in this course?', options: ['Writing Java code', 'Running supporting services such as PostgreSQL and Redis without installing them on your machine', 'Replacing Git', 'Compiling Java'], answer: 1, explain: 'A single <code>docker run</code> command sets up a service, and you wipe it clean when done.' },
        { q: '<code>java -version</code> reports 21 even though you installed JDK 25. What is the most likely cause?', options: ['JDK 25 is corrupted', 'Another JDK 21 comes first in PATH', 'You need to restart IntelliJ', 'Maven is not installed'], answer: 1, explain: 'The operating system runs the first <code>java</code> it finds in PATH. Use <code>where.exe java</code>/<code>which -a java</code> to check the order.' },
      ],
    },

    /* ───────────────────────── LESSON 2 ───────────────────────── */
    2: {
      time: '90 min', level: 'Beginner',
      goals: [
        'Understand the standard directory layout of a Java project and the package/file-name rules',
        'Read and write a minimal pom.xml / build.gradle.kts that runs a Java 25 program',
        'Know how to compile and run manually with javac/java so you understand what the IDE and Maven do',
        'Manage multiple JDK versions with SDKMAN (or an equivalent tool) and pin the version for a project',
        'Set up the repo "hygiene" files: .gitignore, .editorconfig, README',
      ],
      blocks: [
        h('1. What does a Java project consist of?'),
        code(J`
hello/
├── pom.xml                             build file (Maven)  — or build.gradle.kts (Gradle)
├── .gitignore  .editorconfig  README.md
└── src/
    ├── main/
    │   ├── java/                       source code
    │   │   └── com/example/hello/
    │   │       └── App.java            package com.example.hello  →  directory com/example/hello
    │   └── resources/                  configuration files, resources (application.yml later)
    └── test/
        ├── java/                       test code (JUnit)
        └── resources/
`, { lang: 'text' }),
        p('This is the <strong>standard Maven convention</strong> (Gradle uses the same layout). Every tool, IDE and new team member understands it immediately, so do not invent your own.'),
        h3('Package and file-name rules'),
        ul([
          '<strong>The package name matches the directory:</strong> with <code>package com.example.hello;</code> the file lives in <code>com/example/hello/</code>.',
          'Package naming convention: <strong>reversed domain name, lowercase</strong> (<code>com.company.project</code>). If you have no domain, use <code>com.example</code> or <code>io.github.your-name</code>.',
          'A file can contain one <code>public</code> class, and <strong>the file name must match that class name</strong>: <code>public class App</code> goes in <code>App.java</code> (case-sensitive).',
          'Class names: <code>PascalCase</code>; methods/variables: <code>camelCase</code>; constants: <code>UPPER_SNAKE_CASE</code>; packages: lowercase with no underscores.',
        ]),

        h('2. Compile and run manually'),
        p('Before using automated tools, do it by hand once to see what is underneath:'),
        code(J`
package com.example.hello;

public class App {
    public static void main(String[] args) {
        System.out.println("Hello from " + App.class.getName());
    }
}
`, { title: 'src/main/java/com/example/hello/App.java' }),
        code(J`
# From the project root directory
javac -d out src/main/java/com/example/hello/App.java     # compile: creates out/com/example/hello/App.class
java -cp out com.example.hello.App                        # run: classpath = out, fully qualified class name
`, { lang: 'bash', out: 'Hello from com.example.hello.App' }),
        ul([
          '<code>-d out</code>: where to put the <code>.class</code> files (keeping the package structure).',
          '<code>-cp out</code> (<em>classpath</em>): the list of places where the JVM looks for classes. External libraries (<code>.jar</code> files) are added here too; managing them automatically is exactly why Maven/Gradle exist.',
          'You must use the <strong>fully qualified class name</strong> (<code>com.example.hello.App</code>), not the file name.',
        ]),
        warn('A common error: <code>Error: Could not find or load main class App</code>. Causes: running with the wrong class name (missing package), a wrong classpath, or being in the wrong directory. Check those three things.'),

        h('3. Maven: a minimal pom.xml'),
        code(J`
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <groupId>com.example</groupId>
  <artifactId>hello</artifactId>
  <version>1.0.0-SNAPSHOT</version>

  <properties>
    <maven.compiler.release>25</maven.compiler.release>        <!-- compile for Java 25 -->
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>

  <build>
    <plugins>
      <plugin>                                                  <!-- package a runnable jar: java -jar -->
        <artifactId>maven-jar-plugin</artifactId>
        <configuration>
          <archive>
            <manifest>
              <mainClass>com.example.hello.App</mainClass>
            </manifest>
          </archive>
        </configuration>
      </plugin>
    </plugins>
  </build>
</project>
`, { lang: 'xml', title: 'pom.xml' }),
        code(J`
mvn wrapper:wrapper                    # creates mvnw, mvnw.cmd, .mvn/ (only needed once, requires Maven installed)

./mvnw compile                         # compile
./mvnw package                         # compile + test + package target/hello-1.0.0-SNAPSHOT.jar
java -jar target/hello-1.0.0-SNAPSHOT.jar
./mvnw clean                           # delete the target/ directory
`, { lang: 'bash', out: 'Hello from com.example.hello.App' }),
        note('In PowerShell, run the wrapper with <code>.\\mvnw</code> (or <code>.\\mvnw.cmd</code>). Phase 3 (lesson 24) goes deeper: dependencies, scopes, BOMs, multi-module builds, profiles.'),

        h('4. Gradle: the equivalent'),
        code(J`
// build.gradle.kts
plugins {
    java
    application
}

group = "com.example"
version = "1.0.0-SNAPSHOT"

java {
    toolchain { languageVersion = JavaLanguageVersion.of(25) }     // Gradle finds / downloads JDK 25 itself
}

application {
    mainClass = "com.example.hello.App"
}
`, { lang: 'kotlin', title: 'build.gradle.kts' }),
        code(J`
// settings.gradle.kts
rootProject.name = "hello"
`, { lang: 'kotlin', title: 'settings.gradle.kts' }),
        code(J`
gradle wrapper                         # creates gradlew, gradlew.bat, gradle/wrapper/
./gradlew run                          # compile, then run the main class
./gradlew build                        # build + test + jar in build/libs/
`, { lang: 'bash' }),
        table(['Task', 'Maven', 'Gradle'], [
          ['Compile', '<code>./mvnw compile</code>', '<code>./gradlew compileJava</code>'],
          ['Run tests', '<code>./mvnw test</code>', '<code>./gradlew test</code>'],
          ['Package', '<code>./mvnw package</code>', '<code>./gradlew build</code>'],
          ['Clean up', '<code>./mvnw clean</code>', '<code>./gradlew clean</code>'],
          ['Output directory', '<code>target/</code>', '<code>build/</code>'],
        ]),
        tip('This course uses <strong>Maven</strong> as the primary tool. Pick one tool and stick with it within a project: do not let <code>pom.xml</code> and <code>build.gradle.kts</code> coexist.'),

        h('5. Managing multiple JDK versions'),
        p('You will meet projects that run Java 17, 21 and 25. Overwriting installs or editing environment variables by hand easily causes confusion. Version managers solve this:'),
        table(['Tool', 'Platform', 'Notes'], [
          ['<strong>SDKMAN</strong>', 'macOS, Linux, WSL, Git Bash', 'The most popular for Java; also manages Maven, Gradle, Spring Boot CLI'],
          ['<strong>mise</strong> / asdf', 'macOS, Linux, Windows (mise)', 'Manages many languages at once, reads <code>.tool-versions</code>'],
          ['<strong>IntelliJ</strong> (Download JDK)', 'All platforms', 'Download and select a JDK right in the IDE; does not change the terminal\'s JDK'],
          ['<strong>Gradle/Maven toolchains</strong>', 'All platforms', 'The project declares "needs Java 25" and the tool finds a matching JDK itself'],
        ]),
        code(J`
# Install SDKMAN (macOS / Linux / WSL / Git Bash)
curl -s "https://get.sdkman.io" | bash
source "$HOME/.sdkman/bin/sdkman-init.sh"

sdk list java                          # list available JDKs; the Identifier column is what you use to install
sdk install java 25.0.1-tem            # e.g. Temurin 25 (take the correct Identifier from the list command above)
sdk default java 25.0.1-tem            # set as the default for every new terminal
sdk use java 21.0.8-tem                # switch only for the current terminal
sdk current java

sdk install maven                      # install other tools too
`, { lang: 'bash' }),
        p('To <strong>pin the version for a project</strong>, place a <code>.sdkmanrc</code> file in the root directory and run <code>sdk env</code>:'),
        code(J`
# .sdkmanrc
java=25.0.1-tem
maven=3.9.11
`, { lang: 'text', title: '.sdkmanrc' }),
        note('Identifiers (for example <code>25.0.1-tem</code>) change with each patch release; always take them from <code>sdk list java</code>. On plain Windows (PowerShell), SDKMAN does not run directly: use WSL, Git Bash, or simply install JDK 25 with winget and let IntelliJ/toolchains handle the rest.'),

        h('6. Repo "hygiene" files'),
        code(J`
# .gitignore (abridged)
target/
build/
out/
.idea/
*.iml
.vscode/
.DS_Store
Thumbs.db
.env
*.pem
`, { lang: 'text', title: '.gitignore' }),
        code(J`
# .editorconfig — the whole team (and every IDE) uses the same formatting rules
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true
indent_style = space
indent_size = 4

[*.{yml,yaml,json,xml}]
indent_size = 2
`, { lang: 'text', title: '.editorconfig' }),
        code(J`
# hello

A one-line description of what the project does.

## Requirements
- JDK 25

## Run
    ./mvnw package
    java -jar target/hello-1.0.0-SNAPSHOT.jar

## Test
    ./mvnw test
`, { lang: 'text', title: 'README.md' }),
        tip('A good README answers three questions: <strong>what is this project, what do you need to run it, and which command runs it</strong>. Practice writing one from your very first project; the first reader is often yourself three months later.'),
        warn('Add <code>.gitignore</code> <strong>before</strong> the first commit. If <code>target/</code> or <code>.idea/</code> has already been committed, adding them to <code>.gitignore</code> does not remove them: you must run <code>git rm -r --cached target</code> (lesson 25).'),
      ],
      summary: [
        'Standard layout: <code>src/main/java</code>, <code>src/main/resources</code>, <code>src/test/java</code>; the package matches the directory; the file name matches the public class.',
        'Manual compile: <code>javac -d out …</code> and <code>java -cp out fully.qualified.ClassName</code>; Maven/Gradle do that and manage libraries for you.',
        'A minimal Maven setup needs <code>maven.compiler.release=25</code>; use the wrapper (<code>mvnw</code>/<code>gradlew</code>).',
        'SDKMAN / toolchains / IntelliJ let you use multiple JDKs; <code>.sdkmanrc</code> pins the version for a project.',
        'Keep the repo clean: <code>.gitignore</code>, <code>.editorconfig</code>, <code>README.md</code> from the start.',
      ],
      exercises: [
        { title: 'Compile by hand', desc: 'Without an IDE or Maven: create the directory structure, write <code>App.java</code> with <code>package com.example.hello</code>, compile with <code>javac -d out</code> and run with <code>java -cp out</code>. Deliberately use a wrong fully qualified class name to read the error message.', hint: 'Use the fully qualified class name (including the package), not the file path.' },
        { title: 'A complete Maven project', desc: 'Create a Maven project <code>hello</code> with the <code>pom.xml</code> above, generate the wrapper, run <code>./mvnw package</code>, then <code>java -jar</code>. Remove the <code>mainClass</code> configuration from the pom and observe the "no main manifest attribute" error.', hint: 'If you have no global Maven, create the project with IntelliJ and take the wrapper from there, or use <code>mvn wrapper:wrapper</code> after installing it.' },
        { title: 'Translate to Gradle', desc: 'Create a Gradle version of the same project in a different folder (<code>hello-gradle</code>) with the <code>application</code> plugin and <code>./gradlew run</code>. Compare the number of files, the length of the build file, and the output directory.', hint: '<code>gradle init</code> asks a few questions and generates the skeleton; choose "application", Java, Kotlin DSL.' },
        { title: 'Two JDK versions', desc: 'Install JDK 21 alongside JDK 25 (SDKMAN or IntelliJ). Compile the same file with <code>--release 21</code> and <code>--release 25</code>, then run each with a different JDK; record the <code>UnsupportedClassVersionError</code> when running a Java 25 class on a JVM 21.', hint: '<code>javap -v App.class | findstr "major"</code> (Windows) or <code>grep major</code> shows the class version (69 = Java 25).' },
      ],
      quiz: [
        { q: 'The file <code>App.java</code> has <code>package com.example.hello;</code>. Where must it be located?', options: ['Anywhere inside <code>src</code>', '<code>src/main/java/com/example/hello/App.java</code>', '<code>src/com.example.hello/App.java</code>', 'The project root directory'], answer: 1, explain: 'The directory structure must match the package name (each dot is one directory level).' },
        { q: 'Why use <code>mvnw</code> (the wrapper) instead of an installed <code>mvn</code>?', options: ['It runs faster', 'It automatically downloads the right Maven version so everyone and CI use the same version', 'It is required by law', 'So that no JDK is needed'], answer: 1, explain: 'The wrapper is committed with the project and guarantees a consistent Maven version.' },
        { q: 'Which command runs the class <code>App</code> in package <code>com.example.hello</code> that was compiled into the <code>out</code> directory?', options: ['<code>java out/App.class</code>', '<code>java -cp out com.example.hello.App</code>', '<code>java App</code>', '<code>javac -cp out App</code>'], answer: 1, explain: 'You need the classpath (<code>-cp out</code>) and the fully qualified class name (including the package).' },
        { q: 'What is the purpose of the <code>.sdkmanrc</code> file?', options: ['Storing passwords', 'Pinning the JDK/tool versions for a project so everyone uses the same ones', 'Configuring Git', 'Automatic compilation'], answer: 1, explain: 'Run <code>sdk env</code> in the project directory to switch to the declared versions.' },
      ],
    },

    /* ───────────────────────── LESSON 3 ───────────────────────── */
    3: {
      time: '90 min', level: 'Beginner',
      goals: [
        'Run a Java program in three ways: run the source file directly, javac + java, and jshell',
        'Write programs using Java 25 compact source files and instance main; understand the main-method selection rules',
        'Read compile error messages and runtime stack traces; fix common beginner errors on your own',
        'Use the IDE debugger: breakpoints, step over/into, inspecting variables',
        'Know when to move from a simple file to a full class',
      ],
      blocks: [
        h('1. Three ways to run a Java program'),
        table(['Way', 'Command', 'Use when'], [
          ['<strong>Run the source file directly</strong>', '<code>java Hello.java</code>', 'Learning, experiments, small scripts: no separate compile step'],
          ['<strong>Compile, then run</strong>', '<code>javac Hello.java</code> → <code>java Hello</code>', 'Understanding the process; multi-file projects without a build tool'],
          ['<strong>jshell</strong> (REPL)', '<code>jshell</code>', 'Quickly trying single expressions, checking an API'],
          ['<strong>IDE / Maven / Gradle</strong>', '<code>Shift+F10</code>, <code>./mvnw …</code>', 'Real projects (mainly from lesson 2 onward)'],
        ]),
        code(J`
jshell> int x = 6 * 7
x ==> 42

jshell> "java".toUpperCase()
$2 ==> "JAVA"

jshell> List.of(3, 1, 2).stream().sorted().toList()
$3 ==> [1, 2, 3]

jshell> /exit
`, { lang: 'text', title: 'jshell — enter one Java statement at a time' }),
        tip('<code>jshell</code> already auto-<code>import</code>s the common packages (<code>java.util.*</code>, <code>java.util.stream.*</code>…). Whenever you are unsure what a method does, try it there instead of guessing.'),

        h('2. Your first program: compact source files (Java 25)'),
        p('In the past, "hello world" required a class, <code>public static void main(String[] args)</code>… far too many concepts for a beginner. Java 25 (<code>JEP 512</code>, final) lets you write it concisely:'),
        code(J`
void main() {
    IO.println("Hello, Java 25!");
}
`, { title: 'Hello.java', out: 'Hello, Java 25!' }),
        code(J`
java Hello.java
`, { lang: 'bash' }),
        p('The class name is derived from the file name. What you get "for free" when writing a file this way:'),
        ul([
          '<strong>No class declaration needed</strong>: the compiler wraps your code in a hidden class (named after the file).',
          '<strong>Top-level methods and fields</strong>: write them directly outside any class.',
          '<strong>Automatic <code>import module java.base</code></strong> (lesson 17): use <code>List</code>, <code>Map</code>, <code>Path</code>, <code>LocalDate</code>… without imports.',
          '<strong>The <code>IO</code> utility class</strong> in <code>java.lang</code>: <code>IO.println</code>, <code>IO.print</code>, <code>IO.readln</code>, available without an import.',
          '<strong>The <code>main</code> method needs no <code>public static</code></strong> or <code>String[] args</code> (instance main).',
        ]),
        code(J`
// Calc.java — read input, compute, use top-level methods and fields
final double VAT = 0.1;                                       // field

double withVat(double price) {                                // method
    return price * (1 + VAT);
}

void main() {
    String text = IO.readln("Enter price (VND): ");           // print a prompt, then read a line
    double price = Double.parseDouble(text.strip());
    IO.println("Price with VAT: " + withVat(price));

    var nums = List.of(3, 1, 2);                              // List works without an import
    IO.println(nums.stream().sorted().toList());
}
`, { title: 'Calc.java', out: 'Enter price (VND): 100000\nPrice with VAT: 110000.00000000001\n[1, 2, 3]' }),
        note('The number <code>110000.00000000001</code> is exactly the <code>double</code> rounding error mentioned in lesson 4: for money, use <code>BigDecimal</code> or a <code>long</code> in the smallest unit.'),

        h('3. Rules for choosing the main method'),
        p('When running, Java looks for the entry point in priority order (top to bottom, using the first one found):'),
        table(['Priority', 'Signature', 'Notes'], [
          ['1', '<code>static void main(String[] args)</code>', 'The traditional form'],
          ['2', '<code>static void main()</code>', 'Static, no parameters'],
          ['3', '<code>void main(String[] args)</code>', 'Instance: the JVM creates an object with the no-argument constructor and then calls it'],
          ['4', '<code>void main()</code>', 'Instance, no parameters: the shortest form'],
        ]),
        ul([
          'The <code>main</code> method must not be <code>private</code>; if you use instance main, an accessible no-argument constructor must exist.',
          'For command-line arguments, use the form with <code>String[] args</code>.',
        ]),
        code(J`
// Args.java
void main(String[] args) {
    IO.println("Got " + args.length + " arguments");
    for (String a : args) IO.println(" - " + a);
}
`, { title: 'Args.java' }),
        code(J`
java Args.java hello world "big planet"
# Got 3 arguments
#  - hello
#  - world
#  - big planet
`, { lang: 'bash' }),
        tip('Running <strong>multi-file</strong> source: since Java 22, <code>java Main.java</code> can use other <code>.java</code> files in the same directory without compiling them separately. Handy for small exercises with a few classes. For real projects use Maven/Gradle (lesson 2).'),
        code(J`
#!/usr/bin/env java --source 25
void main() {
    IO.println("Running like a script!");
}
`, { lang: 'text', title: 'hello (no .java extension) — a script on Linux/macOS' }),
        p('With the first line <code>#!/usr/bin/env java --source 25</code> and execute permission (<code>chmod +x hello</code>), you can run <code>./hello</code> like a script.'),

        h('4. From a simple file to a full class'),
        p('A compact source file is a learning step, not the destination. The two equivalent forms:'),
        code(J`
// Compact form (learning, scripts)             // Full form (real projects, Spring Boot)
void main() {                                   public class Hello {
    IO.println("Hello");                            public static void main(String[] args) {
}                                                       System.out.println("Hello");
                                                    }
                                                }
`, { lang: 'text' }),
        table(['Use compact when', 'Switch to a full class when'], [
          ['Learning syntax, trying ideas, small exercises', 'You have multiple classes, packages, external libraries'],
          ['Quick automation scripts', 'You use Maven/Gradle, tests, Spring Boot'],
          ['One file is enough', 'You need a <code>public</code> API, inheritance, many interacting classes'],
        ]),
        warn('A compact source file <strong>has no <code>package</code></strong> and is a hidden class; other classes cannot reference it as a library (except those in the same directory when running in multi-file mode). Spring Boot requires explicit classes and packages, so from Phase 4 you use full classes.'),

        h('5. Reading errors'),
        p('There are two kinds of errors, appearing at two different times:'),
        table(['', 'Compile error', 'Runtime error (exception)'],  [
          ['When', 'Before the program runs', 'While the program is running'],
          ['Cause', 'Wrong syntax, wrong types, missing declarations', 'Data/state is not what you expected'],
          ['IDE', 'Red underline as you type', 'Shows a stack trace in the Run window'],
        ]),
        code(J`
Main.java:5: error: cannot find symbol
        int total = pricee * 2;
                    ^
  symbol:   variable pricee
  location: class Main
1 error
`, { lang: 'text', title: 'Compile error: read from the top' }),
        p('How to read it: <strong>file name : line number</strong> → <strong>error description</strong> → the code line with a <code>^</code> marking the position → extra information. You only need to read the <em>first error</em>; later errors are often consequences.'),
        code(J`
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Calc.divide(Calc.java:7)
	at Calc.main(Calc.java:12)
`, { lang: 'text', title: 'Runtime stack trace' }),
        p('How to read a stack trace: the <strong>first line</strong> tells you the <em>exception type and message</em>; the <code>at …</code> lines show the <em>call chain</em>, the top line is where the error happened (<code>Calc.java:7</code>), and the line below is the caller. Open that exact file and line first.'),
        table(['Message', 'Usually caused by', 'How to fix'], [
          ['<code>cannot find symbol</code>', 'A mistyped variable/method name, a missing <code>import</code>, a forgotten declaration', 'Check spelling and case; let the IDE suggest the import (<code>Alt+Enter</code>)'],
          ['<code>&#39;;&#39; expected</code>','A missing semicolon or bracket on the <em>previous</em> line', 'Look closely at the line above the reported spot'],
          ['<code>incompatible types: possible lossy conversion from double to int</code>', 'Assigning a floating-point number to an <code>int</code>', 'Cast deliberately <code>(int) x</code> or change the variable type'],
          ['<code>missing return statement</code>', 'A method has a branch that does not <code>return</code>', 'Add a <code>return</code> in every branch'],
          ['<code>class X is public, should be declared in a file named X.java</code>', 'The file name does not match the public class name', 'Rename the file or the class'],
          ['<code>NullPointerException</code>', 'Calling a method on a variable that is <code>null</code>', 'Find which variable is null on the reported line (lesson 38)'],
          ['<code>ArrayIndexOutOfBoundsException</code>', 'An index outside the array', 'Remember indexes run from 0 to <code>length - 1</code>'],
          ['<code>NumberFormatException</code>', 'The string is not a number', 'Validate input, catch the exception (lesson 11)'],
        ]),
        tip('When you are stuck: (1) read the <strong>entire</strong> error message, (2) open the exact file/line, (3) shrink the problem (comment out code), (4) only then ask or search — and when asking, paste the first error verbatim along with the relevant code, not a blurry screenshot.'),

        h('6. The debugger — watch your program run step by step'),
        p('Using <code>System.out.println</code> to "guess" values is the slow way. A debugger lets you pause the program midway and inspect everything.'),
        code(J`
double average(int[] scores) {
    int sum = 0;
    for (int s : scores) {          // ← set a breakpoint here (click the left gutter next to the line number)
        sum += s;
    }
    return sum / scores.length;     // logic bug: integer division! The debugger helps you see sum and the result
}
`),
        ol([
          '<strong>Set a breakpoint:</strong> click the left gutter of the line (a red dot appears).',
          '<strong>Run in Debug mode</strong> (<code>Shift+F9</code>): the program pauses when it reaches the breakpoint.',
          'Watch the <strong>Variables</strong> window (variable values) and <strong>Frames/Call stack</strong> (who called whom).',
          'Use the control buttons: <strong>Step Over</strong> (<code>F8</code>: run the current line), <strong>Step Into</strong> (<code>F7</code>: go into the called method), <strong>Step Out</strong> (<code>Shift+F8</code>: finish the current method), <strong>Resume</strong> (<code>F9</code>: continue to the next breakpoint).',
          '<strong>Watch / Evaluate Expression</strong> (<code>Alt+F8</code>): type an expression to see its value immediately (for example <code>sum / (double) scores.length</code>).',
          '<strong>Conditional breakpoint:</strong> right-click the red dot and set a condition (for example <code>s &lt; 0</code>) so it only stops when needed.',
        ]),
        note('The debugger is the most important skill after learning to write code. Practice it from the very first lesson: people who read code with a debugger learn many times faster than those who only read with their eyes.'),
      ],
      summary: [
        'Run <code>java Hello.java</code> directly, or <code>javac</code> + <code>java</code>, or experiment quickly in <code>jshell</code>.',
        'Compact source file: <code>void main()</code> + <code>IO.println</code>; <code>import module java.base</code> is built in; Java picks main using a 4-form priority order.',
        'Compact is for learning and scripts; real projects use full classes and packages.',
        'Read compile errors starting from the first one; read a stack trace from the first line and the topmost <code>at</code> line.',
        'Use the debugger: breakpoints, step over/into/out, watch, conditional breakpoints.',
      ],
      exercises: [
        { title: 'Three ways to run', desc: 'Write <code>Hello.java</code> in compact style and run it in turn with: <code>java Hello.java</code>; rewrite it as a full class and use <code>javac</code> + <code>java</code>; then try a few expressions in <code>jshell</code>.', hint: 'For the full-class form, the file name must be <code>Hello.java</code>.' },
        { title: 'Command-line calculator', desc: 'Write <code>Calc.java</code> that takes two numbers and an operator via command-line arguments (<code>java Calc.java 6 * 7</code> — note that <code>*</code> needs quotes in some shells) and prints the result; handle missing arguments and invalid numbers with clear messages.', hint: 'Use <code>switch</code> on the operator; use <code>try/catch (NumberFormatException)</code>.' },
        { title: 'Hunt errors by reading', desc: 'Given code with 5 deliberate compile errors (wrong variable name, missing semicolon, missing return, incompatible type, missing import). Fix each error in the order reported; write down what each error means and how you recognized it.', hint: 'Fix only the <em>first error</em> and recompile: many later errors may disappear on their own.' },
        { title: 'Debug all the way', desc: 'With the <code>average</code> function above, set a breakpoint, step through the loop to watch <code>sum</code> change, use Evaluate Expression to prove that <code>sum / scores.length</code> is integer division, then fix the bug. Try a conditional breakpoint that stops when <code>s &lt; 0</code>.', hint: 'Change it to <code>(double) sum / scores.length</code>.' },
      ],
      quiz: [
        { q: 'What is the main difference between a compact source file and a traditional class?', options: ['It runs faster', 'No need to declare a class, public static or String[] args; IO and the java.base import are built in', 'It only runs on Linux', 'You cannot use List'], answer: 1, explain: 'The compiler wraps your code in a hidden class and imports <code>java.base</code> for you, reducing the concepts you need to know when starting out.' },
        { q: 'When reading a stack trace, which <code>at …</code> line shows where the error occurred?', options: ['The bottom line', 'The first (topmost) <code>at</code> line', 'The line in the middle', 'The last line of the file'], answer: 1, explain: 'The topmost <code>at</code> line is where the exception was thrown; the lines below are the call chain leading to it.' },
        { q: 'In the debugger, how does <strong>Step Into</strong> differ from <strong>Step Over</strong>?', options: ['No difference', 'Step Into goes inside the called method; Step Over runs the whole current line without going in', 'Step Over stops the program', 'Step Into removes the breakpoint'], answer: 1, explain: 'Step Over runs past the statement; Step Into jumps into the body of the method that the line calls.' },
        { q: 'A program has both <code>static void main(String[] args)</code> and <code>void main()</code>. Which one does Java choose?', options: ['<code>void main()</code>', '<code>static void main(String[] args)</code> (highest priority)', 'It reports an error', 'It picks randomly'], answer: 1, explain: 'The traditional form has the highest priority in the entry-point selection order.' },
      ],
    },

    /* ─────────────────────── PHASE 0 CHECKPOINT ─────────────────────── */
    p0: {
      time: '2–3 hours', level: 'Beginner',
      project: true,
      goals: [
        'Have a GitHub repo serving as a "learning journal" for the whole course, with a clear structure',
        'Write your first program (Doctor) that checks your own environment',
        'Confirm the whole toolchain works before moving on to Phase 1',
      ],
      blocks: [
        h('1. The assignment'),
        p('Create a repo <code>java-spring-journey</code> that holds all the deliverables of the course, then write the <strong>Doctor</strong> program: a compact source file that prints an environment report (Java version, operating system, <code>JAVA_HOME</code>) and checks whether the <code>git</code>, <code>docker</code>, <code>mvn</code> tools can run.'),

        h('2. Requirements'),
        h3('A. Repo'),
        ul([
          'A public or private GitHub repo named <code>java-spring-journey</code>, cloned over SSH.',
          'Has <code>README.md</code> (description, how to run), <code>.gitignore</code>, <code>.editorconfig</code> at the root.',
          'Phase directories: <code>phase0-doctor/</code>, <code>phase0-hello-maven/</code>; later phases will add <code>phase1-library-cli/</code>, <code>phase2-link-checker/</code>…',
          'Commit following Conventional Commits (<code>feat:</code>, <code>docs:</code>, <code>chore:</code>), at least <strong>4 meaningful commits</strong>; one change per commit.',
        ]),
        h3('B. Doctor.java (compact source file)'),
        p('Run it with <code>java Doctor.java</code> and print output like the following (values depend on your machine):'),
        code(J`
=== Java Doctor ===
Java      : 25.0.1 (Eclipse Adoptium)            [OK]
JAVA_HOME : C:\Program Files\Eclipse Adoptium\...  [OK]
OS        : Windows 11 (amd64)
Directory : F:\java-spring-journey\phase0-doctor
git       : git version 2.4x.x                    [OK]
docker    : Docker version 2x.x.x                 [OK]
mvn       : Apache Maven 3.9.x                    [NOT FOUND]
`, { lang: 'text' }),
        ul([
          'Read system information with <code>System.getProperty</code> (<code>java.version</code>, <code>java.vendor</code>, <code>os.name</code>, <code>os.arch</code>, <code>user.dir</code>) and <code>System.getenv("JAVA_HOME")</code>.',
          'Run external commands with <code>ProcessBuilder</code>, read the first line of the output, with a <strong>timeout</strong> (5 seconds).',
          'Print <code>[OK]</code> if the command runs, <code>[NOT FOUND]</code> if not (the program must not crash).',
          'Print a warning if <code>java.version</code> does not start with <code>25</code>.',
          'Return a non-zero <strong>exit code</strong> (<code>System.exit(1)</code>) if a required tool (<code>java</code>, <code>git</code>) is missing.',
        ]),
        code(J`
// Suggested skeleton (complete it yourself)
String run(String... command) {
    try {
        var process = new ProcessBuilder(command).redirectErrorStream(true).start();
        if (!process.waitFor(5, TimeUnit.SECONDS)) {
            process.destroyForcibly();
            return null;                                           // timed out
        }
        String output = new String(process.getInputStream().readAllBytes()).strip();
        return output.lines().findFirst().orElse("");
    } catch (IOException e) {
        return null;                                               // this command does not exist
    } catch (InterruptedException e) {
        Thread.currentThread().interrupt();                        // restore the interrupt flag (lesson 18)
        return null;
    }
}

void main() {
    boolean windows = System.getProperty("os.name").startsWith("Windows");
    // On Windows, mvn is mvn.cmd, so run it through: cmd /c mvn -v
    String mvn = windows ? run("cmd", "/c", "mvn", "-v") : run("mvn", "-v");
    // … print the report
}
`),
        warn('On Windows, <code>ProcessBuilder("mvn")</code> often cannot find the command because <code>mvn</code> is actually <code>mvn.cmd</code>. Run it through <code>cmd /c</code> as hinted, or check <code>os.name</code> to choose how to call it.'),
        h3('C. The Maven project hello'),
        ul([
          '<code>phase0-hello-maven/</code> is a Maven project with the standard structure (lesson 2), Java 25, with <code>maven-jar-plugin</code> declaring <code>mainClass</code>.',
          'The class <code>com.example.hello.App</code> takes a name through a command-line argument and prints a greeting; with no argument it prints usage instructions.',
          'Has the Maven Wrapper; <code>./mvnw package</code> then <code>java -jar target/…jar Lan</code> prints correctly.',
        ]),
        h3('D. Docker'),
        ul([
          'Run PostgreSQL with Docker (<code>docker run … postgres:17</code>), enter <code>psql</code>, run <code>SELECT version();</code>, then stop and remove the container.',
          'Write <code>phase0-hello-maven/compose.yaml</code> (or at the repo root) describing PostgreSQL for reuse in Phase 3; verify with <code>docker compose up -d</code> / <code>down</code>.',
        ]),
        code(J`
# compose.yaml
services:
  postgres:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: dev           # for learning on a personal machine only
      POSTGRES_DB: shop
    ports:
      - "5432:5432"
`, { lang: 'yaml' }),

        h('3. Suggested structure'),
        code(J`
java-spring-journey/
├── README.md
├── .gitignore
├── .editorconfig
├── phase0-doctor/
│   └── Doctor.java
└── phase0-hello-maven/
    ├── pom.xml
    ├── mvnw, mvnw.cmd, .mvn/
    ├── compose.yaml
    └── src/main/java/com/example/hello/App.java
`, { lang: 'text' }),

        h('4. Self-assessment criteria'),
        ul([
          'Clone the repo into another folder, run <code>java phase0-doctor/Doctor.java</code> and <code>./mvnw package</code> in <code>phase0-hello-maven</code>: both work without any tweaking.',
          'Doctor reports correctly when you deliberately change <code>PATH</code> so that <code>docker</code> is lost (test by renaming the command in the program to a nonexistent one).',
          'No <code>target/</code> files, <code>.idea/</code>, or private keys appear anywhere in the Git history (check with <code>git log --stat</code>).',
          'The README is enough for someone else to set up and run the project without asking you.',
          'The Git history reads like a story: at least 4 small commits with clear messages.',
        ]),
        h3('Extensions'),
        ul([
          'Have Doctor also print: the JVM\'s max RAM (<code>Runtime.getRuntime().maxMemory()</code>), the number of CPU cores, the default time zone, the default encoding.',
          'Export the report to a <code>doctor-report.md</code> file using a text block and <code>Files.writeString</code> (lessons 5, 16).',
          'Add a check for whether port 5432 is open using a <code>Socket</code> with a timeout.',
          'Create a GitHub Actions workflow that runs <code>./mvnw package</code> on every push (preview of lesson 66).',
        ]),
      ],
      summary: [
        'You now have a learning-journal repo, a real working Java program, and all the tools needed to get started.',
        'Keep this repo: every end-of-phase project later will be added to it.',
        'Ready for <strong>Phase 1: Core Java</strong>.',
      ],
      exercises: [],
      quiz: [],
    },

  });
})();

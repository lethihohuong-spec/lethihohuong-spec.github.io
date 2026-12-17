// Trợ giúp chèn mã nguồn THẬT của dự án mẫu (projects/blog-api) vào bài học.
// Nguồn: window.BLOG_SRC do tools/build-blog-sources.mjs sinh từ các tag Git (step-01..step-11).
(function () {
  const { code, h, h3, p, ul, ol, note, warn, table, details } = window.B;

  // window.BLOG_LANG === 'en' khi các tệp bài tiếng Anh (js/i18n/en/phase12/) dựng khối; còn lại là tiếng Việt.
  const L = (vi, en) => (window.BLOG_LANG === 'en' ? en : vi);
  const SUBJECT_EN = {
    'step-01': 'bootstrap the Spring Boot 4.2 (Java 25) project and test infrastructure on a real PostgreSQL',
    'step-02': 'Flyway V1 schema, JPA entities and constraint tests on a real PostgreSQL',
    'step-03': 'Problem Details error contract, safe pagination',
    'step-04': 'registration, login, JWT and security',
    'step-05': 'post CRUD with owner-based authorization',
    'step-06': 'public list, search, tag filter, pagination, my posts, popular tags',
    'step-07': 'comments',
    'step-08': 'admin area and append-only audit log',
    'step-09': 'hardening and the central authorization checklist',
    'step-10': 'OpenAPI, correlation IDs, structured logs, per-environment configuration',
    'step-11': 'delivery: Docker, Compose, CI/CD, README, ADR',
  };
  const subjectOf = (step, meta) => (window.BLOG_LANG === 'en' && SUBJECT_EN[step]) || meta.subject.replace(/^step-\d+:\s*/, '').replace(/\s*\(\d+ test xanh\)/, '');

  const LANGS = { java: 'java', xml: 'xml', yaml: 'yaml', yml: 'yaml', sql: 'sql', properties: 'properties', json: 'json', md: 'text' };

  function langOf(path) {
    if (/(^|\/)Dockerfile$/.test(path)) return 'bash';
    const ext = path.split('.').pop();
    return LANGS[ext] || 'text';
  }

  function sourceOf(step, path) {
    const files = window.BLOG_SRC && window.BLOG_SRC[step];
    if (!files || !(path in files)) {
      throw new Error('Không có tệp "' + path + '" ở ' + step + ' trong blog-api-sources.js');
    }
    return files[path];
  }

  // Lấy các dòng từ dòng đầu tiên chứa `from` tới dòng đầu tiên chứa `to` (sau đó). Trích theo CHUỖI chứ không theo số dòng:
  // mã nguồn đã đóng băng theo tag nên ổn định, và người đọc thấy rõ đang xem đoạn nào.
  //
  // Quy ước cho dòng `to`:
  //  - nếu nó là một dòng ĐÓNG/HOÀN CHỈNH (kết thúc bằng `}` `;` hoặc là thẻ đóng như </dependencies>) thì nó được GIỮ LẠI;
  //  - nếu không (ví dụ dòng mở đầu của thành viên kế tiếp `void foo() {`, `@Override`, một dòng chú thích) thì nó chỉ là MỐC
  //    và bị loại, cùng các dòng trống / chú thích / annotation treo ở đuôi, để đoạn trích không kết thúc lửng lơ.
  const COMPLETE_LINE = /(^\s*<\/[\w:.-]+>\s*$)|([;}\]]\s*$)/;
  const HANGING_LINE = /^\s*$|^\s*(\/\/|\/\*|\*\/|\*)|^\s*@\w+(\(.*\))?\s*$/;

  function excerpt(text, from, to) {
    const lines = text.split('\n');
    const start = lines.findIndex((l) => l.includes(from));
    if (start < 0) throw new Error('Không thấy đoạn bắt đầu: ' + from);
    let end = lines.length - 1;
    if (to) {
      const rel = lines.slice(start).findIndex((l, i) => i > 0 && l.includes(to));
      if (rel < 0) throw new Error('Không thấy đoạn kết thúc: ' + to);
      end = start + rel;
      if (!COMPLETE_LINE.test(lines[end])) {
        end--;                                                    // loại dòng mốc
        while (end > start && HANGING_LINE.test(lines[end])) end--;
      }
    }
    return lines.slice(start, end + 1).join('\n');
  }

  // ───────────── "Làm từng bước": sinh tự động từ BLOG_META (danh sách tệp thật của từng tag) ─────────────
  const STEPS = () => Object.keys(window.BLOG_META).sort();
  const prevOf = (step) => { const all = STEPS(); const i = all.indexOf(step); return i > 0 ? all[i - 1] : null; };
  const num = (step) => parseInt(step.replace('step-', ''), 10);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const c = (s) => '<code>' + esc(s) + '</code>';

  // Nhóm tệp theo thứ tự nên làm: cấu hình/hạ tầng → mã ứng dụng → mã kiểm thử.
  function groupOf(path) {
    if (path.startsWith('src/test/')) return 'C';
    if (path.startsWith('src/main/java/')) return 'B';
    return 'A';
  }
  function rankInGroup(path) {
    if (path === 'pom.xml') return '0';
    if (path === '.gitignore') return '1';
    if (path.startsWith('src/main/resources/')) return '2' + path;
    return '5' + path;
  }
  function orderedFiles(step) {
    return window.BLOG_META[step].files.slice().sort((a, b) => {
      const ga = groupOf(a.path), gb = groupOf(b.path);
      return ga === gb ? rankInGroup(a.path).localeCompare(rankInGroup(b.path)) : ga.localeCompare(gb);
    });
  }
  const GROUP_TITLE_VI = {
    A: 'Giai đoạn A · Cấu hình, schema và tài liệu',
    B: 'Giai đoạn B · Mã ứng dụng (src/main/java)',
    C: 'Giai đoạn C · Mã kiểm thử (src/test)',
  };
  const GROUP_TITLE_EN = {
    A: 'Stage A · Configuration, schema and docs',
    B: 'Stage B · Application code (src/main/java)',
    C: 'Stage C · Test code (src/test)',
  };
  const groupTitle = (g) => L(GROUP_TITLE_VI, GROUP_TITLE_EN)[g];

  // Cách sinh các tệp không in nội dung trong bài.
  function generatedHow(step, path) {
    if (/^mvnw(\.cmd)?$|^\.mvn\//.test(path)) return L('Maven Wrapper do start.spring.io sinh sẵn (nếu bạn sinh khung bằng Initializr thì đã có). Không bắt buộc: bài dùng lệnh <code>mvn</code> đã cài; muốn tự sinh: <code>mvn wrapper:wrapper</code> (<em>tôi chưa thử lệnh này</em>).',
      'Maven Wrapper is generated by start.spring.io (you already have it if you scaffolded with Initializr). Optional: the lesson uses your installed <code>mvn</code>; to generate it yourself run <code>mvn wrapper:wrapper</code> (<em>I have not tried this command</em>).');
    if (path === '.gitattributes') return L('Hai dòng do Initializr sinh (chuẩn hoá kết thúc dòng): <code>/mvnw text eol=lf</code> và <code>*.cmd text eol=crlf</code>.',
      'Two lines generated by Initializr (line-ending normalization): <code>/mvnw text eol=lf</code> and <code>*.cmd text eol=crlf</code>.');
    if (path === 'LICENSE') return L('<strong>Bắt buộc phải có</strong> (test <code>communityFilesExist</code> kiểm tra nó tồn tại và sẽ đỏ nếu thiếu): văn bản giấy phép MIT chuẩn, chép từ choosealicense.com/licenses/mit, điền năm và tên bạn.',
      '<strong>Required</strong> (the <code>communityFilesExist</code> test checks that it exists and fails if it is missing): the standard MIT license text, copied from choosealicense.com/licenses/mit, with your year and name filled in.');
    if (path === 'docs/openapi.yaml') return L('KHÔNG gõ tay. Sinh bằng lệnh: <code>mvn -B -ntp test -Dtest=OpenApiContractTest \'-Dopenapi.update=true\'</code> (PowerShell cần dấu nháy quanh tham số). Rồi commit tệp.',
      'Do NOT type it by hand. Generate it with: <code>mvn -B -ntp test -Dtest=OpenApiContractTest \'-Dopenapi.update=true\'</code> (PowerShell needs quotes around the parameter). Then commit the file.');
    if (path === 'src/test/resources/migration-checksums.properties') return L('KHÔNG gõ tay. Sinh bằng: <code>mvn -B -ntp test -Dtest=MigrationImmutabilityTest \'-Dmigrations.update=true\'</code>. Rồi commit tệp.',
      'Do NOT type it by hand. Generate it with: <code>mvn -B -ntp test -Dtest=MigrationImmutabilityTest \'-Dmigrations.update=true\'</code>. Then commit the file.');
    return L('Tệp sinh tự động.', 'Auto-generated file.');
  }

  function handsOn(step) {
    const meta = window.BLOG_META[step];
    const n = num(step);
    const prev = prevOf(step);
    const prevTests = prev ? window.BLOG_META[prev].totalTests : 0;
    const newTests = meta.totalTests - prevTests;
    const files = orderedFiles(step);
    const added = files.filter((f) => f.status === 'A').length;
    const modified = files.length - added;

    const blocks = [];
    blocks.push(h(L('Thực hành: làm từng bước cho đến khi đủ ' + meta.totalTests + ' test xanh', 'Hands-on: work step by step until all ' + meta.totalTests + ' tests are green')));
    blocks.push(p(prev
      ? L('<strong>Điểm xuất phát:</strong> mã của bạn đang ở đúng trạng thái sau bước ' + (n - 1) + ' (' + window.BLOG_META[prev].totalTests + ' test xanh). Nếu chưa có, lấy mã tham chiếu: ' + c('git checkout ' + prev) + ' trong ' + c('projects/blog-api') + '.',
        '<strong>Starting point:</strong> your code is exactly in the state after step ' + (n - 1) + ' (' + window.BLOG_META[prev].totalTests + ' tests green). If it is not, get the reference code: ' + c('git checkout ' + prev) + ' in ' + c('projects/blog-api') + '.')
      : L('<strong>Điểm xuất phát:</strong> thư mục trống. Làm theo các việc dưới đây, từ trên xuống.',
        '<strong>Starting point:</strong> an empty folder. Follow the tasks below, top to bottom.')));
    blocks.push(table(L(['Hạng mục', 'Con số'], ['Item', 'Count']), [
      [L('Tệp thêm mới', 'New files'), String(added)],
      [L('Tệp sửa trong tệp đã có', 'Existing files modified'), String(modified)],
      [L('Tệp sinh bằng lệnh (không gõ tay)', 'Files generated by command (not typed by hand)'), String(meta.generated.length)],
      [L('Test mới ở bước này', 'New tests in this step'), String(newTests)],
      [L('Tổng số test phải xanh khi xong', 'Total tests that must be green when done'), '<strong>' + meta.totalTests + '</strong>'],
    ]));

    // Bảng việc cần làm, theo thứ tự
    let idx = 0;
    const rows = files.map((f) => [String(++idx), f.status === 'A' ? L('Tạo', 'Create') : L('Sửa', 'Edit'), c(f.path), f.status === 'A' ? String(f.lines) : L('xem diff', 'see diff')]);
    meta.generated.forEach((g) => rows.push([String(++idx), L('Sinh', 'Generate'), c(g.path), '—']));
    blocks.push(h3(L('Danh sách việc (theo thứ tự nên làm)', 'Task list (in the order you should do them)')));
    blocks.push(table(L(['#', 'Việc', 'Tệp', 'Dòng'], ['#', 'Task', 'File', 'Lines']), rows));
    blocks.push(note(L('Mở từng mục bên dưới để lấy <strong>nội dung đầy đủ</strong> (tạo mới) hoặc <strong>phần cần thêm/bớt</strong> (sửa: dòng bắt đầu bằng <code>+</code> thêm vào, <code>-</code> xoá đi). Thứ tự <em>trong cùng một giai đoạn</em> không quan trọng: IDE sẽ báo đỏ cho tới khi bạn tạo đủ tệp của giai đoạn đó. Mã chỉ biên dịch được khi xong cả giai đoạn B, nên sau giai đoạn B hãy chạy lệnh biên dịch ở điểm kiểm tra.',
      'Open each item below to get the <strong>full content</strong> (new files) or the <strong>parts to add/remove</strong> (edits: lines starting with <code>+</code> are added, <code>-</code> removed). The order <em>within a stage</em> does not matter: the IDE shows red until you have created all files of that stage. The code only compiles once stage B is complete, so run the compile command at the checkpoint after stage B.')));

    // Các giai đoạn
    idx = 0;
    ['A', 'B', 'C'].forEach((g) => {
      const inGroup = files.filter((f) => groupOf(f.path) === g);
      if (!inGroup.length) return;
      blocks.push(h3(groupTitle(g) + ' (' + inGroup.length + L(' tệp', ' files') + ')'));
      inGroup.forEach((f) => {
        const k = files.indexOf(f) + 1;
        if (f.status === 'A') {
          blocks.push(details('<strong>' + L('Việc ', 'Task ') + k + '</strong> · ' + L('Tạo', 'Create') + ' <code>' + esc(f.path) + '</code> <small>(' + f.lines + L(' dòng', ' lines') + ')</small>',
            [code(sourceOf(step, f.path), { lang: langOf(f.path), title: f.path })]));
        } else {
          blocks.push(details('<strong>' + L('Việc ', 'Task ') + k + '</strong> · ' + L('Sửa', 'Edit') + ' <code>' + esc(f.path) + '</code> <small>(' + L('chỉ phần thay đổi', 'changes only') + ')</small>',
            [code(f.diff, { lang: 'diff', title: f.path + L('  ·  khác biệt so với ', '  ·  diff against ') + (prev || L('bước trước', 'the previous step')) }),
              details(L('Xem <strong>tệp đầy đủ</strong> sau khi sửa (' + f.lines + ' dòng), nếu bạn muốn chép nguyên tệp thay vì áp từng thay đổi',
                'See the <strong>full file</strong> after the edit (' + f.lines + ' lines), if you prefer to copy the whole file instead of applying each change'),
                [code(sourceOf(step, f.path), { lang: langOf(f.path), title: f.path + '  ·  ' + step + L(' (đầy đủ)', ' (full)') })])]));
        }
      });
      if (g === 'B') {
        blocks.push(p(L('<strong>Điểm kiểm tra giữa chừng:</strong> xong giai đoạn B thì mã phải biên dịch được (chưa cần test):', '<strong>Midway checkpoint:</strong> after stage B the code must compile (tests are not needed yet):')));
        blocks.push(code('mvn -B -ntp -DskipTests compile', { lang: 'bash', title: L('Biên dịch', 'Compile'), out: 'BUILD SUCCESS' }));
      }
    });

    if (meta.generated.length) {
      blocks.push(h3(L('Tệp sinh bằng lệnh (không gõ tay)', 'Files generated by command (not typed by hand)')));
      blocks.push(ul(meta.generated.map((g) => c(g.path) + ': ' + generatedHow(step, g.path))));
    }

    blocks.push(h3(L('Chạy test và đối chiếu', 'Run the tests and compare')));
    blocks.push(code('mvn -B -ntp test', {
      lang: 'bash', title: L('Chạy toàn bộ test của dự án', 'Run all the project tests'),
      out: '[INFO] Tests run: ' + meta.totalTests + ', Failures: 0, Errors: 0, Skipped: 0\n[INFO] BUILD SUCCESS',
    }));
    blocks.push(p(L('Kết quả mong đợi là dòng tổng <strong>' + meta.totalTests + ' test</strong>, không lỗi (Maven in nhiều dòng <code>Tests run</code> theo từng lớp; dòng cuối cùng không kèm tên lớp mới là tổng). Thời gian chạy phụ thuộc máy; lần đầu còn tải PostgreSQL nhúng.',
      'The expected result is a total line of <strong>' + meta.totalTests + ' tests</strong> with no failures (Maven prints many <code>Tests run</code> lines, one per class; the last line without a class name is the total). Run time depends on your machine; the first run also downloads the embedded PostgreSQL.')));
    blocks.push(ul(L([
      'Số test <strong>ít hơn</strong> mong đợi: bạn thiếu một tệp test hoặc một tệp test chưa được biên dịch; so danh sách ở trên.',
      'Test <strong>đỏ</strong>: so tệp của bạn với bản tham chiếu: ' + c('git diff --no-index <dự-án-của-bạn>/src projects/blog-api/src') + ' sau khi ' + c('git checkout ' + step) + ' trong ' + c('projects/blog-api') + '.',
      'Chưa đỏ mà lạ: đọc mục "Chuyện đã xảy ra" của bài này, nhiều lỗi thường gặp đã được ghi lại ở đó.',
    ], [
      '<strong>Fewer</strong> tests than expected: you are missing a test file, or a test file was not compiled; compare with the list above.',
      '<strong>Red</strong> tests: compare your files with the reference: ' + c('git diff --no-index <your-project>/src projects/blog-api/src') + ' after ' + c('git checkout ' + step) + ' in ' + c('projects/blog-api') + '.',
      'Not red but behaving strangely: read this lesson’s “What happened” section; many common mistakes are recorded there.',
    ])));
    blocks.push(code('git add -A\ngit commit -m "' + step + ': ' + subjectOf(step, meta).replace(/"/g, "'") + '"\ngit tag ' + step, { lang: 'bash', title: L('Chốt bước (trong repo của bạn)', 'Wrap up the step (in your repo)') }));
    return blocks;
  }

  // Bản đồ toàn dự án cho trang tổng quan: mọi bước, mọi tệp.
  function projectIndex() {
    const all = STEPS();
    const blocks = [];
    const rows = all.map((st, i) => {
      const m = window.BLOG_META[st];
      const prevTests = i ? window.BLOG_META[all[i - 1]].totalTests : 0;
      const added = m.files.filter((f) => f.status === 'A').length;
      return [
        '<a href="#/lesson/78-' + num(st) + '">' + L('Bước ', 'Step ') + num(st) + '</a>',
        esc(subjectOf(st, m)),
        String(added), String(m.files.length - added), String(m.generated.length),
        '+' + (m.totalTests - prevTests) + ' → <strong>' + m.totalTests + '</strong>',
      ];
    });
    const total = all.reduce((s, st) => s + window.BLOG_META[st].files.length + window.BLOG_META[st].generated.length, 0);
    blocks.push(table(L(['Bước', 'Việc làm', 'Tệp thêm', 'Tệp sửa', 'Tệp sinh', 'Test (mới → tổng)'], ['Step', 'What you do', 'Files added', 'Files edited', 'Files generated', 'Tests (new → total)']), rows));
    blocks.push(p(L('Tổng cộng các bước chạm tới <strong>' + total + '</strong> lượt tệp (một tệp được sửa nhiều bước tính nhiều lần). Mỗi trang bước có mục <strong>"Thực hành: làm từng bước"</strong> chứa danh sách việc theo thứ tự, nội dung đầy đủ từng tệp, lệnh chạy và kết quả mong đợi.',
      'In total the steps touch <strong>' + total + '</strong> file instances (a file edited in several steps is counted several times). Each step page has a <strong>“Hands-on: work step by step”</strong> section with the ordered task list, the full content of every file, the commands to run and the expected result.')));
    return blocks;
  }

  window.BLOG = {
    excerpt,
    handsOn,
    projectIndex,
    /** Một tệp (hoặc một đoạn) của dự án mẫu tại một bước. opts: { from, to, title } */
    file(step, path, opts) {
      const o = opts || {};
      let text = sourceOf(step, path);
      if (o.from) text = excerpt(text, o.from, o.to);
      const title = (o.title || path) + (o.from ? L('  (trích đoạn)', '  (excerpt)') : '') + '  ·  ' + step;
      return code(text, { lang: o.lang || langOf(path), title });
    },
    /** Nhiều tệp liền nhau, trả về một mảng khối để rải vào `blocks`. */
    files(step, paths) {
      return paths.map((path) => window.BLOG.file(step, path));
    },
    /** Hộp tham chiếu: mã đầy đủ nằm ở tag nào. */
    where(step, text) {
      return p('<strong>' + L('Mã tham chiếu:</strong> tag ', 'Reference code:</strong> tag ') + '<code>' + step + '</code>' + L(' trong ', ' in ') + '<code>projects/blog-api</code> '
        + '(<code>git checkout ' + step + '</code>). ' + (text || ''));
    },
  };
})();

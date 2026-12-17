/* i18n: từ điển giao diện (vi/en) + chọn ngôn ngữ. Nội dung khung lộ trình tiếng Anh nằm ở js/i18n/en-phases.js,
   nội dung bài học tiếng Anh (nếu có) đăng ký vào window.LESSONS_EN (xem js/i18n/README.md). */
(function () {
  'use strict';
  const KEY = 'jsb-lang';
  const SUPPORTED = ['vi', 'en'];

  const DICT = {
    vi: {
      'doc.title': 'Java 25 & Spring Boot 4 — Zero to Hero',
      'doc.desc': 'Lộ trình học Java 25 và Spring Boot 4.x từ con số 0 đến thành thạo, chia thành các giai đoạn với bài học, bài tập và trắc nghiệm.',
      'skip': 'Bỏ qua điều hướng',
      'nav.open': 'Mở mục lục', 'nav.close': 'Đóng mục lục', 'nav.aria': 'Mục lục khoá học',
      'progress.title': 'Tiến độ học tập', 'progress': 'Tiến độ {d}/{n}',
      'theme.toggle': 'Đổi giao diện sáng/tối',
      'lang.toggle': 'Chuyển sang tiếng Anh', 'lang.btn': 'EN',
      'search.ph': 'Tìm bài học, từ khoá…', 'search.label': 'Tìm bài học',
      'search.results': 'Kết quả tìm kiếm', 'search.none': 'Không có bài nào khớp "{q}".',
      'nav.overview': 'Tổng quan giai đoạn', 'nav.course': 'Tổng quan khóa học', 'nav.resume': 'Học tiếp',
      'nav.projectOverview': 'Tổng quan dự án', 'done.aria': 'đã xong',
      'group.0': 'Nền tảng Java', 'group.4': 'Phát triển với Spring Boot', 'group.8': 'Kiểm thử, vận hành và kiến trúc', 'group.11': 'Mở rộng và thực hành',
      'callout.note': 'Ghi chú', 'callout.tip': 'Mẹo', 'callout.warn': 'Cẩn thận',
      'copy': 'Sao chép', 'copied': 'Đã chép ✓', 'output': 'Kết quả',
      'home.crumb': 'Trang chủ', 'phase': 'Giai đoạn', 'lesson': 'Bài', 'project': 'Dự án',
      'home.hero.chip': 'Java 25 LTS · Spring Boot 4.x',
      'home.hero.h1': 'Học Java, xây ứng dụng với <em>Spring Boot</em>',
      'home.hero.p': 'Bắt đầu với Java, xây REST API bằng Spring Boot, rồi áp dụng kiến thức vào các dự án thực chiến. Lộ trình có ví dụ mã nguồn, bài tập và trắc nghiệm.',
      'home.start': 'Bắt đầu học ngay →', 'home.continue': 'Học tiếp · {t}', 'home.projects': 'Xem dự án thực chiến',
      'home.stat.phases': 'giai đoạn, gồm cả khởi động', 'home.stat.items': 'mục học, gồm cả phần dự án', 'home.stat.done': 'bạn đã hoàn thành',
      'home.phases': 'Các giai đoạn', 'soon': 'Sắp ra mắt',
      'size.projects': '{n} dự án', 'size.lessons': '{n} bài',
      'phase.outcomes': 'Sau giai đoạn này bạn sẽ', 'phase.prereq': 'Điều kiện tiên quyết', 'phase.resources': 'Tài liệu tham khảo',
      'phase.level': 'Mức độ: {l}', 'phase.doneChip': '{d}/{n} mục hoàn thành',
      'phase.soon': '<strong>Nội dung đang được soạn.</strong> Danh sách bài dưới đây là khung lộ trình; chi tiết từng bài sẽ được bổ sung ở các bước tiếp theo.',
      'phase.projectList': 'Danh sách dự án', 'phase.lessonList': 'Danh sách bài học',
      'chip.done': '✓ Xong',
      'lesson.soon': '<strong>Bài này đang được soạn.</strong> Hãy quay lại sau, hoặc học tiếp bài khác trong giai đoạn.',
      'lesson.untranslated': '<strong>Bài này chưa có bản tiếng Anh.</strong> Nội dung bên dưới đang hiển thị bằng tiếng Việt.',
      'lesson.goals': 'Mục tiêu bài học', 'lesson.summary': 'Tóm tắt', 'lesson.exercises': 'Bài tập thực hành', 'lesson.hint': 'Gợi ý',
      'lesson.exDone': 'Tôi đã làm xong bài này', 'lesson.quiz': 'Trắc nghiệm nhanh',
      'lesson.completed': '✓ Đã hoàn thành', 'lesson.completedBtn': '✓ Đã hoàn thành (bấm để bỏ)', 'lesson.markDone': 'Đánh dấu hoàn thành',
      'notfound.title': 'Không tìm thấy', 'notfound.h1': 'Không tìm thấy trang', 'notfound.home': 'Về trang chủ',
      'quiz.q': 'Câu {n}. ', 'quiz.best': 'Điểm tốt nhất: {s}/{t}', 'quiz.right': 'Chính xác!', 'quiz.wrong': 'Chưa đúng.',
      'quiz.result': 'Kết quả: {c}/{t}', 'quiz.retry': 'Làm lại',
      'proj.prefix': /^Dự án \d+ · /,
    },
    en: {
      'doc.title': 'Java 25 & Spring Boot 4 — Zero to Hero',
      'doc.desc': 'A roadmap to learn Java 25 and Spring Boot 4.x from zero to hero, split into phases with lessons, exercises and quizzes.',
      'skip': 'Skip navigation',
      'nav.open': 'Open table of contents', 'nav.close': 'Close table of contents', 'nav.aria': 'Course table of contents',
      'progress.title': 'Learning progress', 'progress': 'Progress {d}/{n}',
      'theme.toggle': 'Toggle light/dark theme',
      'lang.toggle': 'Switch to Vietnamese', 'lang.btn': 'VI',
      'search.ph': 'Search lessons, keywords…', 'search.label': 'Search lessons',
      'search.results': 'Search results', 'search.none': 'No lessons match "{q}".',
      'nav.overview': 'Phase overview', 'nav.course': 'Course overview', 'nav.resume': 'Continue',
      'nav.projectOverview': 'Project overview', 'done.aria': 'done',
      'group.0': 'Java foundations', 'group.4': 'Building with Spring Boot', 'group.8': 'Testing, operations and architecture', 'group.11': 'Going further and practice',
      'callout.note': 'Note', 'callout.tip': 'Tip', 'callout.warn': 'Caution',
      'copy': 'Copy', 'copied': 'Copied ✓', 'output': 'Output',
      'home.crumb': 'Home', 'phase': 'Phase', 'lesson': 'Lesson', 'project': 'Project',
      'home.hero.chip': 'Java 25 LTS · Spring Boot 4.x',
      'home.hero.h1': 'Learn Java, build apps with <em>Spring Boot</em>',
      'home.hero.p': 'Start with Java, build REST APIs with Spring Boot, then apply what you learn in real-world projects. The roadmap comes with code examples, exercises and quizzes.',
      'home.start': 'Start learning →', 'home.continue': 'Continue · {t}', 'home.projects': 'See the hands-on projects',
      'home.stat.phases': 'phases, including setup', 'home.stat.items': 'items, including projects', 'home.stat.done': 'completed by you',
      'home.phases': 'Phases', 'soon': 'Coming soon',
      'size.projects': '{n} projects', 'size.lessons': '{n} lessons',
      'phase.outcomes': 'After this phase you will', 'phase.prereq': 'Prerequisites', 'phase.resources': 'References',
      'phase.level': 'Level: {l}', 'phase.doneChip': '{d}/{n} completed',
      'phase.soon': '<strong>Content is being written.</strong> The list below is the roadmap outline; each lesson will be filled in over the next steps.',
      'phase.projectList': 'Projects', 'phase.lessonList': 'Lessons',
      'chip.done': '✓ Done',
      'lesson.soon': '<strong>This lesson is being written.</strong> Come back later, or continue with another lesson in the phase.',
      'lesson.untranslated': '<strong>This lesson has not been translated to English yet.</strong> The content below is shown in Vietnamese.',
      'lesson.goals': 'Learning objectives', 'lesson.summary': 'Summary', 'lesson.exercises': 'Practice exercises', 'lesson.hint': 'Hint',
      'lesson.exDone': 'I have finished this exercise', 'lesson.quiz': 'Quick quiz',
      'lesson.completed': '✓ Completed', 'lesson.completedBtn': '✓ Completed (click to undo)', 'lesson.markDone': 'Mark as completed',
      'notfound.title': 'Not found', 'notfound.h1': 'Page not found', 'notfound.home': 'Back to home',
      'quiz.q': 'Question {n}. ', 'quiz.best': 'Best score: {s}/{t}', 'quiz.right': 'Correct!', 'quiz.wrong': 'Not quite.',
      'quiz.result': 'Result: {c}/{t}', 'quiz.retry': 'Try again',
      'proj.prefix': /^Project \d+ · /,
    },
  };

  const TIME_EN = [[/phút/g, 'min'], [/giờ/g, 'hours'], [/bước/g, 'steps']];
  const LEVEL_EN = {
    'Mới bắt đầu': 'Beginner', 'Cơ bản': 'Basic', 'Trung cấp': 'Intermediate', 'Nâng cao': 'Advanced',
    'Chuyên gia': 'Expert', 'Tổng hợp': 'Capstone', 'Tuỳ chọn': 'Optional', 'Nâng cao (tuỳ chọn)': 'Advanced (optional)',
  };

  let lang = 'vi';
  try {
    const saved = localStorage.getItem(KEY);
    if (SUPPORTED.includes(saved)) lang = saved;
  } catch (e) { /* ignore */ }

  const I18N = window.I18N = {
    get lang() { return lang; },
    set(next) {
      if (!SUPPORTED.includes(next)) return;
      lang = next;
      try { localStorage.setItem(KEY, next); } catch (e) { /* ignore */ }
    },
    t(key, vars) {
      let s = (DICT[lang] && DICT[lang][key]);
      if (s === undefined) s = DICT.vi[key];
      if (s === undefined) return key;
      if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
      return s;
    },
    /* "90 phút" / "8–12 giờ" → "90 min" / "8–12 hours" */
    time(s) { return lang === 'en' ? TIME_EN.reduce((a, [re, to]) => a.replace(re, to), String(s || '')) : s; },
    level(s) { return lang === 'en' ? (LEVEL_EN[s] || s) : s; },
  };
})();

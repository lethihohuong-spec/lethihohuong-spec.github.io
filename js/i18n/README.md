# Đa ngôn ngữ (vi / en)

- `js/i18n.js` — từ điển giao diện (vi/en), `I18N.t(key)`; ngôn ngữ lưu ở localStorage `jsb-lang`.
- `js/i18n/en-phases.js` — bản tiếng Anh của khung lộ trình (`js/data/phases.js`): tiêu đề, mục tiêu, tài liệu, tên bài.
- `js/i18n/en-lessons.js` — nội dung bài học tiếng Anh. Thêm bài đã dịch bằng cách `Object.assign(window.LESSONS_EN, { <id>: { time, level, goals, blocks, summary, exercises, quiz } })`
  (cùng cấu trúc với `window.LESSONS`, dùng cùng helper `window.B`). Bài chưa có bản dịch sẽ hiện nội dung tiếng Việt kèm thông báo.

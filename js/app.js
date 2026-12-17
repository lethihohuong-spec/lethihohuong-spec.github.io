
(function () {
  'use strict';

  const PHASES = window.PHASES;
  const VI_LESSONS = window.LESSONS;
  let LESSONS = VI_LESSONS;
  const t = window.I18N.t;
  const STORE_KEY = 'jsb-roadmap-v1';

  /* ───────────── helpers ───────────── */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const stripTags = (s) => String(s).replace(/<[^>]+>/g, ' ');
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0111/g, 'd');

  /* ───────────── lookup tables ───────────── */
  const META = new Map();   // id(string) → { lesson, phase, index }
  const ORDER = [];         // thứ tự toàn bộ bài học
  PHASES.forEach((phase) => {
    phase.lessons.forEach((lesson) => {
      const id = String(lesson.id);
      META.set(id, { lesson, phase });
      ORDER.push(id);
    });
  });
  const hasContent = (id) => Object.prototype.hasOwnProperty.call(LESSONS, id);
  const phaseReady = (phase) => phase.lessons.some((l) => hasContent(String(l.id)));

  /* ───────────── ngôn ngữ: ghi đè tiêu đề/mô tả khung lộ trình + nội dung bài (nếu có bản dịch) ───────────── */
  const VI_PHASES = PHASES.map((p) => ({
    title: p.title, duration: p.duration, level: p.level, goal: p.goal, outcomes: p.outcomes, prerequisites: p.prerequisites,
    resources: (p.resources || []).map((r) => r.label),
    lessons: p.lessons.map((l) => ({ title: l.title, projectTitle: l.projectTitle })),
  }));
  const hasEnglish = (id) => Object.prototype.hasOwnProperty.call(window.LESSONS_EN || {}, id);
  function applyLanguage() {
    const en = window.I18N.lang === 'en';
    PHASES.forEach((p, i) => {
      const o = VI_PHASES[i];
      const e = (en && window.PHASES_EN && window.PHASES_EN[p.id]) || {};
      ['title', 'duration', 'level', 'goal', 'outcomes', 'prerequisites'].forEach((k) => {
        if (o[k] !== undefined) p[k] = e[k] !== undefined ? e[k] : o[k];
      });
      (p.resources || []).forEach((r, j) => { r.label = (e.resources && e.resources[j]) || o.resources[j]; });
      p.lessons.forEach((l, j) => {
        l.title = (e.lessons && e.lessons[l.id]) || o.lessons[j].title;
        if (o.lessons[j].projectTitle) l.projectTitle = (e.projectTitles && e.projectTitles[l.id]) || o.lessons[j].projectTitle;
      });
    });
    LESSONS = en ? Object.assign({}, VI_LESSONS, window.LESSONS_EN || {}) : VI_LESSONS;
    document.documentElement.lang = window.I18N.lang;
    document.title = t('doc.title');
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', t('doc.desc'));
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => { const [attr, key] = pair.split(':'); el.setAttribute(attr, t(key)); });
    });
    buildSearchIndex();
  }

  /* ───────────── state (localStorage, có try/catch) ───────────── */
  let state = { done: {}, quiz: {}, ex: {} };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) state = Object.assign(state, JSON.parse(raw));
  } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } };

  const doneCount = (phase) => phase.lessons.filter((l) => state.done[String(l.id)]).length;
  const totalLessons = ORDER.length;
  const phaseSize = (phase) => phase.id === 12
    ? t('size.projects', { n: new Set(phase.lessons.map((lesson) => String(lesson.id).split('-')[0])).size })
    : t('size.lessons', { n: phase.lessons.length });
  const totalDone = () => ORDER.filter((id) => state.done[id]).length;

  /* ───────────── Java syntax highlight ───────────── */
  const KW = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record sealed permits yield when module requires exports opens transitive uses provides').split(' '));
  const LIT = new Set(['true', 'false', 'null']);
  const TOKEN_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(@[A-Za-z_]\w*)|(non-sealed)|(0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?[lLfFdD]?)|([A-Za-z_$][\w$]*)/g;

  function highlightJava(src) {
    let out = '', last = 0, m;
    TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(src))) {
      out += esc(src.slice(last, m.index));
      const t = m[0];
      let cls = '';
      if (m[1]) cls = 'c';
      else if (m[2]) cls = 's';
      else if (m[3]) cls = 'a';
      else if (m[4]) cls = 'k';
      else if (m[5]) cls = 'n';
      else if (KW.has(t)) cls = 'k';
      else if (LIT.has(t)) cls = 'l';
      else if (/^[A-Z]/.test(t)) cls = 't';
      else if (src[TOKEN_RE.lastIndex] === '(') cls = 'f';
      out += cls ? '<span class="tk-' + cls + '">' + esc(t) + '</span>' : esc(t);
      last = TOKEN_RE.lastIndex;
    }
    return out + esc(src.slice(last));
  }
  function highlightBash(src) {
    return esc(src).replace(/(#[^\n]*)/g, '<span class="tk-c">$1</span>');
  }
  const SQL_KW = new Set(('select from where and or not in is null like ilike between join inner left right full outer cross on group by having order limit offset as distinct union all insert into values update set delete create table alter add column drop index unique primary key foreign references default check constraint begin commit rollback savepoint case when then else end with recursive over partition returning exists asc desc count sum avg min max coalesce cascade if using explain analyze view isolation level read committed repeatable serializable transaction for share lock nulls first last varchar text int integer bigint smallint numeric boolean timestamp timestamptz date serial generated always identity true false current_timestamp now').split(' '));
  const SQL_RE = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:''|[^'])*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g;
  function highlightSql(src) {
    let out = '', last = 0, m;
    SQL_RE.lastIndex = 0;
    while ((m = SQL_RE.exec(src))) {
      out += esc(src.slice(last, m.index));
      const t = m[0];
      let cls = '';
      if (m[1]) cls = 'c'; else if (m[2]) cls = 's'; else if (m[3]) cls = 'n';
      else if (SQL_KW.has(t.toLowerCase())) cls = 'k';
      else if (src[SQL_RE.lastIndex] === '(') cls = 'f';
      out += cls ? '<span class="tk-' + cls + '">' + esc(t) + '</span>' : esc(t);
      last = SQL_RE.lastIndex;
    }
    return out + esc(src.slice(last));
  }
  const XML_RE = /(<!--[\s\S]*?-->)|(<\/?)([\w:.-]+)|("[^"]*")/g;
  function highlightXml(src) {
    let out = '', last = 0, m;
    XML_RE.lastIndex = 0;
    while ((m = XML_RE.exec(src))) {
      out += esc(src.slice(last, m.index));
      if (m[1]) out += '<span class="tk-c">' + esc(m[1]) + '</span>';
      else if (m[3]) out += esc(m[2]) + '<span class="tk-k">' + esc(m[3]) + '</span>';
      else out += '<span class="tk-s">' + esc(m[4]) + '</span>';
      last = XML_RE.lastIndex;
    }
    return out + esc(src.slice(last));
  }
  const JSON_RE = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  function highlightJson(src) {
    let out = '', last = 0, m;
    JSON_RE.lastIndex = 0;
    while ((m = JSON_RE.exec(src))) {
      out += esc(src.slice(last, m.index));
      if (m[1]) out += '<span class="tk-' + (m[2] ? 't' : 's') + '">' + esc(m[1]) + '</span>' + esc(m[2] || '');
      else if (m[3]) out += '<span class="tk-l">' + esc(m[3]) + '</span>';
      else out += '<span class="tk-n">' + esc(m[4]) + '</span>';
      last = JSON_RE.lastIndex;
    }
    return out + esc(src.slice(last));
  }
  function highlightDiff(src) {
    return src.split('\n').map((line) => {
      const cls = /^(\+\+\+|---) /.test(line) ? 'df-h' : line.startsWith('@@') ? 'df-k' : line.startsWith('+') ? 'df-a' : line.startsWith('-') ? 'df-d' : '';
      return cls ? '<span class="' + cls + '">' + esc(line) + '</span>' : esc(line);
    }).join('\n');
  }
  function highlight(src, lang) {
    switch (lang) {
      case 'diff': return highlightDiff(src);
      case 'java': case 'kotlin': case 'groovy': return highlightJava(src);
      case 'sql': return highlightSql(src);
      case 'xml': return highlightXml(src);
      case 'json': return highlightJson(src);
      case 'bash': case 'yaml': case 'properties': return highlightBash(src);
      default: return esc(src);
    }
  }

  /* ───────────── render blocks ───────────── */
  const CALLOUT = {
    note: { icon: 'ℹ️' },
    tip: { icon: '💡' },
    warn: { icon: '⚠️' },
  };

  function renderBlocks(blocks) {
    const toc = [];
    let h2n = 0;
    const one = (b) => {
      switch (b.type) {
        case 'h2': {
          const id = 'sec-' + (++h2n);
          toc.push({ id, text: b.text });
          return '<h2 id="' + id + '">' + esc(b.text) + '</h2>';
        }
        case 'h3': return '<h3>' + esc(b.text) + '</h3>';
        case 'p': return '<p>' + b.html + '</p>';
        case 'ul': return '<ul>' + b.items.map((i) => '<li>' + i + '</li>').join('') + '</ul>';
        case 'ol': return '<ol>' + b.items.map((i) => '<li>' + i + '</li>').join('') + '</ol>';
        case 'note': case 'tip': case 'warn': {
          const c = CALLOUT[b.type];
          return '<div class="callout ' + b.type + '"><span class="ci" aria-hidden="true">' + c.icon + '</span><div class="cb"><b class="lbl">' + t('callout.' + b.type) + '</b>' + b.html + '</div></div>';
        }
        case 'table':
          return '<div class="table-wrap"><table><thead><tr>' + b.head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
            b.rows.map((r) => '<tr>' + r.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
        case 'code': {
          const title = b.title ? esc(b.title) : '';
          return '<figure class="code"><figcaption><span class="code-title">' + title + '</span><span class="code-lang">' + esc(b.lang) + '</span>' +
            '<button type="button" class="copy" data-copy>' + t('copy') + '</button></figcaption>' +
            '<pre><code>' + highlight(b.code, b.lang) + '</code></pre>' +
            (b.out ? '<div class="code-out"><span>' + t('output') + '</span><pre>' + esc(b.out) + '</pre></div>' : '') + '</figure>';
        }
        case 'details':
          return '<details class="fold"><summary>' + b.summary + '</summary><div class="fold-body">' + b.blocks.map(one).join('') + '</div></details>';
        default: return '';
      }
    };
    const html = blocks.map(one).join('');
    return { html, toc };
  }

  /* ───────────── views ───────────── */
  const view = $('#view');

  function progressBar(done, total) {
    const pct = total ? Math.round((done / total) * 100) : 0;
    return '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>';
  }

  function viewHome() {
    document.title = t('doc.title');
    const firstReady = ORDER.find(hasContent);
    const resume = META.has(state.lastLesson) && hasContent(state.lastLesson);
    const cards = PHASES.map((p) => {
      const ready = phaseReady(p);
      const d = doneCount(p);
      const group = groupTitle(p.id);
      return (group ? '<h3 class="roadmap-group">' + esc(group) + '</h3>' : '') + '<a class="card phase-card' + (ready ? '' : ' soon') + '" href="#/phase/' + p.id + '">' +
        '<div class="top"><span class="ico" aria-hidden="true">' + p.icon + '</span><div><div class="eyebrow">' + t('phase') + ' ' + p.id + '</div><h3>' + esc(p.title) + '</h3></div></div>' +
        '<p>' + esc(p.goal) + '</p>' +
        (ready ? progressBar(d, p.lessons.length) : '') +
        '<div class="meta"><span class="chip">⏱ ' + esc(p.duration) + '</span><span class="chip">' + phaseSize(p) + '</span>' +
        (d ? '<span class="chip ok">✓ ' + d + '/' + p.lessons.length + '</span>' : '') +
        (ready ? '' : '<span class="chip">' + t('soon') + '</span>') + '</div></a>';
    }).join('');

    view.innerHTML =
      '<section class="hero">' +
        '<span class="chip accent">' + t('home.hero.chip') + '</span>' +
        '<h1>' + t('home.hero.h1') + '</h1>' +
        '<p>' + t('home.hero.p') + '</p>' +
        '<div class="hero-actions"><a class="btn primary" href="#/lesson/' + (resume ? state.lastLesson : firstReady) + '">' + (resume ? esc(t('home.continue', { t: META.get(state.lastLesson).lesson.title })) : t('home.start')) + '</a><a class="btn" href="#/phase/12">' + t('home.projects') + '</a></div>' +
      '</section>' +
      '<div class="stats">' +
        '<div class="card stat"><b>' + PHASES.length + '</b><span>' + t('home.stat.phases') + '</span></div>' +
        '<div class="card stat"><b>' + totalLessons + '</b><span>' + t('home.stat.items') + '</span></div>' +
        '<div class="card stat"><b>' + totalDone() + '/' + totalLessons + '</b><span>' + t('home.stat.done') + '</span></div>' +
      '</div>' +
      '<h2 class="section-title">' + t('home.phases') + '</h2>' +
      '<div class="phase-grid">' + cards + '</div>';
  }

  function viewPhase(id) {
    const phase = PHASES.find((p) => String(p.id) === String(id));
    if (!phase) return viewNotFound();
    document.title = t('phase') + ' ' + phase.id + ': ' + phase.title;
    const ready = phaseReady(phase);
    const d = doneCount(phase);

    const rows = phase.lessons.map((l) => {
      const lid = String(l.id);
      const c = hasContent(lid);
      const lc = LESSONS[lid];
      const tag = state.done[lid] ? '<span class="chip ok">' + t('chip.done') + '</span>' : (c ? '<span class="m">' + esc(window.I18N.time(lc.time || '')) + '</span>' : '<span class="chip">' + t('soon') + '</span>');
      const no = l.project ? '★' : esc(lid);
      return '<a class="card lesson-row' + (c ? '' : ' soon') + (l.project ? ' project' : '') + '" href="#/lesson/' + lid + '">' +
        '<span class="no">' + no + '</span><span class="t">' + esc(l.title) + '</span>' + tag + '</a>';
    }).join('');

    const outcomes = phase.outcomes
      ? '<div class="card panel"><h3>' + t('phase.outcomes') + '</h3><ul class="checklist">' + phase.outcomes.map((o) => '<li>' + esc(o) + '</li>').join('') + '</ul></div>'
      : '';
    const side = [];
    if (phase.prerequisites) side.push('<div class="card panel"><h3>' + t('phase.prereq') + '</h3><p style="margin:0">' + esc(phase.prerequisites) + '</p></div>');
    if (phase.resources) side.push('<div class="card panel"><h3>' + t('phase.resources') + '</h3><ul class="res-list">' + phase.resources.map((r) => '<li><a href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">' + esc(r.label) + '</a></li>').join('') + '</ul></div>');

    view.innerHTML =
      '<div class="crumbs"><a href="#/">' + t('home.crumb') + '</a> / ' + t('phase') + ' ' + phase.id + '</div>' +
      '<h1 class="page-title">' + phase.icon + ' ' + t('phase') + ' ' + phase.id + ': ' + esc(phase.title) + '</h1>' +
      '<p class="lead">' + esc(phase.goal) + '</p>' +
      '<div class="meta-row"><span class="chip">⏱ ' + esc(phase.duration) + '</span><span class="chip">📚 ' + phaseSize(phase) + '</span><span class="chip teal">' + esc(t('phase.level', { l: phase.level })) + '</span>' +
        (ready ? '<span class="chip accent">' + t('phase.doneChip', { d, n: phase.lessons.length }) + '</span>' : '') + '</div>' +
      (ready ? progressBar(d, phase.lessons.length) : '') +
      (!ready ? '<div class="soon-banner">' + t('phase.soon') + '</div>' : '') +
      ((outcomes || side.length) ? '<div class="two-col">' + outcomes + '<div style="display:grid;gap:18px;align-content:start">' + side.join('') + '</div></div>' : '') +
      (phase.id === 12
        ? '<h2 class="section-title">' + t('phase.projectList') + '</h2><div class="project-list">' + projectMenu(phase, phase.lessons, false) + '</div>'
        : '<h2 class="section-title">' + t('phase.lessonList') + '</h2><div class="lesson-list">' + rows + '</div>');
  }

  function viewLesson(id) {
    id = String(id);
    const meta = META.get(id);
    if (!meta) return viewNotFound();
    const { lesson, phase } = meta;
    const idx = ORDER.indexOf(id);
    const prev = idx > 0 ? ORDER[idx - 1] : null;
    const next = idx < ORDER.length - 1 ? ORDER[idx + 1] : null;
    const label = lesson.project ? t('project') : t('lesson') + ' ' + id;
    const heading = lesson.project ? lesson.title : label + ': ' + lesson.title;
    document.title = heading;

    const crumbs = '<div class="crumbs"><a href="#/">' + t('home.crumb') + '</a> / <a href="#/phase/' + phase.id + '">' + t('phase') + ' ' + phase.id + ': ' + esc(phase.title) + '</a> / ' + esc(label) + '</div>';

    if (!hasContent(id)) {
      view.innerHTML = crumbs +
        '<h1 class="page-title">' + esc(heading) + '</h1>' +
        '<div class="soon-banner">' + t('lesson.soon') + '</div>' +
        navButtons(prev, next, id, false);
      return;
    }

    const data = LESSONS[id];
    const { html, toc } = renderBlocks(data.blocks);
    const goals = data.goals && data.goals.length
      ? '<div class="goals"><h3>' + t('lesson.goals') + '</h3><ul>' + data.goals.map((g) => '<li>' + g + '</li>').join('') + '</ul></div>' : '';
    const summary = data.summary && data.summary.length
      ? '<section class="summary"><h2>' + t('lesson.summary') + '</h2><ul>' + data.summary.map((s) => '<li>' + s + '</li>').join('') + '</ul></section>' : '';

    const exHtml = (data.exercises || []).length
      ? '<h2 id="sec-ex">' + t('lesson.exercises') + '</h2>' + data.exercises.map((e, i) => {
        const key = id + ':' + i;
        const checked = state.ex[key] ? ' checked' : '';
        return '<article class="card ex' + (state.ex[key] ? ' complete' : '') + '"><h4><span class="n">' + (i + 1) + '</span>' + e.title + '</h4><p>' + e.desc + '</p>' +
          '<details><summary>' + t('lesson.hint') + '</summary><div>' + e.hint + '</div></details>' +
          '<label><input type="checkbox" data-ex="' + key + '"' + checked + '> ' + t('lesson.exDone') + '</label></article>';
      }).join('')
      : '';
    if (exHtml) toc.push({ id: 'sec-ex', text: t('lesson.exercises') });

    const quizHtml = (data.quiz || []).length ? '<h2 id="sec-quiz">' + t('lesson.quiz') + '</h2><div class="quiz" id="quiz"></div>' : '';
    if (quizHtml) toc.push({ id: 'sec-quiz', text: t('lesson.quiz') });

    const tocHtml = '';                        // đã bỏ cột "Trong bài này": nội dung bài chiếm toàn bộ bề rộng

    view.innerHTML = crumbs +
      '<h1 class="page-title">' + esc(heading) + '</h1>' +
      '<div class="meta-row"><span class="chip">⏱ ' + esc(window.I18N.time(data.time || '')) + '</span><span class="chip teal">' + esc(window.I18N.level(data.level || '')) + '</span>' +
        (state.done[id] ? '<span class="chip ok">' + t('lesson.completed') + '</span>' : '') + '</div>' +
      (window.I18N.lang === 'en' && !hasEnglish(id) ? '<div class="soon-banner">' + t('lesson.untranslated') + '</div>' : '') +
      '<div class="lesson-wrap"><article class="prose">' + goals + html + summary + exHtml + quizHtml + navButtons(prev, next, id, true) + '</article>' + tocHtml + '</div>';

    if (quizHtml) renderQuiz(id, data.quiz);
    setupToc();
  }

  function navButtons(prev, next, id, withDone) {
    const ttl = (x) => esc(META.get(x).lesson.title);
    const lbl = (x) => (META.get(x).lesson.project ? t('project') : t('lesson') + ' ' + x);
    return '<div class="lesson-actions"><div class="pn">' +
      (prev ? '<a class="btn" href="#/lesson/' + prev + '"><span>← ' + lbl(prev) + '<small>' + ttl(prev) + '</small></span></a>' : '') +
      '</div>' +
      (withDone ? '<button type="button" class="btn ' + (state.done[id] ? 'done' : 'primary') + '" data-done="' + id + '">' + (state.done[id] ? t('lesson.completedBtn') : t('lesson.markDone')) + '</button>' : '') +
      '<div class="pn">' +
      (next ? '<a class="btn primary" href="#/lesson/' + next + '"><span>' + lbl(next) + ' →<small style="color:inherit;opacity:.85">' + ttl(next) + '</small></span></a>' : '') +
      '</div></div>';
  }

  function viewNotFound() {
    document.title = t('notfound.title');
    view.innerHTML = '<h1 class="page-title">' + t('notfound.h1') + '</h1><p><a class="btn primary" href="#/">' + t('notfound.home') + '</a></p>';
  }

  /* ───────────── quiz ───────────── */
  function renderQuiz(id, quiz) {
    const box = $('#quiz');
    const best = state.quiz[id];
    let correct = 0, answered = 0;
    box.innerHTML = quiz.map((q, qi) =>
      '<div class="card q" data-qi="' + qi + '"><p class="qt">' + t('quiz.q', { n: qi + 1 }) + q.q + '</p><div class="opts">' +
      q.options.map((o, oi) => '<button type="button" class="opt" data-oi="' + oi + '"><span class="k">' + 'ABCD'[oi] + '</span><span>' + o + '</span></button>').join('') +
      '</div><div class="explain" hidden></div></div>').join('') +
      '<div class="quiz-result" id="quizResult"' + (best ? '' : ' hidden') + '>' + (best ? t('quiz.best', { s: best.score, t: best.total }) : '') + '</div>';

    box.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.opt');
      if (btn && !btn.disabled) {
        const qEl = btn.closest('.q');
        const qi = +qEl.dataset.qi;
        const oi = +btn.dataset.oi;
        const q = quiz[qi];
        $$('.opt', qEl).forEach((b, i) => {
          b.disabled = true;
          if (i === q.answer) b.classList.add('correct');
        });
        if (oi !== q.answer) btn.classList.add('wrong'); else correct++;
        answered++;
        const ex = $('.explain', qEl);
        ex.hidden = false;
        ex.innerHTML = (oi === q.answer ? '<strong>' + t('quiz.right') + '</strong> ' : '<strong>' + t('quiz.wrong') + '</strong> ') + q.explain;
        if (answered === quiz.length) {
          const prevBest = state.quiz[id];
          if (!prevBest || correct > prevBest.score) { state.quiz[id] = { score: correct, total: quiz.length }; save(); }
          const r = $('#quizResult');
          r.hidden = false;
          r.innerHTML = '<span>' + t('quiz.result', { c: correct, t: quiz.length }) + '</span><button type="button" class="btn" data-retry>' + t('quiz.retry') + '</button>';
        }
      }
      if (ev.target.closest('[data-retry]')) { correct = 0; answered = 0; box.replaceWith(box.cloneNode(false)); const nb = $('#quiz'); nb.id = 'quiz'; renderQuiz(id, quiz); }
    });
  }

  /* ───────────── TOC scroll-spy ───────────── */
  let spy = null;
  function setupToc() {
    if (spy) { spy.disconnect(); spy = null; }
    const links = $$('.toc a[data-toc]');
    if (!links.length || !('IntersectionObserver' in window)) return;
    const map = new Map(links.map((a) => [a.dataset.toc, a]));
    spy = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          links.forEach((l) => l.classList.remove('on'));
          const a = map.get(en.target.id);
          if (a) a.classList.add('on');
        }
      });
    }, { rootMargin: '-72px 0px -70% 0px' });
    map.forEach((_, secId) => { const el = document.getElementById(secId); if (el) spy.observe(el); });
  }

  /* ───────────── sidebar ───────────── */
  const nav = $('#nav');
  const searchInput = $('#search');
  let expandedPhase = null;
  const foldedResults = new Set();
  const SECTION_IDS = new Set([0, 4, 8, 11]);
  const groupTitle = (id) => (SECTION_IDS.has(id) ? t('group.' + id) : '');
  let currentLesson = null, currentPhase = null, query = '';

  const searchIndex = new Map();
  function buildSearchIndex() {
  searchIndex.clear();
  ORDER.forEach((id) => {
    const { lesson } = META.get(id);
    let text = t('lesson') + ' ' + id + ' ' + lesson.title;
    if (META.get(id).phase.id === 12) {
      const project = META.get(id.split('-')[0]).lesson;
      text += ' ' + (project.projectTitle || project.title);
    }
    if (hasContent(id)) {
      const d = LESSONS[id];
      text += ' ' + (d.goals || []).join(' ') + ' ' + d.blocks.map((b) => stripTags(b.html || b.text || b.summary || (b.items || []).join(' ') || b.code || '')).join(' ');
    }
    searchIndex.set(id, norm(stripTags(text)));
  });
  }

  function projectMenu(phase, matches, searching) {
    const groups = new Map();
    for (const lesson of matches) {
      const root = String(lesson.id).split('-')[0];
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(lesson);
    }
    return Array.from(groups, ([root, lessons]) => {
      const project = META.get(root).lesson;
      const active = currentLesson && currentLesson.split('-')[0] === root;
      const link = (id, title, section = '') => {
        const href = '#/lesson/' + id + (section ? '/' + section : '');
        const tick = !section && state.done[id] ? '<span class="tick" aria-label="' + t('done.aria') + '">✓</span>' : '';
        return '<a href="' + href + '"' + (location.hash === href ? ' class="active"' : '') + '>' + esc(title) + tick + '</a>';
      };
      let links = lessons.map((lesson) => link(lesson.id, String(lesson.id) === root
        ? t('nav.projectOverview') : lesson.title.replace(t('proj.prefix'), ''))).join('');
      if (!phase.lessons.some((lesson) => String(lesson.id).startsWith(root + '-'))) {
        const data = LESSONS[root];
        (data?.blocks || []).filter((block) => block.type === 'h2').forEach((block, i) => {
          links += link(root, block.text, 'sec-' + (i + 1));
        });
        if (data?.exercises?.length) links += link(root, t('lesson.exercises'), 'sec-ex');
        if (data?.quiz?.length) links += link(root, t('lesson.quiz'), 'sec-quiz');
      }
      return '<details class="nav-project"' + (active || searching ? ' open' : '') + '><summary>' +
        esc(project.projectTitle || project.title) + '</summary><div class="project-parts">' + links + '</div></details>';
    }).join('');
  }

  function renderNav() {
    const q = norm(query.trim());
    let any = false;
    const html = PHASES.map((p) => {
      const lessons = p.lessons.filter((l) => !q || searchIndex.get(String(l.id)).includes(q) || norm(p.title).includes(q));
      if (q && !lessons.length) return '';
      any = true;
      const open = q ? !foldedResults.has(p.id) : expandedPhase === p.id;
      const cur = currentPhase === p.id;
      const items = p.id === 12 ? projectMenu(p, lessons, q) : lessons.map((l) => {
        const lid = String(l.id);
        const cls = [currentLesson === lid ? 'active' : '', hasContent(lid) ? '' : 'soon'].join(' ').trim();
        return '<a href="#/lesson/' + lid + '"' + (cls ? ' class="' + cls + '"' : '') + '><span class="ln">' + (l.project ? '★' : esc(lid)) + '</span><span>' + esc(l.title) + '</span>' + (state.done[lid] ? '<span class="tick" aria-label="' + t('done.aria') + '">✓</span>' : '') + '</a>';
      }).join('');
      const heading = !q && groupTitle(p.id) ? '<h2 class="nav-heading">' + groupTitle(p.id) + '</h2>' : '';
      return heading + '<div class="nav-phase' + (open ? ' open' : '') + (cur ? ' current' : '') + (phaseReady(p) ? ' ready' : '') + '" data-phase="' + p.id + '">' +
        '<button type="button" class="nav-phase-head" aria-expanded="' + open + '"><span class="nav-phase-num">' + p.id + '</span><span class="nav-phase-title">' + esc(p.title) + '</span>' +
        '<span class="nav-phase-count">' + doneCount(p) + '/' + p.lessons.length + '</span>' +
        '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '<div class="nav-lessons"><a href="#/phase/' + p.id + '"' + (currentLesson === null && currentPhase === p.id ? ' class="active"' : '') + '><span class="ln">◎</span><span>' + t('nav.overview') + '</span></a>' + items + '</div></div>';
    }).join('');
    const shortcuts = '<div class="nav-shortcuts"><a href="#/">' + t('nav.course') + '</a>' +
      (META.has(state.lastLesson) ? '<a href="#/lesson/' + esc(state.lastLesson) + '">' + t('nav.resume') + ' <span>' + esc(META.get(state.lastLesson).lesson.title) + '</span></a>' : '') + '</div>';
    nav.innerHTML = (q ? '<h2 class="nav-heading">' + t('search.results') + '</h2>' : shortcuts) +
      (any ? html : '<div class="nav-empty">' + esc(t('search.none', { q: query })) + '</div>');
    const active = nav.querySelector('.nav-lessons a.active') ||
      (!q && (!location.hash || location.hash === '#/') && nav.querySelector('.nav-shortcuts a'));
    if (active) active.setAttribute('aria-current', 'page');
  }

  nav.addEventListener('click', (ev) => {
    const head = ev.target.closest('.nav-phase-head');
    if (head) {
      const pid = +head.parentElement.dataset.phase;
      if (query.trim()) {
        if (foldedResults.has(pid)) foldedResults.delete(pid); else foldedResults.add(pid);
      } else {
        expandedPhase = expandedPhase === pid ? null : pid;
      }
      renderNav();
      nav.querySelector('[data-phase="' + pid + '"] button').focus({ preventScroll: true });
      return;
    }
    if (ev.target.closest('a')) closeNav();
  });
  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    foldedResults.clear();
    renderNav();
  });

  function renderTopProgress() {
    const d = totalDone();
    $('#topProgress').innerHTML = '<span>' + t('progress', { d, n: totalLessons }) + '</span>' + progressBar(d, totalLessons);
  }

  /* menu trái: máy tính đóng/mở được (nhớ lựa chọn); điện thoại mở dạng ngăn kéo */
  const isNarrow = () => window.matchMedia('(max-width: 900px)').matches;
  function syncNavToggle() {
    const open = isNarrow() ? document.body.classList.contains('nav-open') : !document.body.classList.contains('nav-collapsed');
    const btn = $('#navToggle');
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? t('nav.close') : t('nav.open'));
    btn.title = open ? t('nav.close') : t('nav.open');
  }
  function closeNav() { document.body.classList.remove('nav-open'); syncNavToggle(); }
  $('#navToggle').addEventListener('click', () => {
    if (isNarrow()) {
      document.body.classList.toggle('nav-open');
    } else {
      const collapsed = document.body.classList.toggle('nav-collapsed');
      try { localStorage.setItem('jsb-nav', collapsed ? 'closed' : 'open'); } catch (e) { /* bỏ qua: chỉ mất việc ghi nhớ */ }
    }
    syncNavToggle();
  });
  $('#scrim').addEventListener('click', closeNav);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeNav(); });
  window.matchMedia('(max-width: 900px)').addEventListener('change', () => { document.body.classList.remove('nav-open'); syncNavToggle(); });
  if (document.documentElement.classList.contains('nav-collapsed-pre')) {
    document.body.classList.add('nav-collapsed');
    document.documentElement.classList.remove('nav-collapsed-pre');   // từ đây class của body quyết định
  }
  syncNavToggle();

  /* theme */
  $('.skip').addEventListener('click', (event) => {
    event.preventDefault();
    $('#main').focus();
  });
  $('#themeToggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('jsb-theme', next); } catch (e) { /* ignore */ }
  });

  /* language */
  $('#langToggle').addEventListener('click', () => {
    window.I18N.set(window.I18N.lang === 'en' ? 'vi' : 'en');
    applyLanguage();
    syncNavToggle();
    route(true);
  });

  /* ───────────── delegated events in view ───────────── */
  view.addEventListener('click', (ev) => {
    const copy = ev.target.closest('[data-copy]');
    if (copy) {
      const text = $('pre code', copy.closest('figure')).textContent;
      const done = () => { copy.textContent = t('copied'); copy.classList.add('ok'); setTimeout(() => { copy.textContent = t('copy'); copy.classList.remove('ok'); }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
      else fallbackCopy(text, done);
      return;
    }
    const doneBtn = ev.target.closest('[data-done]');
    if (doneBtn) {
      const id = doneBtn.dataset.done;
      if (state.done[id]) delete state.done[id]; else state.done[id] = true;
      save();
      route(true);
      return;
    }
    const tocLink = ev.target.closest('[data-toc]');
    if (tocLink) {
      ev.preventDefault();
      const el = document.getElementById(tocLink.dataset.toc);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  view.addEventListener('change', (ev) => {
    const cb = ev.target.closest('[data-ex]');
    if (!cb) return;
    if (cb.checked) state.ex[cb.dataset.ex] = true; else delete state.ex[cb.dataset.ex];
    save();
    cb.closest('.ex').classList.toggle('complete', cb.checked);
  });
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
    ta.remove();
  }

  /* ───────────── router ───────────── */
  function route(keepScroll) {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    const kind = parts[0] || '';
    const arg = parts[1];
    currentLesson = null; currentPhase = null;
    const y = window.scrollY;

    if (kind === 'lesson' && META.has(String(arg))) {
      currentLesson = String(arg);
      currentPhase = META.get(currentLesson).phase.id;
      expandedPhase = currentPhase;
      if (state.lastLesson !== currentLesson) {
        state.lastLesson = currentLesson;
        save();
      }
      viewLesson(currentLesson);
    } else if (kind === 'phase' && PHASES.some((p) => String(p.id) === String(arg))) {
      currentPhase = +arg;
      expandedPhase = currentPhase;
      viewPhase(arg);
    } else if (kind === '' ) {
      viewHome();
    } else {
      viewNotFound();
    }
    renderNav();
    renderTopProgress();
    if (keepScroll === true) window.scrollTo(0, y); else window.scrollTo(0, 0);
    const active = $('#nav a.active');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
    if (currentLesson && parts[2] && keepScroll !== true) {
      view.querySelectorAll('h2[id]').forEach((heading) => {
        if (heading.id === parts[2]) heading.scrollIntoView({ block: 'start' });
      });
    }
  }
  window.addEventListener('hashchange', () => route());
  applyLanguage();
  syncNavToggle();
  route();
})();

/* Course site behaviour: sidebar + in-page TOC, pager, progress, theme, code copy/highlight.
   Reads window.COURSE from course-data.js. Pages stay readable without JavaScript. */
(function () {
  'use strict';
  var C = window.COURSE;
  if (!C) return;

  var body = document.body;
  var currentId = body.getAttribute('data-lesson'); // null on index.html
  var KEY_DONE = 'course:' + C.slug + ':done';
  var KEY_THEME = 'course-theme';
  /* Optional unnumbered pages around the chapters (book formats): preface in C.front; glossary, cheatsheet in C.back.
     They appear in the sidebar and the pager, but not in the progress count. */
  var FRONT = C.front || [], BACK = C.back || [];
  var UNIT = C.format && C.format !== 'lesson' ? 'глава' : 'урок'; // wording of the progress button and the index table

  function store(op, key, val) {
    try { return op === 'get' ? localStorage.getItem(key) : localStorage.setItem(key, val); } catch (e) { return null; }
  }
  function getDone() {
    try { return JSON.parse(store('get', KEY_DONE) || '[]'); } catch (e) { return []; }
  }
  function setDone(list) { store('set', KEY_DONE, JSON.stringify(list)); }
  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    for (var k in (attrs || {})) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- theme ---------- */
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function currentTheme() { return store('get', KEY_THEME) || (mq && mq.matches ? 'dark' : 'light'); }
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    var btn = document.getElementById('theme-toggle');
    if (btn) btn.textContent = t === 'dark' ? '☀ Светлая тема' : '☾ Тёмная тема';
  }
  applyTheme(currentTheme());

  /* ---------- sidebar ---------- */
  var sidebar = document.getElementById('sidebar');
  function slugify(s) { return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'section'; }

  function buildToc() {
    var heads = document.querySelectorAll('.lesson h2, .lesson h3');
    if (!heads.length) return null;
    var ul = el('ul', { class: 'lesson-list toc' });
    var seen = {};
    heads.forEach(function (h) {
      if (!h.id) {
        var base = slugify(h.textContent), id = base, n = 2;
        while (seen[id] || document.getElementById(id)) id = base + '-' + n++;
        h.id = id;
      }
      seen[h.id] = true;
      var li = el('li', h.tagName === 'H3' ? { class: 'sub' } : {});
      li.appendChild(el('a', { href: '#' + h.id }, h.textContent));
      ul.appendChild(li);
    });
    return ul;
  }

  function buildSidebar() {
    if (!sidebar) return;
    var done = getDone();
    sidebar.appendChild(el('a', { class: 'side-title', href: 'index.html' }, C.title));
    var prog = el('div', { class: 'progress' });
    var bar = el('div', { class: 'progress-bar' });
    bar.appendChild(el('span'));
    prog.appendChild(bar);
    prog.appendChild(el('div', { class: 'progress-label', id: 'progress-label' }));
    sidebar.appendChild(prog);

    function extraList(items) {
      if (!items.length) return;
      var ul = el('ul', { class: 'lesson-list extra' });
      items.forEach(function (l) {
        var li = el('li');
        var a = el('a', { href: l.id + '.html', class: l.id === currentId ? 'current' : '' });
        a.appendChild(el('span', {}, l.title));
        li.appendChild(a);
        if (l.id === currentId) { var toc = buildToc(); if (toc) li.appendChild(toc); }
        ul.appendChild(li);
      });
      sidebar.appendChild(ul);
    }
    extraList(FRONT);
    var ol = el('ol', { class: 'lesson-list' });
    C.lessons.forEach(function (l, i) {
      var isDone = done.indexOf(l.id) !== -1;
      var li = el('li', isDone ? { class: 'done' } : {});
      var a = el('a', { href: l.id + '.html', class: l.id === currentId ? 'current' : '' });
      a.appendChild(el('span', { class: 'mark' }, isDone ? '✓' : String(i + 1)));
      a.appendChild(el('span', {}, l.title));
      li.appendChild(a);
      if (l.id === currentId) { var toc = buildToc(); if (toc) li.appendChild(toc); }
      ol.appendChild(li);
    });
    sidebar.appendChild(ol);
    extraList(BACK);

    var tbtn = el('button', { class: 'theme-toggle', id: 'theme-toggle', type: 'button' });
    tbtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      store('set', KEY_THEME, next); applyTheme(next);
    });
    sidebar.appendChild(tbtn);
    applyTheme(currentTheme());
    updateProgress();
  }

  function updateProgress() {
    var done = getDone().filter(function (id) { return C.lessons.some(function (l) { return l.id === id; }); });
    var pct = C.lessons.length ? Math.round(100 * done.length / C.lessons.length) : 0;
    var span = document.querySelector('.progress-bar > span');
    if (span) span.style.width = pct + '%';
    var label = document.getElementById('progress-label');
    if (label) label.textContent = 'Пройдено ' + done.length + ' из ' + C.lessons.length;
  }

  /* mobile topbar */
  var topbar = document.getElementById('topbar');
  if (topbar && sidebar) {
    var menuBtn = el('button', { type: 'button', 'aria-label': 'Оглавление' }, '☰ Оглавление');
    menuBtn.addEventListener('click', function () { sidebar.classList.toggle('open'); });
    topbar.appendChild(menuBtn);
    sidebar.addEventListener('click', function (e) { if (e.target.closest('a')) sidebar.classList.remove('open'); });
  }

  /* ---------- lesson page: done button + pager ---------- */
  function buildLessonFooter() {
    var host = document.getElementById('lesson-footer');
    if (!host || !currentId) return;
    var idx = C.lessons.findIndex(function (l) { return l.id === currentId; });
    var seq = FRONT.concat(C.lessons, BACK);
    var pos = seq.findIndex(function (l) { return l.id === currentId; });
    var row = el('div', { class: 'done-row' });
    var btn = el('button', { class: 'done-btn', type: 'button' });
    function paint() {
      var isDone = getDone().indexOf(currentId) !== -1;
      btn.textContent = isDone ? (UNIT === 'глава' ? '✓ Глава пройдена' : '✓ Урок пройден') : (UNIT === 'глава' ? 'Отметить главу пройденной' : 'Отметить урок пройденным');
      btn.classList.toggle('is-done', isDone);
    }
    btn.addEventListener('click', function () {
      var done = getDone(), i = done.indexOf(currentId);
      if (i === -1) done.push(currentId); else done.splice(i, 1);
      setDone(done); paint(); updateProgress();
      var link = sidebar && sidebar.querySelector('a.current');
      if (link) {
        var isDone = i === -1;
        link.parentNode.classList.toggle('done', isDone);
        link.querySelector('.mark').textContent = isDone ? '✓' : String(idx + 1);
      }
    });
    paint();
    row.appendChild(btn);
    if (idx !== -1) host.appendChild(row);

    var pager = el('nav', { class: 'pager', 'aria-label': 'Навигация по урокам' });
    function link(l, cls, label) {
      var a = el('a', { href: l.id + '.html', class: cls });
      a.appendChild(el('small', {}, label));
      a.appendChild(document.createTextNode(l.title));
      return a;
    }
    pager.appendChild(pos > 0 ? link(seq[pos - 1], 'prev', '← Назад') : el('span'));
    pager.appendChild(pos !== -1 && pos < seq.length - 1 ? link(seq[pos + 1], 'next', 'Дальше →') : el('span'));
    host.appendChild(pager);
  }

  /* ---------- index page: lesson table ---------- */
  function buildIndex() {
    var host = document.getElementById('lesson-table');
    if (!host) return;
    var done = getDone();
    var wrap = el('div', { class: 'table-wrap' });
    var table = el('table', { class: 'course-table' });
    var head = el('tr');
    ['#', UNIT === 'глава' ? 'Глава' : 'Урок', 'Результат', 'Время', 'Статус'].forEach(function (h) { head.appendChild(el('th', {}, h)); });
    table.appendChild(el('thead')).appendChild(head);
    var tb = el('tbody');
    C.lessons.forEach(function (l, i) {
      var tr = el('tr');
      tr.appendChild(el('td', {}, String(i + 1)));
      var td = el('td'); td.appendChild(el('a', { href: l.id + '.html' }, l.title)); tr.appendChild(td);
      tr.appendChild(el('td', {}, l.outcome || ''));
      tr.appendChild(el('td', {}, l.minutes ? '~' + l.minutes + ' мин' : ''));
      tr.appendChild(el('td', { class: 'status' }, done.indexOf(l.id) !== -1 ? '✅ пройден' : '☐'));
      tb.appendChild(tr);
    });
    table.appendChild(tb); wrap.appendChild(table);
    host.replaceChildren(wrap);
  }

  /* ---------- code: highlight + line numbers + copy ---------- */
  /* Split highlighted HTML into lines, closing/reopening <span>s at line boundaries. */
  function splitLines(html) {
    var stack = [], out = [];
    html.split('\n').forEach(function (l) {
      var line = stack.join('') + l;
      l.replace(/<span class="[^"]*">|<\/span>/g, function (t) { if (t === '</span>') stack.pop(); else stack.push(t); });
      out.push(line + '</span>'.repeat(stack.length));
    });
    if (out.length > 1 && out[out.length - 1] === '') out.pop();
    return out;
  }
  function parseHl(spec) { // "3,9-10" -> {3:1, 9:1, 10:1}
    var set = {};
    (spec || '').split(',').forEach(function (p) {
      var m = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(p);
      if (m) for (var i = +m[1]; i <= +(m[2] || m[1]); i++) set[i] = 1;
    });
    return set;
  }
  function enhanceCode() {
    document.querySelectorAll('pre > code').forEach(function (code) {
      if (window.hljs) { try { window.hljs.highlightElement(code); } catch (e) {} }
      var pre = code.parentNode;
      var text = code.textContent;
      var m = /language-([\w+-]+)/.exec(code.className);
      var lang = m ? (m[1] === 'plaintext' ? 'text' : m[1]) : 'code';
      var lines = splitLines(code.innerHTML);
      var hl = parseHl(pre.getAttribute('data-hl'));
      if (lines.length > 1 && lang !== 'text' && lang !== 'code') {
        code.classList.add('lined');
        code.innerHTML = lines.map(function (l, i) {
          return '<span class="code-line' + (hl[i + 1] ? ' hl' : '') + '" data-n="' + (i + 1) + '">' + (l || ' ') + '</span>';
        }).join('');
      } else {
        code.classList.add('nonum');
      }
      var btn = el('button', { class: 'copy-btn', type: 'button', 'aria-label': 'Копировать код' }, 'копировать');
      btn.addEventListener('click', function () {
        function ok() { btn.textContent = 'скопировано'; setTimeout(function () { btn.textContent = 'копировать'; }, 1500); }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(ok, function () { btn.textContent = 'ошибка'; });
        } else {
          var ta = el('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); ok(); } catch (e) { btn.textContent = 'ошибка'; }
          ta.remove();
        }
      });
      var wrap = el('div', { class: 'code-block' });
      var bar = el('div', { class: 'code-bar' });
      bar.appendChild(el('span', { class: 'code-lang' }, lang));
      bar.appendChild(btn);
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(bar);
      wrap.appendChild(pre);
    });
  }

  /* ---------- interactive widgets: <figure class="widget" data-kind="bars|meter|slider"> with a plain <table>.
     The table is the data and the no-JS fallback; the script builds the interactive view and folds the table into <details>. ---------- */
  function num(s) {
    var m = String(s).replace(/[\s ]/g, '').replace(',', '.').match(/-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : NaN;
  }
  function fmt(x) { return x.toFixed(1).replace('.', ','); }
  function widgetData(fig) {
    var t = fig.querySelector('table');
    if (!t) return null;
    var head = [].map.call(t.querySelectorAll('thead th'), function (h) { return h.textContent.trim(); });
    var rows = [].map.call(t.querySelectorAll('tbody tr'), function (tr) {
      var cells = [].slice.call(tr.children);
      return {
        label: cells[0].textContent.trim(),
        detail: tr.getAttribute('data-detail') || '',
        raw: cells.slice(1).map(function (c) { return c.textContent.trim(); }),
        vals: cells.slice(1).map(function (c) { return num(c.textContent); })
      };
    });
    return rows.length > 1 ? { table: t, head: head, rows: rows } : null;
  }
  function maxOf(rows) {
    var m = 0;
    rows.forEach(function (r) { r.vals.forEach(function (v) { if (v > m) m = v; }); });
    return m;
  }
  function barLine(label, raw, v, max, cls) {
    var line = el('div', { class: 'wline' });
    line.appendChild(el('span', { class: 'wlabel' }, label));
    var track = el('span', { class: 'wtrack' });
    var bar = el('span', { class: 'wbar ' + cls });
    bar.style.width = (max ? Math.max(0, 100 * v / max) : 0) + '%';
    track.appendChild(bar);
    line.appendChild(track);
    line.appendChild(el('span', { class: 'wval' }, raw));
    return line;
  }
  function buildBars(fig, d, ui) {
    var max = maxOf(d.rows), ratio = (fig.getAttribute('data-ratio') || '').split('/').map(Number);
    var out = el('p', { class: 'wout', 'aria-live': 'polite' }, 'Наведите курсор или выберите строку, чтобы увидеть подробности.');
    d.rows.forEach(function (r) {
      var row = el('button', { type: 'button', class: 'wrow' });
      row.appendChild(el('span', { class: 'wtitle' }, r.label));
      r.vals.forEach(function (v, i) { row.appendChild(barLine(d.head[i + 1], r.raw[i], v, max, 'c' + (i % 2))); });
      var text = r.label + ': ' + r.raw.map(function (x, i) { return d.head[i + 1] + ' ' + x; }).join(', ');
      if (ratio.length === 2 && isFinite(ratio[0]) && isFinite(ratio[1]) && r.vals[ratio[1]]) {
        var q = el('span', { class: 'wratio' }, '≈ ' + fmt(r.vals[ratio[0]] / r.vals[ratio[1]]) + ' ' + (fig.getAttribute('data-ratio-label') || ''));
        row.appendChild(q);
        text += '; ' + q.textContent;
      }
      if (r.detail) text += ' — ' + r.detail;
      function show() {
        [].forEach.call(ui.querySelectorAll('.wrow'), function (n) { n.classList.remove('active'); });
        row.classList.add('active');
        out.textContent = text;
      }
      row.addEventListener('mouseenter', show);
      row.addEventListener('focus', show);
      row.addEventListener('click', show);
      ui.appendChild(row);
    });
    ui.appendChild(out);
  }
  function buildMeter(fig, d, ui) {
    var cap = num(fig.getAttribute('data-capacity')), res = num(fig.getAttribute('data-reserve')) || 0, unit = fig.getAttribute('data-unit') || '';
    if (!(cap > 0)) return false;
    var track = el('div', { class: 'wmeter' }), fill = el('span', { class: 'wfill' });
    track.appendChild(fill);
    if (res) { var rz = el('span', { class: 'wreserve' }); rz.style.width = (100 * res / cap) + '%'; track.appendChild(rz); }
    var out = el('p', { class: 'wout', 'aria-live': 'polite' });
    var choices = el('div', { class: 'wchoices', role: 'group' });
    function select(i) {
      var v = d.rows[i].vals[0];
      fill.style.width = Math.min(100, 100 * v / cap) + '%';
      fill.classList.toggle('over', !!res && v > cap - res);
      [].forEach.call(choices.children, function (b, j) { b.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
      out.textContent = d.rows[i].label + ': занято ' + v.toLocaleString('ru-RU') + ' из ' + cap.toLocaleString('ru-RU') + ' ' + unit +
        ' (' + Math.round(100 * v / cap) + ' %), свободно ' + (cap - v).toLocaleString('ru-RU') + '.' +
        (res ? ' Запас под ответ ' + res.toLocaleString('ru-RU') + ': ' + (v <= cap - res ? 'хватает.' : 'не хватает.') : '') +
        (d.rows[i].detail ? ' ' + d.rows[i].detail : '');
    }
    d.rows.forEach(function (r, i) {
      var b = el('button', { type: 'button', class: 'wchoice', 'aria-pressed': 'false' }, r.label);
      b.addEventListener('click', function () { select(i); });
      choices.appendChild(b);
    });
    ui.appendChild(choices);
    ui.appendChild(track);
    ui.appendChild(out);
    select(0);
    return true;
  }
  function buildSlider(fig, d, ui) {
    var max = maxOf(d.rows);
    var input = el('input', { type: 'range', min: '0', max: String(d.rows.length - 1), step: '1', value: '0', 'aria-label': fig.getAttribute('data-label') || d.head[0] });
    var title = el('p', { class: 'wtitle', 'aria-live': 'polite' });
    var lines = el('div', { class: 'wlines' });
    function update() {
      var r = d.rows[+input.value];
      title.textContent = d.head[0] + ': ' + r.label + (r.detail ? ' — ' + r.detail : '');
      lines.textContent = '';
      r.vals.forEach(function (v, i) { lines.appendChild(barLine(d.head[i + 1], r.raw[i], v, max, 'c' + (i % 2))); });
    }
    input.addEventListener('input', update);
    ui.appendChild(input);
    ui.appendChild(title);
    ui.appendChild(lines);
    update();
    return true;
  }
  function enhanceWidgets() {
    [].forEach.call(document.querySelectorAll('figure.widget[data-kind]'), function (fig) {
      var d = widgetData(fig), kind = fig.getAttribute('data-kind');
      if (!d) return;
      var ui = el('div', { class: 'widget-ui' }), ok = true;
      if (kind === 'bars') buildBars(fig, d, ui);
      else if (kind === 'meter') ok = buildMeter(fig, d, ui);
      else if (kind === 'slider') ok = buildSlider(fig, d, ui);
      else ok = false;
      if (!ok) return;
      var det = el('details', { class: 'widget-table' });
      det.appendChild(el('summary', {}, 'Таблица значений'));
      d.table.parentNode.insertBefore(det, d.table);
      det.appendChild(d.table);
      var cap = fig.querySelector('figcaption');
      if (cap) cap.insertAdjacentElement('afterend', ui); else fig.insertBefore(ui, fig.firstChild);
      fig.classList.add('live');
    });
  }

  /* ---------- clickable diagrams: <ul class="diagram-notes"> after the figcaption of figure.diagram.
     <li data-box="x,y,w,h"><strong>Title.</strong> text</li>, box in the SVG viewBox coordinates. The list is the data and the
     no-JS fallback; the script lays transparent hotspots over the SVG and shows the note of the selected one in the side panel
     (under the diagram on narrow screens).
     Sequence diagrams add <ol class="diagram-steps">: <li data-box="x,y,w,h;x,y,w,h"><strong>Title.</strong> details</li>,
     one item per stage (several boxes separated by «;»). The panel then gets stage controls (back / next / dots, ← → keys)
     and highlights the boxes of the current stage. ---------- */
  function enhanceDiagrams() {
    var NS = 'http://www.w3.org/2000/svg';
    function parseBoxes(str) {
      return String(str || '').split(';').map(function (part) {
        var b = part.split(',').map(Number);
        return b.length === 4 && !b.some(isNaN) ? b : null;
      }).filter(Boolean);
    }
    function makeRect(b, cls) {
      var r = document.createElementNS(NS, 'rect');
      r.setAttribute('class', cls);
      r.setAttribute('x', b[0]); r.setAttribute('y', b[1]); r.setAttribute('width', b[2]); r.setAttribute('height', b[3]);
      r.setAttribute('rx', 6);
      return r;
    }
    function fillBody(body, item) {
      body.textContent = '';
      var strong = item.querySelector('strong');
      if (strong) body.appendChild(el('p', { class: 'diagram-panel-title' }, strong.textContent.replace(/\.$/, '')));
      var clone = item.cloneNode(true), s = clone.querySelector('strong');
      if (s) s.remove();
      var p = el('p', {});
      p.innerHTML = clone.innerHTML.trim();
      body.appendChild(p);
    }
    [].forEach.call(document.querySelectorAll('figure.diagram'), function (fig) {
      var svg = fig.querySelector('svg'), list = fig.querySelector('ul.diagram-notes'), steps = fig.querySelector('ol.diagram-steps');
      if (!svg || (!list && !steps)) return;
      var panel = el('aside', { class: 'diagram-panel', 'aria-label': 'Пояснения к схеме' });
      var body = el('div', { class: 'diagram-panel-body', 'aria-live': 'polite' });
      var spots = [], stages = [], cur = -1;
      var stepItems = steps ? [].slice.call(steps.querySelectorAll('li')) : [];
      var bar = null, count = null, prev = null, next = null, dots = [];

      /* stage highlights go in first, so the note hotspots stay on top of them */
      stepItems.forEach(function (li, i) {
        stages[i] = parseBoxes(li.getAttribute('data-box')).map(function (b) {
          var r = makeRect(b, 'stage-box'); svg.appendChild(r); return r;
        });
      });

      function showStep(i) {
        if (!stepItems.length) return;
        i = Math.max(0, Math.min(stepItems.length - 1, i));
        cur = i;
        spots.forEach(function (s) { s.classList.remove('active'); });
        stages.forEach(function (rs, j) {
          rs.forEach(function (r) {
            r.classList.toggle('current', j === i);
            r.classList.toggle('past', j < i);
          });
        });
        fillBody(body, stepItems[i]);
        panel.classList.remove('idle');
        count.textContent = 'Шаг ' + (i + 1) + ' из ' + stepItems.length;
        prev.disabled = i === 0;
        next.disabled = i === stepItems.length - 1;
        dots.forEach(function (d, j) {
          if (j === i) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current');
        });
      }
      function showNote(spot, item) {
        spots.forEach(function (s) { s.classList.remove('active'); });
        spot.classList.add('active');
        stages.forEach(function (rs) { rs.forEach(function (r) { r.classList.remove('current', 'past'); }); });
        fillBody(body, item);
        panel.classList.add('idle');
        dots.forEach(function (d) { d.removeAttribute('aria-current'); });
      }

      if (stepItems.length) {
        bar = el('div', { class: 'diagram-steps-bar' });
        prev = el('button', { type: 'button', class: 'step-btn' }, '← Назад');
        next = el('button', { type: 'button', class: 'step-btn' }, 'Дальше →');
        count = el('span', { class: 'step-count' });
        prev.addEventListener('click', function () { showStep(cur - 1); });
        next.addEventListener('click', function () { showStep(cur + 1); });
        var dotRow = el('div', { class: 'step-dots' });
        stepItems.forEach(function (li, i) {
          var d = el('button', { type: 'button', class: 'step-dot', 'aria-label': 'Шаг ' + (i + 1) });
          d.addEventListener('click', function () { showStep(i); });
          dots.push(d); dotRow.appendChild(d);
        });
        bar.appendChild(prev); bar.appendChild(count); bar.appendChild(next);
        panel.appendChild(bar);
        if (stepItems.length > 1) panel.appendChild(dotRow);
        fig.addEventListener('keydown', function (e) {
          var t = e.target;
          if (!(t && (t.tagName === 'BUTTON' || (t.classList && t.classList.contains('hotspot'))))) return;
          if (e.key === 'ArrowRight') { e.preventDefault(); showStep(cur + 1); }
          else if (e.key === 'ArrowLeft') { e.preventDefault(); showStep(cur - 1); }
        });
      }
      panel.appendChild(body);

      if (list) [].forEach.call(list.querySelectorAll('li[data-box]'), function (li) {
        var b = parseBoxes(li.getAttribute('data-box'))[0];
        if (!b) return;
        var r = makeRect(b, 'hotspot');
        r.setAttribute('tabindex', '0'); r.setAttribute('role', 'button');
        var st = li.querySelector('strong');
        r.setAttribute('aria-label', st ? st.textContent : 'Пояснение');
        r.addEventListener('click', function () { showNote(r, li); });
        r.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showNote(r, li); }
        });
        svg.appendChild(r);
        spots.push(r);
      });
      if (!spots.length && !stepItems.length) return;

      var det = el('details', { class: 'diagram-notes-fold' });
      det.appendChild(el('summary', {}, 'Пояснения к схеме текстом'));
      var first = steps || list;
      first.parentNode.insertBefore(det, first);
      if (steps) det.appendChild(steps);
      if (list) det.appendChild(list);
      det.insertAdjacentElement('beforebegin', panel);
      fig.classList.add('live');
      if (stepItems.length) showStep(0);
      else body.appendChild(el('p', { class: 'diagram-hint' }, 'Нажмите на элемент схемы, чтобы прочитать пояснение.'));
    });
  }

  /* ---------- photo zoom: click a figure.photo image to view it full-screen ---------- */
  function enhancePhotos() {
    var imgs = document.querySelectorAll('figure.photo img');
    if (!imgs.length) return;
    var box = el('div', { class: 'lightbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Увеличенное фото', hidden: '' });
    var big = el('img', { alt: '' });
    var cap = el('div', { class: 'lightbox-cap' });
    var close = el('button', { class: 'lightbox-close', type: 'button', 'aria-label': 'Закрыть' }, '×');
    box.appendChild(close); box.appendChild(big); box.appendChild(cap);
    document.body.appendChild(box);
    var opener = null;
    function hide() {
      box.hidden = true; document.body.classList.remove('lightbox-open'); big.removeAttribute('src');
      if (opener) opener.focus();
    }
    function show(img) {
      opener = img;
      big.src = img.getAttribute('data-full') || img.currentSrc || img.src; big.alt = img.alt;
      if (img.referrerPolicy) big.referrerPolicy = img.referrerPolicy;
      var fc = img.closest('figure').querySelector('figcaption');
      cap.innerHTML = fc ? fc.innerHTML : '';
      box.hidden = false; document.body.classList.add('lightbox-open'); close.focus();
    }
    box.addEventListener('click', function (e) { if (!e.target.closest('a')) hide(); });
    document.addEventListener('keydown', function (e) { if (!box.hidden && e.key === 'Escape') hide(); });
    imgs.forEach(function (img) {
      img.classList.add('zoomable');
      img.setAttribute('tabindex', '0');
      img.setAttribute('role', 'button');
      img.setAttribute('title', 'Нажмите, чтобы увеличить');
      img.addEventListener('click', function () { show(img); });
      img.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(img); } });
    });
  }

  /* ---------- scroll spy for in-page TOC ---------- */
  function spy() {
    var links = sidebar ? sidebar.querySelectorAll('.toc a') : [];
    if (!links.length || !('IntersectionObserver' in window)) return;
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          links.forEach(function (a) { a.classList.remove('active'); });
          if (map[e.target.id]) map[e.target.id].classList.add('active');
        }
      });
    }, { rootMargin: '0px 0px -75% 0px' });
    document.querySelectorAll('.lesson h2, .lesson h3').forEach(function (h) { io.observe(h); });
  }

  buildSidebar();
  buildLessonFooter();
  buildIndex();
  enhanceCode();
  enhanceWidgets();
  enhanceDiagrams();
  enhancePhotos();
  spy();
})();

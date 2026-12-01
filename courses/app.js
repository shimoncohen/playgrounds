(() => {
  'use strict';
  const KEY = 'playgrounds-courses-v1';
  const MAX = 10;
  const $ = id => document.getElementById(id);
  const MSG = {
    unreadable: 'The stored courses could not be read, so this page will not change them.',
    session: 'This browser would not save the courses, so they stay for this session only.',
    full: 'You have ' + MAX + ' courses. Remove one to add this.',
  };

  let store;
  try { store = window.localStorage; } catch (e) { store = null; }
  // The stored entries as they are on disk: ones that fail re-validation stay in the array so every write puts them back.
  let entries = [];
  let readOnly = false;
  let sessionOnly = false;

  try {
    const raw = store && store.getItem(KEY);
    if (raw != null) {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object' && o.v === 1 && Array.isArray(o.courses)) entries = o.courses;
      else readOnly = true;
    }
  } catch (e) { readOnly = !!store; }

  const valid = () => entries.flatMap((e, i) => {
    try { return [{ i, c: window.Courses.parseCourse(JSON.stringify(e)) }]; } catch (err) { return []; }
  });

  const say = text => { $('status').textContent = text; };

  function persist() {
    try {
      store.setItem(KEY, JSON.stringify({ v: 1, courses: entries }));
      sessionOnly = false;
    } catch (e) { sessionOnly = true; }
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const button = (id, text, onclick) => {
    const b = el('button', 'btn', text);
    b.type = 'button';
    b.id = id;
    b.onclick = onclick;
    return b;
  };
  const noun = (word, range) => word + (/[-,]/.test(range) ? 's ' : ' ') + range;
  const stepLabel = (name, s) => name + (s.chapters ? ' · ' + noun('chapter', s.chapters) : '') + (s.missions ? ', ' + noun('mission', s.missions) : '');

  function share(course) {
    const link = el('input', 'link');
    link.id = 'link';
    link.readOnly = true;
    const label = el('label', 'sr', 'Course link');
    label.htmlFor = 'link';
    const warn = el('p', 'warn');
    warn.id = 'link-warn';
    const long = el('p', 'warn');
    long.id = 'link-long';
    const download = button('download', 'Download file', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(course, null, 2)], { type: 'application/json' }));
      const a = el('a');
      a.href = url;
      a.download = course.id + '.course.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    const copy = button('copy-link', 'Copy link', async () => {
      try {
        const lb = window.Courses.linkBase(location);
        link.value = await window.Courses.encodeLink(course, lb.base);
        warn.textContent = lb.warning ? lb.warning.message : '';
        long.textContent = link.value.length > window.Courses.LINK_WARN ? 'Link too long, send the file instead.' : '';
        // Awaited so a refused write (headless, no permission) is caught here and not reported as a page error.
        try { await navigator.clipboard.writeText(link.value); } catch (e) {}
      } catch (err) { say(err.message); }
    });
    const row = el('div', 'share');
    row.append(download, copy);
    const box = el('div');
    box.append(row, label, link, warn, long);
    return box;
  }

  function renderView(course) {
    const view = $('view');
    view.hidden = !course;
    if (!course) return view.replaceChildren();
    const C = window.Courses;
    const resolved = C.resolveCourse(course, window.Catalog);
    const p = C.progress(resolved, store);
    const href = (q, target) => '../' + q.href + (location.protocol === 'file:' ? 'index.html' : '') + C.atHash(target);

    const bar = el('div', 'bar');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Course progress');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuenow', String(p.done));
    bar.setAttribute('aria-valuemax', String(p.total));
    const fill = el('span');
    fill.style.width = (p.total ? Math.round(100 * p.done / p.total) : 0) + '%';
    bar.append(fill);

    const head = [el('h2', '', course.title)];
    if (course.note) head.push(el('p', 'note', course.note));
    head.push(el('p', 'overall', p.done + ' of ' + p.total + ' missions done'), bar);
    if (p.next) {
      const go = el('a', 'btn go', 'Continue');
      go.id = 'continue';
      go.href = href(resolved.steps[p.next.step].q, p.next);
      head.push(go);
    } else head.push(el('p', 'finished', 'You have finished this course.'));

    const steps = el('ol', 'steps');
    resolved.steps.forEach((s, i) => {
      const ps = p.steps[i];
      const li = el('li');
      li.append(el('span', 'label', stepLabel(s.q ? s.q.name : s.step.quest, s.step)));
      if (!s.available) li.append(el('span', 'na', C.NOT_AVAILABLE));
      else {
        li.append(el('span', 'count', ps.done + ' of ' + ps.total + ' done'));
        if (ps.total && ps.done === ps.total) li.append(el('span', 'mark', '✓ Done'));
        if (s.skip) li.append(el('p', 'skip', s.skip + ' earlier missions of this quest are not in this course. Later missions may use words those teach.'));
        if (ps.open) {
          const a = el('a', 'open', 'Open');
          a.href = href(s.q, ps.open);
          a.setAttribute('aria-label', 'Open ' + stepLabel(s.q.name, s.step));
          li.append(a);
        }
      }
      steps.append(li);
    });
    view.replaceChildren(...head, steps, share(course));
  }

  let selected = null;

  function render() {
    const list = valid();
    const current = list.find(x => x.c.id === selected) || list[0];
    renderView(current && current.c);
    const skipped = entries.length - list.length;
    const notes = [];
    if (readOnly) notes.push(MSG.unreadable);
    else if (skipped) notes.push(skipped === 1 ? '1 stored course could not be read and was left as it is.' : skipped + ' stored courses could not be read and were left as they are.');
    if (sessionOnly) notes.push(MSG.session);
    $('notice').textContent = notes.join(' ');
    $('empty').hidden = list.length > 0 || readOnly;
    $('list').replaceChildren(...list.map(({ i, c }) => {
      const li = el('li');
      const title = el('span', 'title', c.title);
      const rm = el('button', 'remove', 'Remove');
      rm.type = 'button';
      rm.setAttribute('aria-label', 'Remove ' + c.title);
      rm.onclick = () => { entries.splice(i, 1); persist(); render(); say(''); };
      const show = el('button', 'show', 'View');
      show.type = 'button';
      show.setAttribute('aria-label', 'View ' + c.title);
      show.setAttribute('aria-pressed', String(current.c.id === c.id));
      show.onclick = () => { selected = c.id; render(); };
      li.append(title, show, rm);
      return li;
    }));
  }

  function add(course) {
    if (readOnly) return false;
    const list = valid();
    const same = list.find(x => x.c.id === course.id);
    if (same) {
      if (!confirm('Replace the stored course?')) return false;
      entries[same.i] = course;
    } else if (list.length >= MAX) return say(MSG.full);
    else entries.push(course);
    persist();
    selected = course.id;
    render();
    say('Added "' + course.title + '".');
    return true;
  }

  $('file').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try { add(window.Courses.parseCourse(await f.slice(0, window.Courses.LIMITS.file + 1).text())); } catch (err) { say(err.message); }
  });

  async function loadLink() {
    if (!location.hash.startsWith('#course=')) return;
    try {
      const course = await window.Courses.decodeLink(location.hash.slice(1));
      if (add(course)) {
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* keep the hash: only a reload asks again */ }
      }
    } catch (err) { say(err.message); }
  }

  render();
  loadLink();
  window.addEventListener('hashchange', loadLink);
})();

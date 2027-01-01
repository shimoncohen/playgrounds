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
  const button = (id, text, onclick, cls = 'btn') => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.id = id;
    b.onclick = onclick;
    return b;
  };
  const noun = (word, range) => word + (/[-,]/.test(range) ? 's ' : ' ') + range;
  const SEP = ' · ';
  const stepLabel = (name, s) => name + (s.chapters ? SEP + noun('chapter', s.chapters) : '') + (s.missions ? ', ' + noun('mission', s.missions) : '');

  function labelEl(name, s) {
    const label = el('span', 'label', name);
    const range = stepLabel('', s).slice(SEP.length);
    if (range) label.append(el('span', 'sep', SEP), el('span', 'range', range));
    return label;
  }

  // `course` may be a getter, called at click time so a throw reaches `report` instead of the page.
  function share(course, { prefix = '', report = say, done = () => {} } = {}) {
    const get = () => typeof course === 'function' ? course() : course;
    const link = el('input', 'link');
    link.id = prefix + 'link';
    link.readOnly = true;
    link.hidden = true;
    const label = el('label', 'sr', 'Course link');
    label.htmlFor = prefix + 'link';
    const warn = el('p', 'warn');
    warn.id = prefix + 'link-warn';
    const long = el('p', 'warn');
    long.id = prefix + 'link-long';
    const copied = el('p', 'copied');
    copied.setAttribute('role', 'status');
    const download = button(prefix + 'download', 'Download file', () => {
      try {
        const course = get();
        const url = URL.createObjectURL(new Blob([JSON.stringify(course, null, 2)], { type: 'application/json' }));
        const a = el('a');
        a.href = url;
        a.download = course.id + '.course.json';
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        done();
      } catch (err) { report(err.message); }
    });
    const copy = button(prefix + 'copy-link', 'Copy link', async () => {
      try {
        const lb = window.Courses.linkBase(location);
        const course = get();
        link.value = await window.Courses.encodeLink(course, lb.base);
        link.hidden = false;
        warn.textContent = lb.warning ? lb.warning.message : '';
        long.textContent = link.value.length > window.Courses.LINK_WARN ? 'Link too long, send the file instead.' : '';
        done();
        // Awaited so a refused write (headless, no permission) is caught here and not reported as a page error.
        try {
          await navigator.clipboard.writeText(link.value);
          copied.textContent = 'Link copied.';
        } catch (e) { copied.textContent = 'Select the link and copy it.'; }
      } catch (err) { report(err.message); }
    });
    const row = el('div', 'share');
    row.append(download, copy);
    const box = el('div');
    box.append(row, label, link, copied, warn, long);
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
      const go = el('a', 'btn primary', 'Continue');
      go.id = 'continue';
      go.href = href(resolved.steps[p.next.step].q, p.next);
      head.push(go);
    } else head.push(el('p', 'finished', 'You have finished this course.'));

    const steps = el('ol', 'steps');
    resolved.steps.forEach((s, i) => {
      const ps = p.steps[i];
      const finished = s.available && ps.total > 0 && ps.done === ps.total;
      const li = el('li', !s.available ? 'off' : finished ? 'done' : p.next && p.next.step === i ? 'next' : '');
      const what = el('div', 'what');
      what.append(labelEl(s.q ? s.q.name : s.step.quest, s.step));
      li.append(what);
      if (!s.available) what.append(el('span', 'na', C.NOT_AVAILABLE));
      else {
        const state = el('div');
        state.append(el('span', 'count', ps.done + ' of ' + ps.total + ' done'));
        if (finished) state.append(el('span', 'mark', '✓ Done'));
        what.append(state);
        if (s.skip) what.append(el('p', 'skip', s.skip + ' earlier missions of this quest are not in this course. Later missions may use words those teach.'));
        if (ps.open) {
          const a = el('a', 'btn open', 'Open');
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

  function showTab(name) {
    const build = name === 'build';
    $('panel-courses').hidden = build;
    $('builder').hidden = !build;
    $('tab-courses').setAttribute('aria-pressed', String(!build));
    $('tab-build').setAttribute('aria-pressed', String(build));
  }
  $('tab-courses').onclick = () => showTab('courses');
  $('tab-build').onclick = () => showTab('build');

  const C = window.Courses;
  const NAMES = window.CatalogNames;
  const QUESTS = window.Catalog.QUESTS.filter(q => q.subject === 'programming');
  const KINDS = [['whole', 'Whole quest'], ['tier', 'Tiers'], ['chapters', 'Chapters'], ['missions', 'Missions of one chapter'], ['flat', 'Mission numbers across the quest']];
  const draft = [];
  const bsay = text => { $('b-status').textContent = text; };
  const shortKey = q => q.key.replace(/-v1$/, '');
  const span = (a, b) => a === b ? String(a) : a + '-' + b;
  const runs = nums => nums.reduce((r, n) => {
    const last = r[r.length - 1];
    if (last && last[1] === n - 1) last[1] = n; else r.push([n, n]);
    return r;
  }, []).map(([a, b]) => span(a, b)).join(',');
  const letters = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const suffix = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
  const courseId = () => ($('b-title').value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '') || 'course') + '-' + suffix;

  const options = (select, items) => select.replaceChildren(...items.map(([value, text]) => {
    const o = el('option', '', text);
    o.value = value;
    return o;
  }));
  const field = (text, control, id) => {
    control.id = id;
    const label = el('label', '', text);
    label.htmlFor = id;
    const f = el('div', 'field');
    f.append(label, control);
    return f;
  };
  const picks = Object.fromEntries(['quest', 'kind', 'tier-from', 'tier-to', 'ch-from', 'ch-to', 'ch'].map(k => [k, el('select')]));
  const flat = el('input');
  flat.type = 'text';
  const preview = el('ul', 'preview');
  const missions = el('div', 'missions');
  missions.id = 'b-missions';
  missions.setAttribute('role', 'group');
  missions.setAttribute('aria-label', 'Missions');
  const currentQuest = () => QUESTS.find(q => q.key === picks.quest.value);

  const groups = {
    tier: [field('From tier', picks['tier-from'], 'b-tier-from'), field('To tier', picks['tier-to'], 'b-tier-to')],
    chapters: [field('From chapter', picks['ch-from'], 'b-ch-from'), field('To chapter', picks['ch-to'], 'b-ch-to')],
    missions: [field('Chapter', picks.ch, 'b-ch'), missions],
    flat: [field('Mission numbers', flat, 'b-flat'), preview],
  };
  preview.id = 'b-flat-preview';
  const groupBoxes = Object.fromEntries(Object.entries(groups).map(([k, items]) => {
    const box = el('div', 'group');
    box.append(...items);
    return [k, box];
  }));

  function showKind() {
    for (const [k, box] of Object.entries(groupBoxes)) box.hidden = k !== picks.kind.value;
  }

  function setMissions() {
    const n = currentQuest().missions[Number(picks.ch.value) - 1];
    missions.replaceChildren(...Array.from({ length: n }, (_, i) => {
      const box = el('input');
      box.type = 'checkbox';
      box.value = String(i + 1);
      const l = el('label', 'check');
      l.append(box, ' ' + (i + 1));
      return l;
    }));
  }

  function previewFlat() {
    const q = currentQuest();
    let items = [];
    if (flat.value) {
      try { items = C.flatSteps(shortKey(q), flat.value).map(s => el('li', '', stepLabel(q.name, s))); } catch (err) { items = [el('li', 'warn', err.message)]; }
    }
    preview.replaceChildren(...items);
  }

  function setQuest() {
    const q = currentQuest();
    const tiers = NAMES.tiers[q.key];
    const names = NAMES.chapters[q.key] || [];
    const chapters = q.missions.map((_, i) => [String(i + 1), (i + 1) + ' · ' + (names[i] || '')]);
    const prev = picks.kind.value;
    options(picks.kind, KINDS.filter(([v]) => v !== 'tier' || tiers));
    picks.kind.value = [...picks.kind.options].some(o => o.value === prev) ? prev : 'whole';
    for (const k of ['ch-from', 'ch-to', 'ch']) options(picks[k], chapters);
    picks['ch-to'].value = String(chapters.length);
    if (tiers) {
      for (const k of ['tier-from', 'tier-to']) options(picks[k], tiers.map(t => [t.id, t.label]));
      picks['tier-to'].value = tiers[tiers.length - 1].id;
    }
    setMissions();
    previewFlat();
    showKind();
  }

  function pickSteps() {
    const q = currentQuest();
    const key = shortKey(q);
    switch (picks.kind.value) {
      case 'whole': return [{ quest: key }];
      case 'tier': {
        const tiers = NAMES.tiers[q.key];
        const a = tiers.findIndex(t => t.id === picks['tier-from'].value);
        const b = tiers.findIndex(t => t.id === picks['tier-to'].value);
        if (b < a) throw new Error('The last tier comes before the first tier.');
        return [{ quest: key, chapters: span(tiers[a].first, tiers[b].last) }];
      }
      case 'chapters': {
        const a = Number(picks['ch-from'].value), b = Number(picks['ch-to'].value);
        if (b < a) throw new Error('The last chapter comes before the first chapter.');
        return [{ quest: key, chapters: span(a, b) }];
      }
      case 'missions': {
        const nums = [...missions.querySelectorAll('input:checked')].map(i => Number(i.value));
        if (!nums.length) throw new Error('Check at least one mission.');
        return [{ quest: key, chapters: picks.ch.value, missions: runs(nums) }];
      }
      default: return C.flatSteps(key, flat.value);
    }
  }

  // The list is re-rendered, so the focused button is destroyed.
  function focusRow(i, cls) {
    const li = $('b-steps').children[i];
    const target = li && [cls, 'down', 'up'].map(c => li.querySelector('.' + c)).find(b => b && !b.disabled);
    (target || $('b-add')).focus();
  }

  function renderDraft() {
    $('b-blank').hidden = draft.length > 0;
    $('b-steps').replaceChildren(...draft.map((s, i) => {
      const name = QUESTS.find(q => shortKey(q) === s.quest).name;
      const row = (cls, icon, action, off, onclick) => {
        const b = el('button', cls, icon);
        b.type = 'button';
        b.title = action;
        b.setAttribute('aria-label', action + ' ' + stepLabel(name, s));
        b.disabled = off;
        b.onclick = onclick;
        return b;
      };
      const swap = d => () => {
        [draft[i], draft[i + d]] = [draft[i + d], draft[i]];
        renderDraft();
        focusRow(i + d, d < 0 ? 'up' : 'down');
      };
      const li = el('li');
      const btns = el('div', 'rowbtns');
      btns.append(
        row('up', '↑', 'Move up', i === 0, swap(-1)),
        row('down', '↓', 'Move down', i === draft.length - 1, swap(1)),
        row('rm', '✕', 'Remove', false, () => {
          draft.splice(i, 1);
          renderDraft();
          focusRow(Math.min(i, draft.length - 1), 'rm');
        }),
      );
      const what = el('div', 'what');
      what.append(labelEl(name, s));
      li.append(what, btns);
      return li;
    }));
    renderShare();
  }

  // Rebuilt on every change so a filled link never outlives the draft it was made from.
  function renderShare() {
    const course = () => {
      const c = { format: C.FORMAT, version: C.VERSION, id: courseId(), title: title.value, steps: draft };
      if (note.value) c.note = note.value;
      return C.parseCourse(JSON.stringify(c));
    };
    const report = text => {
      bsay(text);
      if (!title.value.trim()) title.focus();
    };
    const box = share(course, { prefix: 'b-', report, done: () => bsay('') });
    bsay('');
    if (!draft.length) {
      for (const b of box.querySelectorAll('button')) b.disabled = true;
      const hint = el('p', 'muted', 'Add a step first.');
      hint.id = 'b-hint';
      box.firstChild.append(hint);
    }
    $('b-share').replaceChildren(box);
  }

  const pick = $('b-pick');
  options(picks.quest, QUESTS.map(q => [q.key, q.name]));
  pick.append(
    field('Quest', picks.quest, 'b-quest'),
    field('What to add', picks.kind, 'b-kind'),
    ...Object.values(groupBoxes),
    button('b-add', 'Add to course', () => {
      try {
        const steps = pickSteps();
        if (draft.length + steps.length > C.LIMITS.steps) throw new Error('A course can have at most ' + C.LIMITS.steps + ' steps.');
        draft.push(...steps);
        bsay('');
        renderDraft();
      } catch (err) { bsay(err.message); }
    }, 'btn primary'),
  );
  picks.quest.onchange = setQuest;
  picks.kind.onchange = showKind;
  picks.ch.onchange = setMissions;
  flat.oninput = previewFlat;

  const title = el('input');
  title.type = 'text';
  title.maxLength = C.LIMITS.title;
  const note = el('textarea');
  note.maxLength = C.LIMITS.note;
  note.rows = 3;
  $('b-meta').append(field('Title', title, 'b-title'), field('Note (optional)', note, 'b-note'));
  title.oninput = note.oninput = renderShare;
  setQuest();
  renderShare();

  async function loadLink() {
    if (!location.hash.startsWith('#course=')) return;
    showTab('courses');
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

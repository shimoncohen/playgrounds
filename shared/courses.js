(function (root) {
  const FORMAT = 'playgrounds-course';
  const VERSION = 1;
  const LIMITS = { file: 65536, steps: 200, title: 80, note: 500, link: 100000, output: 65536 };
  const NOT_AVAILABLE = 'not available in this version';

  const CHAPTERS_RE = /^\d{1,6}(-\d{1,6})?$/;
  const MISSIONS_RE = /^\d{1,6}(-\d{1,6})?(,\d{1,6}(-\d{1,6})?)*$/;

  // The one place that decides a range is malformed: text that misses the pattern or runs backwards gives null.
  function ranges(text, re) {
    if (typeof text !== 'string' || !re.test(text)) return null;
    const r = text.split(',').map(p => { const [a, b = a] = p.split('-').map(Number); return [a, b]; });
    return r.every(([a, b]) => a <= b) ? r : null;
  }

  function parseCourse(text) {
    if (new TextEncoder().encode(text).length > LIMITS.file) throw new Error('That file is too big (over 64 KB).');
    let o;
    try { o = JSON.parse(text); } catch (e) { throw new Error("That file isn't valid JSON."); }
    if (!o || typeof o !== 'object' || o.format !== FORMAT) {
      throw new Error(o && o.format === 'playgrounds-progress' ? 'That is a progress file, not a course file.' : "That doesn't look like a team course file.");
    }
    if (o.version !== VERSION) {
      throw new Error(Number.isInteger(o.version) && o.version >= 2 ? 'This course was made with a newer version of the playgrounds.' : 'The course file has an unknown version.');
    }
    if (typeof o.id !== 'string' || !/^[a-z0-9-]{3,40}$/.test(o.id)) throw new Error('The course id must be 3 to 40 lowercase letters, digits or hyphens.');
    if (typeof o.title !== 'string' || !o.title.trim()) throw new Error('The course needs a title.');
    if (o.title.length > LIMITS.title) throw new Error('The title can be at most 80 characters.');
    if (o.note !== undefined && typeof o.note !== 'string') throw new Error('The note must be text.');
    if (o.note !== undefined && o.note.length > LIMITS.note) throw new Error('The note can be at most 500 characters.');
    if (!Array.isArray(o.steps)) throw new Error('The course needs a list of steps.');
    if (o.steps.length === 0) throw new Error('A course needs at least one step.');
    if (o.steps.length > LIMITS.steps) throw new Error('A course can have at most 200 steps.');
    const steps = o.steps.map((s, i) => {
      const n = i + 1;
      if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('Step ' + n + ' is not a valid step.');
      if (typeof s.quest !== 'string' || !s.quest) throw new Error('Step ' + n + ' needs a quest.');
      const step = { quest: s.quest };
      if (s.chapters !== undefined) {
        if (!ranges(s.chapters, CHAPTERS_RE)) throw new Error('Step ' + n + ': chapters must look like "3" or "1-8".');
        step.chapters = s.chapters;
      }
      if (s.missions !== undefined) {
        if (!ranges(s.missions, MISSIONS_RE)) throw new Error('Step ' + n + ': missions must look like "2" or "1-4,7".');
        if (step.chapters === undefined || step.chapters.includes('-')) throw new Error('Step ' + n + ': missions work only with a single chapter.');
        step.missions = s.missions;
      }
      return step;
    });
    const course = { format: FORMAT, version: VERSION, id: o.id, title: o.title };
    if (o.note !== undefined) course.note = o.note;
    course.steps = steps;
    return course;
  }

  // The only place that turns the file's 1-based numbers into the 0-based indexes saves and the catalog use.
  // Returns the step's [chapter, mission] pairs in quest order, or null when any part is out of range.
  function unitsOf(step, q) {
    const count = q.missions.length;
    const [a, b] = step.chapters === undefined ? [1, count] : ranges(step.chapters, CHAPTERS_RE)[0];
    if (a < 1 || b > count) return null;
    const units = [];
    if (step.missions === undefined) {
      for (let c = a; c <= b; c++) for (let m = 0; m < q.missions[c - 1]; m++) units.push([c - 1, m]);
      return units;
    }
    if (a !== b) return null;
    const rs = ranges(step.missions, MISSIONS_RE);
    if (rs.some(([from, to]) => from < 1 || to > q.missions[a - 1])) return null;
    const nums = new Set();
    for (const [from, to] of rs) for (let m = from; m <= to; m++) nums.add(m);
    return [...nums].sort((x, y) => x - y).map(m => [a - 1, m - 1]);
  }

  function resolveCourse(course, catalog = root.Catalog) {
    const seen = new Set();
    const covered = {};
    const steps = course.steps.map((step, index) => {
      const q = findQuest(step.quest, catalog);
      const units = q ? unitsOf(step, q) : null;
      let skip = 0;
      if (units && units.length) {
        const cov = covered[q.key] || (covered[q.key] = new Set());
        const first = position(q, units[0]);
        for (let p = 0; p < first; p++) if (!cov.has(p)) skip++;
        for (const u of units) cov.add(position(q, u));
      }
      if (units) for (const [c, m] of units) seen.add(q.key + ':' + c + ':' + m);
      return { index, step, q, available: !!units, reason: units ? null : NOT_AVAILABLE, units: units || [], skip };
    });
    return { steps, total: seen.size };
  }

  const findQuest = (quest, catalog = root.Catalog) => catalog.QUESTS.find(e => e.subject === 'programming' && e.key === quest + '-v1') || null;
  // Place of a [chapter, mission] pair in the quest's missions laid end to end.
  const position = (q, [c, m]) => q.missions.slice(0, c).reduce((a, n) => a + n, 0) + m;

  // Turns a flat list of mission numbers (1-based, across the whole quest) into file-form steps, one per
  // unbroken run inside one chapter.
  function flatSteps(questKey, text, catalog = root.Catalog) {
    const q = findQuest(questKey, catalog);
    if (!q) throw new Error('Unknown quest.');
    const total = q.missions.reduce((a, n) => a + n, 0);
    const rs = ranges(text, MISSIONS_RE);
    if (!rs || rs.some(([a]) => a < 1)) throw new Error('Mission numbers look like 1-4,7,10.');
    for (const [, b] of rs) if (b > total) throw new Error('Mission ' + b + ' is past the end of this quest (it has ' + total + ').');
    const runs = [];
    let prev = null;
    for (const [a, b] of rs) {
      for (let n = a; n <= b; n++) {
        let c = 0, m = n - 1;
        while (m >= q.missions[c]) m -= q.missions[c++];
        const cur = runs[runs.length - 1];
        if (cur && prev === n - 1 && cur.c === c) cur.to = m + 1;
        else runs.push({ c, from: m + 1, to: m + 1 });
        prev = n;
      }
    }
    return runs.map(r => ({ quest: questKey, chapters: String(r.c + 1), missions: r.from === r.to ? String(r.from) : r.from + '-' + r.to }));
  }

  function progress(resolved, storage) {
    const saves = {};
    for (const s of resolved.steps) {
      if (!s.available || saves[s.q.key]) continue;
      saves[s.q.key] = new Set(root.Trophies.doneUnits(s.q, root.Trophies.readSave(storage, s.q)).map(([c, m]) => c + ':' + m));
    }
    const seen = new Set(), seenDone = new Set();
    let next = null;
    const steps = resolved.steps.map(s => {
      if (!s.available) return { done: 0, total: 0, open: null };
      const isDone = ([c, m]) => saves[s.q.key].has(c + ':' + m);
      for (const [c, m] of s.units) {
        seen.add(s.q.key + ':' + c + ':' + m);
        if (isDone([c, m])) seenDone.add(s.q.key + ':' + c + ':' + m);
      }
      const first = s.units.find(u => !isDone(u));
      const target = first || s.units[0];
      if (first && !next) next = { step: s.index, chapter: first[0], mission: first[1] };
      return { done: s.units.filter(isDone).length, total: s.units.length, open: target ? { chapter: target[0], mission: target[1] } : null };
    });
    return { done: seenDone.size, total: seen.size, steps, next };
  }

  const atHash = ({ chapter, mission }) => '#at=' + (chapter + 1) + '.' + (mission + 1);

  const LINK_WARN = 2000;
  const NOT_LINK = "That isn't a team course link.";
  const DAMAGED = 'That link is damaged or incomplete.';
  const noop = () => {};

  const toB64url = bytes => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const fromB64url = s => {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };

  // Reads a stream to the end, or stops and returns null once more than `cap` bytes have come out.
  async function drain(readable, cap) {
    const reader = readable.getReader();
    const chunks = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > cap) { reader.cancel().catch(noop); return null; }
      chunks.push(value);
    }
    const out = new Uint8Array(n);
    let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return out;
  }

  // Not awaited before reading: a write that waits for a reader nobody started would deadlock.
  function pipeThrough(stream, bytes) {
    const w = stream.writable.getWriter();
    w.write(bytes).catch(noop);
    w.close().catch(noop);
    return stream.readable;
  }

  async function encodeLink(course, base, opts = {}) {
    const bytes = new root.TextEncoder().encode(JSON.stringify(course));
    let cs = null;
    if (!opts.plain) { try { cs = new root.CompressionStream('deflate-raw'); } catch (e) { cs = null; } }
    if (!cs) return base + '#course=j.' + toB64url(bytes);
    return base + '#course=z.' + toB64url(await drain(pipeThrough(cs, bytes), Infinity));
  }

  async function decodeLink(input) {
    const s = String(input);
    const at = s.indexOf('course=');
    const payload = at < 0 ? s : s.slice(at + 7);
    if (payload.length > LIMITS.link) throw new Error('That link is too long to open (over 100,000 characters).');
    const kind = payload.slice(0, 2);
    const body = payload.slice(2);
    if ((kind !== 'z.' && kind !== 'j.') || !body || !/^[A-Za-z0-9_-]+$/.test(body) || body.length % 4 === 1) throw new Error(NOT_LINK);
    let bytes = fromB64url(body);
    if (kind === 'z.') {
      if (!root.DecompressionStream) throw new Error('Open this link in a current browser, or use the course file.');
      try { bytes = await drain(pipeThrough(new root.DecompressionStream('deflate-raw'), bytes), LIMITS.output); } catch (e) { throw new Error(DAMAGED); }
    } else if (bytes.length > LIMITS.output) bytes = null;
    if (!bytes) throw new Error('That link expands to more than 64 KB, so it was not opened.');
    let text;
    try { text = new root.TextDecoder('utf-8', { fatal: true }).decode(bytes); JSON.parse(text); } catch (e) { throw new Error(DAMAGED); }
    return parseCourse(text);
  }

  function linkBase({ protocol, host, hostname, pathname }) {
    const msg = 'This link works only on this computer. Send the file instead.';
    let warning = null;
    if (protocol === 'file:') warning = { kind: 'file', message: msg };
    else if (['localhost', '127.0.0.1', '[::1]'].includes(hostname)) warning = { kind: 'localhost', message: msg };
    else if (pathname.includes('/pr-preview/')) warning = { kind: 'preview', message: 'This preview link stops working when its pull request closes. Send the file instead.' };
    return { base: protocol + '//' + host + pathname, warning };
  }

  root.Courses = { FORMAT, VERSION, LIMITS, LINK_WARN, NOT_AVAILABLE, parseCourse, unitsOf, resolveCourse, flatSteps, progress, atHash, encodeLink, decodeLink, linkBase };
})(typeof window !== 'undefined' ? window : globalThis);

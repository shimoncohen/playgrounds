// Measures how long the Team courses page and the Trophy Room take to first render for the same quest saves, over
// file://. Informational: no timing fails it. Not a *.test.mjs on purpose. Run: node tests/courses/measure-render.mjs
// Set PW_CHROMIUM to use a specific Chromium binary instead of Playwright's own.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROOT_URL = pathToFileURL(ROOT).href;
const PAGES = {
  courses: pathToFileURL(path.join(ROOT, 'courses/index.html')).href,
  trophy: pathToFileURL(path.join(ROOT, 'trophy-room/index.html')).href,
};
const NAMES = { courses: 'course page', trophy: 'Trophy Room' };
const WARMUPS = 1, RUNS = 7;
// Keep the machine's home path out of the output.
const rel = s => String(s).split(ROOT_URL).join('<repo>');

// Copied from tests/smoke.mjs (EXAMPLE_COURSE and seedSaves), which exports nothing: keep in step by hand. The smoke
// tests' TROPHY_SEED is not used because this course names no Python or Trigonometry quest.
const EXAMPLE_COURSE = {
  format: 'playgrounds-course',
  version: 1,
  id: 'new-teammate',
  title: 'New teammate path',
  note: 'Start here.',
  steps: [
    { quest: 'shell-quest', chapters: '1-8' },
    { quest: 'ds-quest', chapters: '1', missions: '1-4' },
    { quest: 'ds-quest', chapters: '2', missions: '2' },
    { quest: 'ds-quest', chapters: '3', missions: '1' },
    { quest: 'ds-quest', chapters: '3', missions: '3' },
    { quest: 'ds-quest', chapters: '4', missions: '1-2' },
    { quest: 'script-quest' },
    { quest: 'typescript-quest' },
  ],
};
const seed = course => {
  const shell = {};
  [8, 7, 7, 7, 7, 7, 9, 7].forEach((n, ch) => { for (let m = 0; m < n; m++) shell[ch + '.' + m] = true; });
  const done = o => JSON.stringify({ done: o });
  localStorage.setItem('shell-quest-v1', done(shell));
  localStorage.setItem('ds-quest-v1', done({ '0.0': true, '0.1': true, '0.4': true, '1.1': true, '2.0': true }));
  localStorage.setItem('script-quest-v1', done({ '0-0': true, '0-1': true, '0.2': true }));
  localStorage.setItem('playgrounds-courses-v1', JSON.stringify({ v: 1, courses: [course] }));
};

// Runs before any page script. `render` is taken in the observer callback that follows the page's own app.js task;
// `painted` after the next animation frame and a timer inside it. Both are ms from navigation start.
const probe = name => {
  const ready = {
    courses: () => document.querySelector('#view ol.steps li') && document.querySelector('#list li'),
    trophy: () => document.querySelector('#room section'),
  }[name];
  const mo = new MutationObserver(() => {
    if (!ready()) return;
    mo.disconnect();
    window.__render = performance.now();
    requestAnimationFrame(() => setTimeout(() => { window.__painted = performance.now(); }, 0));
  });
  mo.observe(document, { childList: true, subtree: true });
};

function check(cond, msg) { if (!cond) throw new Error('FAIL: ' + msg); }
const med = a => [...a].sort((x, y) => x - y)[(a.length - 1) >> 1];
const f1 = n => n.toFixed(1);

let browser;
try {
  browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
} catch (e) {
  console.error('Could not launch Chromium (set PW_CHROMIUM to a Chromium binary): ' + rel(e.message.split('\n')[0]).split(os.homedir()).join('~'));
  process.exit(1);
}

async function once(name) {
  const ctx = await browser.newContext();
  try {
    await ctx.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, r => r.abort());
    await ctx.addInitScript(seed, EXAMPLE_COURSE);
    await ctx.addInitScript(probe, name);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(rel(e.message)));
    await page.goto(PAGES[name]);
    try {
      await page.waitForFunction(() => window.__render !== undefined && window.__painted !== undefined, null, { timeout: 10000 });
    } catch (e) {
      throw new Error(`FAIL: ${NAMES[name]} did not render within 10 s${errors.length ? '; page errors: ' + errors.join('; ') : ''}`);
    }
    const t = await page.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0];
      return { render: window.__render, painted: window.__painted, responseEnd: n.responseEnd, dcl: n.domContentLoadedEventStart };
    });
    check(errors.length === 0, `${NAMES[name]} had page errors: ${errors.join('; ')}`);
    if (name === 'courses') {
      check((await page.textContent('#view .overall')).trim() === '65 of 348 missions done', 'course page did not show "65 of 348 missions done"');
      check(await page.locator('#view ol.steps > li').count() === 8, 'course page did not show 8 steps');
      check(await page.locator('#list li').count() === 1, 'course page did not list 1 course');
    } else {
      const started = await page.$$eval('#room ul.quests li.row', l => l.filter(li => !/Not started/.test(li.textContent)).length);
      check(started === 3, `Trophy Room showed ${started} started quests, expected 3`);
    }
    check(Number.isFinite(t.render) && Number.isFinite(t.painted), `${NAMES[name]} timings are not numbers`);
    check(t.render > 0 && t.painted >= t.render, `${NAMES[name]} timings out of order: render ${t.render}, painted ${t.painted}`);
    return t;
  } finally {
    await ctx.close();
  }
}

try {
  console.log(`Browser: Chromium ${browser.version()}`);
  console.log(`Seed (fixed data, no random input): course ${EXAMPLE_COURSE.id} "${EXAMPLE_COURSE.title}", ${EXAMPLE_COURSE.steps.length} steps`);
  console.log('Quest saves: shell-quest 59 keys 0.0-7.6; ds-quest 5 keys 0.0, 0.1, 0.4, 1.1, 2.0; script-quest 3 keys 0-0, 0-1, 0.2 (wrong separator)');
  console.log('Expected on the course page: 65 of 348 missions done; Trophy Room: 3 started quests');
  console.log(`Runs per page: ${WARMUPS} discarded warm-up, ${RUNS} measured, interleaved`);

  const order = Object.keys(PAGES);
  for (let i = 0; i < WARMUPS; i++) for (const n of order) await once(n);
  const res = { courses: [], trophy: [] };
  for (let i = 1; i <= RUNS; i++) {
    for (const n of order) {
      const t = await once(n);
      res[n].push(t);
      console.log(`${n} run ${i}: render ${f1(t.render)} ms, painted ${f1(t.painted)} ms (responseEnd ${f1(t.responseEnd)} ms, DOMContentLoaded start ${f1(t.dcl)} ms)`);
    }
  }

  const stat = (n, k) => { const v = res[n].map(t => t[k]); return { med: med(v), min: Math.min(...v), max: Math.max(...v) }; };
  const ratio = stat('courses', 'render').med / stat('trophy', 'render').med;
  console.log(`\nRender median, course page / Trophy Room: ${ratio.toFixed(2)}`);
  console.log('\n| Page | Runs | Render median (ms) | Render min–max | Painted median (ms) | Painted min–max |\n| --- | --- | --- | --- | --- | --- |');
  for (const n of order) {
    const r = stat(n, 'render'), p = stat(n, 'painted');
    console.log(`| ${NAMES[n]} | ${RUNS} | ${f1(r.med)} | ${f1(r.min)}–${f1(r.max)} | ${f1(p.med)} | ${f1(p.min)}–${f1(p.max)} |`);
  }
} catch (e) {
  console.error(rel('Script failed: ' + e.message));
  process.exitCode = 1;
} finally {
  await browser.close();
}

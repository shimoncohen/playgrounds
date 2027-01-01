// Measures what file:// pages can do in Playwright's Chromium: shared localStorage, a quest save read across pages,
// and history.replaceState with a changed hash. Not a *.test.mjs on purpose. Run: node tests/courses/measure-file.mjs
// Set PW_CHROMIUM to use a specific Chromium binary instead of Playwright's own.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROOT_URL = pathToFileURL(ROOT).href;
const TROPHY = pathToFileURL(path.join(ROOT, 'trophy-room/index.html')).href;
const DS = pathToFileURL(path.join(ROOT, 'programming/ds-quest/index.html')).href;
const SEED = { done: { '0.0': true, '0.1': true, '2.0': true } };
const yn = b => (b ? 'yes' : 'no');
// Keep the machine's home path out of the output.
const rel = u => u.startsWith(ROOT_URL) ? '<repo>' + u.slice(ROOT_URL.length) : u;

async function until(fn, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await new Promise(r => setTimeout(r, 100)); }
  return false;
}

let browser;
try {
  browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
} catch (e) {
  console.error('Could not launch Chromium (set PW_CHROMIUM to a Chromium binary): ' + e.message.split('\n')[0]);
  process.exit(1);
}

async function context() {
  const ctx = await browser.newContext();
  await ctx.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, r => r.abort());
  return ctx;
}
const lsGet = (page, k) => page.evaluate(k => { try { return { v: localStorage.getItem(k) }; } catch (e) { return { err: e.name }; } }, k);
const lsSet = (page, k, v) => page.evaluate(([k, v]) => { try { localStorage.setItem(k, v); return null; } catch (e) { return e.name; } }, [k, v]);

const rows = [];
try {
  console.log(`Browser: Chromium ${browser.version()}`);

  // Probe 1
  let shared1, shared2;
  {
    const ctx = await context();
    const a = await ctx.newPage(), b = await ctx.newPage();
    await a.goto(TROPHY); await b.goto(DS);
    console.log(`Origin of trophy-room page: ${await a.evaluate(() => location.origin)}`);
    console.log(`Origin of ds-quest page: ${await b.evaluate(() => location.origin)}`);
    const w1 = await lsSet(a, 'probe-a', 'from-trophy');
    const r1 = await lsGet(b, 'probe-a');
    const w2 = await lsSet(b, 'probe-b', 'from-ds');
    const r2 = await lsGet(a, 'probe-b');
    console.log(`trophy -> ds: write ${w1 || 'ok'}, read ${r1.err || JSON.stringify(r1.v)}`);
    console.log(`ds -> trophy: write ${w2 || 'ok'}, read ${r2.err || JSON.stringify(r2.v)}`);
    shared1 = r1.v === 'from-trophy'; shared2 = r2.v === 'from-ds';
    rows.push(['Pages from two folders share localStorage', `${yn(shared1 && shared2)} (trophy to ds: ${yn(shared1)}, ds to trophy: ${yn(shared2)})`]);
    await ctx.close();
  }

  // Probe 2: the DS page's boot save lands ~200 ms after load and would overwrite an earlier seed, so wait for it.
  {
    const ctx = await context();
    const ds = await ctx.newPage();
    await ds.goto(DS);
    const landed = await until(async () => (await lsGet(ds, 'ds-quest-v1')).v != null);
    if (!landed) {
      console.log('boot save did not land within 5000 ms: not measurable');
      rows.push(['Quest save written on one page is readable on the other', 'not measurable (boot save did not land)']);
    } else {
      console.log('boot save landed');
      await lsSet(ds, 'ds-quest-v1', JSON.stringify(SEED));
      const tr = await ctx.newPage();
      await tr.goto(TROPHY);
      const out = await tr.evaluate(() => {
        const q = Catalog.QUESTS.find(x => x.key === 'ds-quest-v1');
        const save = Trophies.readSave(localStorage, q);
        return { raw: localStorage.getItem('ds-quest-v1'), done: save && save.done, missionsDone: Trophies.questStats(q, save).missionsDone };
      });
      const keys = Object.keys(out.done || {}).sort();
      const equals = JSON.stringify(keys) === JSON.stringify(Object.keys(SEED.done).sort()) && out.missionsDone === 3;
      const again = (await lsGet(ds, 'ds-quest-v1')).v;
      const still = again === JSON.stringify(SEED);
      console.log(`raw string read on trophy-room page: ${out.raw}`);
      console.log(`done keys: ${keys.join(', ')}; missionsDone: ${out.missionsDone}`);
      console.log(`equals seed: ${yn(equals)}`);
      console.log(`still equals seed (re-read on ds page): ${yn(still)}${still ? '' : ' (now ' + again + ')'}`);
      rows.push(['Quest save written on one page is readable on the other', `${yn(equals)} (equals seed: ${yn(equals)}, still equals seed: ${yn(still)})`]);
    }
    await ctx.close();
  }

  // Probe 3
  {
    const ctx = await context();
    const page = await ctx.newPage();
    await page.goto(DS);
    const snap = async fn => page.evaluate(fn => {
      let threw = null;
      try { (0, eval)(fn); } catch (e) { threw = e.name + ': ' + e.message; }
      return { threw, hash: location.hash, href: location.href };
    }, fn);
    const show = (label, r) => console.log(`${label}: threw ${r.threw || 'no'}; hash ${JSON.stringify(r.hash)}; href ${rel(r.href)}`);
    const set = await snap("history.replaceState(null, '', location.pathname + location.search + '#at=2.1')");
    show('replaceState to #at=2.1', set);
    const drop = await snap("history.replaceState(null, '', location.pathname + location.search)");
    show('replaceState dropping the hash', drop);
    await page.evaluate(() => history.replaceState(null, '', location.pathname + location.search + '#at=2.1'));
    await page.reload();
    const after = await page.evaluate(() => location.hash);
    console.log(`hash seen after reload with #at=2.1 set: ${JSON.stringify(after)}`);
    const works = !set.threw && set.hash === '#at=2.1' && !drop.threw && drop.hash === '';
    rows.push(['history.replaceState with a changed hash works', `${yn(works)} (set: ${set.threw ? 'threw' : 'hash ' + set.hash}, dropped: ${drop.threw ? 'threw' : 'hash ' + JSON.stringify(drop.hash)}, after reload: ${JSON.stringify(after)})`]);
    await ctx.close();
  }

  console.log('\n| Question | Chromium |\n| --- | --- |');
  for (const [q, a] of rows) console.log(`| ${q} | ${a} |`);
} catch (e) {
  console.error('Script failed: ' + e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}

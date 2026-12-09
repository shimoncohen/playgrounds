// PostGIS Quest course rules: tables paired with JOIN, code in prose (rule 10) and teach before use (rule 12). Own action
// only (rule 5) is in own-action.test.mjs.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

const PQ = load();
const flat = [];
PQ.CH.forEach((c, ci) => c.missions.forEach((m, mi) => flat.push({ m, ci, mi })));

// Two tables are paired with JOIN ... ON, never a comma: a comma join gets the JOIN tip, even when its rows are right.
describe('a comma join never completes a mission', () => {
  const tries = [[3, 1, "SELECT w.name FROM wells w, zones z WHERE z.name = 'Whispering Woods' AND ST_Contains(z.geom, w.geom);"],
    [4, 3, "SELECT w.name FROM wells w, places p WHERE p.name = 'Lighthouse' ORDER BY w.geom <-> p.geom LIMIT 3;"],
    [5, 0, 'SELECT t.name, z.name FROM trails t, zones z WHERE ST_Intersects(t.geom, z.geom);']];
  for (const [ci, mi, s] of tries) it(`${ci}.${mi}`, () => {
    const m = PQ.CH[ci].missions[mi];
    assert.equal(PQ.reference(s).rows.length, PQ.reference(m.answer).rows.length, 'the comma query gives the same rows');
    assert.match(String(PQ.runMission(m, s)), /JOIN \.\.\. ON/);
  });
  const comma = sql => PQ.shape(PQ.run(PQ.freshDb(), sql).stmts).has.has('comma');
  it('the shape sees every way to write a comma join', () => {
    for (const s of ['SELECT 1 FROM wells, zones;', 'SELECT 1 FROM wells AS w, zones z;', 'WITH c AS (SELECT geom FROM places) SELECT 1 FROM c, wells w;',
      'SELECT 1 FROM wells w JOIN zones z ON ST_Contains(z.geom, w.geom), trails t;']) assert.ok(comma(s), s);
    assert.ok(!comma('SELECT 1 FROM wells w JOIN zones z ON ST_Contains(z.geom, w.geom);'));
  });
  it('every answer pairs tables without a comma', () => {
    for (const { m, ci, mi } of flat) assert.ok(!comma(m.answer), `${ci}.${mi}`);
  });
});

// A check finds a column by what it holds, not by its name: the alias the course teaches must not fail a mission.
it('the WITH mission accepts count(*) AS n', () => {
  assert.equal(PQ.runMission(PQ.CH[6].missions[1], 'WITH c AS (SELECT ST_ClusterKMeans(geom, 3) OVER () AS cid FROM stones) SELECT cid, count(*) AS n FROM c GROUP BY cid;'), true);
});

// Code in prose: PostGIS functions and SQL keywords in learner text are <code>.
const prose = h => String(h).replace(/<code>.*?<\/code>|<kbd>.*?<\/kbd>/gs, '§').replace(/<[^>]+>/g, ' ');
const RULES = [
  ['function', /\bST_[A-Za-z]+/],
  ['keyword', /\b(?:SELECT|FROM|WHERE|GROUP BY|ORDER BY|LIMIT|LEFT JOIN|JOIN|WITH|OVER|DESC|IS NULL|IS NOT NULL)\b/],
  ['call', /\b(?:count|round)\(/],
  ['cast', /::numeric/],
];
const bare = t => RULES.flatMap(([what, re]) => { const p = prose(t), m = re.exec(p); return m ? [`${what} "${m[0]}" in …${p.slice(Math.max(0, m.index - 30), m.index + 30)}…`] : []; });
describe('learner text keeps functions and keywords in <code>', () => {
  it('the rule bites', () => {
    assert.equal(bare('use ST_Contains here').length, 1);
    assert.equal(bare('use <code>ST_Contains</code> here').length, 0);
    assert.equal(bare('sort with ORDER BY').length, 1);
  });
  PQ.CH.forEach((ch, ci) => {
    it(`chapter ${ci + 1} intro and story`, () => assert.deepEqual([ch.intro, ch.story].flatMap(bare), []));
    ch.missions.forEach((m, mi) => it(`${ci}.${mi} ${m.title}`, () => assert.deepEqual([m.goal, m.explain, m.hint, m.note, ...m.how].filter(Boolean).flatMap(bare), [])));
  });
  it('field guide text', () => assert.deepEqual([...PQ.GUIDE].flatMap(g => bare(g.what)), []));
});

// Teach before use: no mission card uses a term before the mission that teaches it (its own card may).
const plain = t => String(t).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const card = m => plain([m.title, m.goal, m.hint, m.explain, m.note, ...m.how, ...m.anat.map(a => a[0] + ' ' + (a[2] || ''))].filter(Boolean).join('\n'));
const FIRST = {
  'ORDER BY': [/ORDER BY/, 0, 3], DESC: [/\bDESC\b/, 0, 4], LIMIT: [/\bLIMIT\b/, 0, 4], 'count(*)': [/count\(/, 0, 5],
  geometry: [/\bgeometr/i, 1, 0], ST_AsText: [/ST_AsText/, 1, 1], WKT: [/\bWKT\b/, 1, 1], longitude: [/longitude/i, 1, 2], AS: [/\bAS\b/, 1, 2],
  SRID: [/\bSRID\b/, 1, 3], 4326: [/4326/, 1, 3], ST_MakePoint: [/ST_MakePoint/, 1, 4], ST_SetSRID: [/ST_SetSRID/, 1, 4], ST_GeomFromText: [/ST_GeomFromText/, 1, 5],
  LINESTRING: [/LINESTRING/, 2, 0], ST_Length: [/ST_Length/, 2, 1], POLYGON: [/POLYGON/, 2, 2], ring: [/\bring\b/i, 2, 2],
  ST_Area: [/ST_Area/, 2, 3], round: [/round\(/, 2, 3], numeric: [/numeric/, 2, 3], ST_Centroid: [/ST_Centroid/, 2, 4], ST_GeometryType: [/ST_GeometryType/, 2, 5],
  AND: [/\bAND\b/, 3, 4], ST_Contains: [/ST_Contains/, 3, 0], JOIN: [/\bJOIN\b/, 3, 0], ST_Within: [/ST_Within/, 3, 2], ST_Intersects: [/ST_Intersects/, 3, 3],
  NOT: [/\bNOT\b/, 3, 4], interior: [/\binterior\b/i, 3, 4], ST_Touches: [/ST_Touches/, 3, 5], '<>': [/<>/, 3, 6],
  subquery: [/subquery/i, 4, 0], ST_Distance: [/ST_Distance\b/, 4, 0], ST_DistanceSphere: [/ST_DistanceSphere/, 4, 1], 'nearest neighbour': [/nearest neighbour/i, 4, 2],
  '<->': [/<->/, 4, 3], 'spatial index': [/spatial index/i, 4, 3], ST_DWithin: [/ST_DWithin/, 4, 4], ST_Buffer: [/ST_Buffer/, 4, 5],
  'spatial join': [/spatial join/i, 5, 0], 'GROUP BY': [/GROUP BY/, 5, 1], 'LEFT JOIN': [/LEFT JOIN/, 5, 2], NULL: [/\bNULL\b/, 5, 2],
  ST_Collect: [/ST_Collect/, 5, 3], MultiPoint: [/multipoint/i, 5, 3], ST_ConvexHull: [/ST_ConvexHull/, 5, 4],
  OVER: [/\bOVER\b/, 6, 0], 'window function': [/window function/i, 6, 0], ST_ClusterKMeans: [/ST_ClusterKMeans/, 6, 0], cluster: [/\bcluster/i, 6, 0],
  WITH: [/\bWITH\b/, 6, 1], ST_ClusterDBSCAN: [/ST_ClusterDBSCAN|DBSCAN/, 6, 2], 'IS NULL': [/IS NULL/, 6, 3],
};
describe('teach before use', () => {
  for (const [term, [re, ci, mi]] of Object.entries(FIRST)) it(term, () => {
    assert.ok(re.test(card(PQ.CH[ci].missions[mi])), `${term} is not on the card of ${ci}.${mi} that should teach it`);
    const early = flat.filter(x => x.ci < ci || (x.ci === ci && x.mi < mi)).filter(x => re.test(card(x.m)));
    assert.deepEqual(early.map(x => `${x.ci}.${x.mi}`), [], `${term} is used before ${ci}.${mi}`);
  });
  it('quick-fire and guide entries only ask about their own chapter or earlier', () => {
    for (const [term, [re, ci]] of Object.entries(FIRST)) {
      for (const q of PQ.QF) if (q.ch < ci) assert.ok(!re.test(plain([q.c, q.a, ...q.w, q.why].join(' '))), `quick-fire of chapter ${q.ch} uses ${term}: ${q.c}`);
      for (const g of PQ.GUIDE) if (g.ch < ci) assert.ok(!re.test(plain(g.what + ' ' + g.ex.map(e => e.join(' ')).join(' '))), `guide entry ${g.c} uses ${term}`);
    }
  });
});

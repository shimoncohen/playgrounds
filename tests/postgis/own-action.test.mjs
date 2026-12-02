// PostGIS Quest own action only (AGENTS.md rule 5): a check reads only the query just run, never what earlier runs did.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './harness.mjs';

const PQ = load();
const flat = [];
PQ.CH.forEach((c, ci) => c.missions.forEach((m, mi) => flat.push({ m, ci, mi })));

// These plain queries teach none of the missions on their own.
const UNRELATED = ['SELECT * FROM places;', 'SELECT 1;', 'SELECT count(*) FROM stones;', 'SELECT name, geom FROM zones;', 'SELECT * FROM wells;'];
describe('an unrelated query never completes a mission', () => {
  for (const { m, ci, mi } of flat) it(`${ci}.${mi} ${m.title}`, () => {
    for (const s of UNRELATED.filter(s => s !== m.answer)) assert.notEqual(PQ.runMission(m, s), true, s);
  });
});
describe('every check depends only on its own run', () => {
  it('a session that passed and then ran something else is judged on the new run', () => {
    const m = PQ.CH[0].missions[0], s = PQ.session(m);
    s.run(m.answer); assert.equal(s.check(), true);
    s.run('SELECT 1;'); assert.notEqual(s.check(), true);
  });
});

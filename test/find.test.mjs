import test from 'node:test';
import assert from 'node:assert/strict';
import { warnings, sets, setHistory, combos } from '../lib/find.mjs';

const kinds = ['airfryer', 'coffee', 'grill'].map((key) => ({ key, name: key, questions: [`best-${key}`] }));
const P = (id, kind, w) => ({ id, slug: id, kind, w });
const known = [P('a1', 'airfryer', 1500), P('c1', 'coffee', 1500), P('g1', 'grill', 1500), P('g2', 'grill', 400)];
const answer = (ai, slugs, text = '') => ({ ai, text, entities: slugs.map((slug, i) => ({ slug, name: slug, rank: i + 1 })) });
const week = { week: '2026-01-04', questions: [
  { slug: 'best-airfryer', answers: [answer('X', ['없는제품', 'a1']), answer('Y', ['없는제품'])] },
  { slug: 'best-coffee', answers: [answer('X', ['c1'], '멀티탭 말고 벽 콘센트에'), answer('Y', ['c1'], '1,500W입니다')] },
  { slug: 'best-grill', answers: [answer('X', ['g1', 'g2']), answer('Y', ['g2'])] },
] };
const bySlug = new Map(known.map((p) => [p.slug, p]));

test('AI마다 소비전력을 아는 제품 중 먼저 부른 것을 고른다', () => {
  const [x, y] = sets(week, kinds, bySlug);
  assert.deepEqual(x.items.map((p) => p.id), ['a1', 'c1', 'g1']); assert.equal(x.full, true); assert.equal(x.j.level, 'silent');
  assert.deepEqual(y.items.map((p) => p.id), ['c1', 'g2']); assert.equal(y.full, false); // 아는 에어프라이어가 없으면 비워 둔다
});
test('세 가지가 다 있는 경우만 센다', () => assert.deepEqual(setHistory([week, week], kinds, bySlug), { n: 2, over: 2, silent: 2 }));
test('멀티탭과 W를 말한 답을 센다', () => {
  const c = warnings([week], kinds, known).find((k) => k.key === 'coffee');
  assert.equal(c.n, 2); assert.equal(c.warned, 1); assert.equal(c.watt, 1); assert.equal(c.mid, 1500);
});
test('조합은 종류가 서로 다른 셋만 센다', () => assert.deepEqual(combos(known), { n: 2, ok: 1, silent: 1, maybe: 0, trip: 0 }));

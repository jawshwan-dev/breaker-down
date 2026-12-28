import test from 'node:test';
import assert from 'node:assert/strict';
import { STRIPS, judge, turns, room, words, NO_TRIP, TRIP } from '../lib/core.mjs';
import { watts, SAFETY } from '../lib/watts.mjs';
const W = (...ws) => ws.map((w, i) => ({ id: String(i), w }));
test('규격 경계', () => { assert.equal(NO_TRIP.toFixed(1), '22.6'); assert.equal(TRIP.toFixed(1), '29.0'); });
test('16A 멀티탭의 단계', () => {
  const b = STRIPS.b;
  assert.equal(judge(b, []).level, 'empty');
  assert.equal(judge(b, W(1300, 1500)).level, 'ok');           // 12.7A
  assert.equal(judge(b, W(1500, 1500)).level, 'tight');        // 13.6A
  assert.equal(judge(b, W(3520)).level, 'tight');              // 딱 16A
  assert.equal(judge(b, W(1300, 1500, 1500)).level, 'silent'); // 19.5A
  assert.equal(judge(b, W(4972)).level, 'silent');             // 22.6A
  assert.equal(judge(b, W(4973)).level, 'maybe');
  assert.equal(judge(b, W(6380)).level, 'trip');               // 29A
});
test('10A 멀티탭은 두 개로도 넘친다', () => assert.equal(judge(STRIPS.c, W(1300, 1500)).level, 'silent'));
test('벽으로 옮겨도 차단기 몫은 그대로', () => {
  const j = judge(STRIPS.b, W(1300, 1500), W(1800));
  assert.equal(j.over, false); assert.equal(j.level, 'wall');
  assert.equal(judge(STRIPS.b, W(1300, 1500), W(4000)).level, 'trip');
});
test('켜는 순서는 80%를 넘지 않는다', () => {
  const t = turns(STRIPS.b, [...W(1300, 1500, 1500, 2000), { id: 'm', w: 300, always: true }]);
  assert.equal(t.base.length, 1);
  for (const g of t.groups) assert.ok(g.reduce((n, x) => n + x.w, 300) <= 2816);
  assert.equal(t.groups.flat().length + t.wall.length, 4);
  assert.equal(turns(STRIPS.c, W(2000)).wall.length, 1);
});
test('남은 자리', () => { assert.equal(room(STRIPS.b, W(1300)), 1516); assert.equal(room(STRIPS.b, W(5000)), 0); });
test('모든 단계에 문구가 있다', () => { for (const level of ['empty', 'ok', 'tight', 'wall', 'silent', 'maybe', 'trip']) assert.ok(words(STRIPS.a, { level, strip: 1, total: 1 }).head); });
test('W 찾기는 모델명과 가격을 W로 읽지 않는다', () => {
  assert.deepEqual(watts('CRH-TWS0610W, 28만 9천 원, B243W32').length, 0);
  assert.deepEqual(watts('소비전력은 1,700W이고').map((x) => x.w), [1700]);
  assert.deepEqual(watts('총출력 3.4kW이며 1300와트').map((x) => x.w), [3400, 1300]);
  assert.deepEqual(watts('KNG-W660NK').length, 0);
  assert.ok(SAFETY.test('일반 멀티탭보다는')); assert.ok(!SAFETY.test('자동 전원 차단 기능'));
  assert.ok(!SAFETY.test('연속 추출 시 과부하가 걸리지 않고')); assert.ok(!SAFETY.test('자가 진단, 온도 보호, 누전 방지')); assert.ok(SAFETY.test('벽 콘센트에 직접 연결'));
});

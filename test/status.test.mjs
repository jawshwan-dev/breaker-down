// 느림, 오류, 빈 결과, API 실패, 지난 자료가 화면 문구로 나오는지 확인한다.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { search: '' };
globalThis.document = { createElement: () => ({}) };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
const { checkWeek } = await import('../static/status.js');
const recent = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
const box = () => ({ dataset: {}, textContent: '', buttons: [], append(b) { this.buttons.push(b.textContent); } });
const run = async (reply, week = recent) => { globalThis.fetch = reply; const b = box(); await checkWeek(b, { week, base: '/' }); return b; };
const ok = (body) => async () => ({ ok: true, json: async () => body });

test('최신이면 측정 주와 개수를 알린다', async () => { const b = await run(ok({ ok: true, week: recent, count: 82 })); assert.equal(b.dataset.state, 'ok'); assert.match(b.textContent, /82개/); });
test('서버 오류는 이유와 다시 확인 단추를 보여 준다', async () => { const b = await run(async () => ({ ok: false, status: 503 })); assert.equal(b.dataset.state, 'error'); assert.match(b.textContent, /503/); assert.deepEqual(b.buttons, ['다시 확인']); });
test('연결이 끊겨도 알린다', async () => { const b = await run(async () => { throw new TypeError('fetch failed'); }); assert.equal(b.dataset.state, 'error'); });
test('빈 결과는 다른 방법을 안내한다', async () => { const b = await run(ok({ ok: true, week: recent, count: 0 })); assert.equal(b.dataset.state, 'empty'); assert.match(b.textContent, /직접 넣어/); });
test('GenRank.com API가 실패하면 이유를 알린다', async () => { const b = await run(ok({ ok: false, reason: 'API 응답이 너무 늦어서', week: recent, count: 82 })); assert.equal(b.dataset.state, 'api'); assert.match(b.textContent, /너무 늦어서/); });
test('새 주가 나오면 새 추천 보기를 보여 준다', async () => { const b = await run(ok({ ok: true, week: recent, count: 82 }), '2026-01-04'); assert.equal(b.dataset.state, 'new'); assert.deepEqual(b.buttons, ['새 추천 보기']); });
test('3초가 넘으면 늦어지고 있다고 알린다', async () => {
  mock.timers.enable({ apis: ['setTimeout'] }); let done;
  globalThis.fetch = () => new Promise((r) => { done = r; });
  const b = box(), p = checkWeek(b, { week: recent, base: '/' });
  assert.equal(b.dataset.state, 'loading'); mock.timers.tick(3000); assert.equal(b.dataset.state, 'slow');
  done({ ok: true, json: async () => ({ ok: true, week: recent, count: 82 }) }); await p; assert.equal(b.dataset.state, 'ok'); mock.timers.reset();
});

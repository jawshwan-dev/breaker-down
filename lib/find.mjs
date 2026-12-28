// 답변에서 찾은 것 세 가지. 첫 화면과 /found/가 이 결과를 그대로 보여 준다.
import { STRIPS, judge } from './core.mjs';
import { watts, SAFETY } from './watts.mjs';

// 1. 종류마다 전기 용량을 조심하라고 한 답이 몇 편인가
export function warnings(weeks, kinds, known) {
  return kinds.map((k) => {
    const as = weeks.flatMap((w) => w.questions.filter((q) => k.questions.includes(q.slug)).flatMap((q) => q.answers));
    const ws = known.filter((p) => p.kind === k.key).map((p) => p.w).sort((a, b) => a - b);
    return { key: k.key, name: k.name, category: k.category, n: as.length, warned: as.filter((a) => SAFETY.test(a.text)).length, watt: as.filter((a) => watts(a.text).length).length, mid: ws.length ? ws[Math.floor(ws.length / 2)] : null };
  });
}

// 2. AI 한 곳이 추천한 에어프라이어, 커피머신, 전기그릴을 16A 멀티탭에 같이 꽂으면
//    종류마다 그 AI가 가장 먼저 부른 제품 중 소비전력을 확인한 것을 고른다.
export const SET = ['airfryer', 'coffee', 'grill'];
export function sets(week, kinds, bySlug) {
  const ais = [...new Set(week.questions.flatMap((q) => q.answers.map((a) => a.ai)))];
  return ais.map((ai) => {
    const picks = SET.map((key) => {
      const k = kinds.find((x) => x.key === key); let best = null;
      for (const q of week.questions.filter((x) => k.questions.includes(x.slug))) for (const a of q.answers.filter((x) => x.ai === ai)) {
        const list = [...a.entities].sort((x, y) => (x.rank ?? 99) - (y.rank ?? 99));
        list.forEach((e, i) => { const p = bySlug.get(e.slug); if (p?.w && p.kind === key && (!best || i < best.at)) best = { at: i, p, q: q.slug }; });
      }
      return { key, name: k.name, ...best };
    });
    const items = picks.filter((x) => x.p).map((x) => x.p);
    return { ai, picks, items, full: items.length === SET.length, j: judge(STRIPS.b, items) };
  });
}
export function setHistory(weeks, kinds, bySlug) {
  const all = weeks.flatMap((w) => sets(w, kinds, bySlug)).filter((s) => s.full);
  return { n: all.length, over: all.filter((s) => s.j.over).length, silent: all.filter((s) => s.j.level === 'silent').length };
}

// 3. 소비전력을 확인한 추천 제품에서 종류가 다른 셋을 고르는 모든 조합
export function combos(known) {
  const c = { n: 0, ok: 0, silent: 0, maybe: 0, trip: 0 };
  for (let i = 0; i < known.length; i++) for (let j = i + 1; j < known.length; j++) for (let k = j + 1; k < known.length; k++) {
    if (new Set([known[i].kind, known[j].kind, known[k].kind]).size < 3) continue;
    const l = judge(STRIPS.b, [known[i], known[j], known[k]]).level;
    c.n++; c[l === 'tight' ? 'ok' : l]++;
  }
  return c;
}

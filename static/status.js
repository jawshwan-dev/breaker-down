// 자료를 받는 동안 생기는 일을 화면에 알린다: 확인 중, 느림, 실패, 빈 결과, 지난주 자료.
// 주소 끝에 ?test=slow, ?test=error, ?test=empty, ?test=api 를 붙이면 각 안내를 직접 볼 수 있다.
const TEST = new URLSearchParams(location.search).get('test');
const SLOW_MS = 3000, LIMIT_MS = 12000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function request(url, onSlow) {
  const slow = setTimeout(onSlow, SLOW_MS);
  try {
    if (TEST === 'slow') await wait(6000);
    if (TEST === 'error') throw new TypeError('test');
    const res = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(LIMIT_MS) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (TEST === 'empty') return Array.isArray(data) ? [] : { ...data, count: 0 };
    if (TEST === 'api' && !Array.isArray(data)) return { ...data, ok: false, reason: 'API 응답이 너무 늦어서' };
    return data;
  } finally { clearTimeout(slow); }
}

export function why(e) {
  if (!navigator.onLine) return '인터넷이 끊겨 있습니다.';
  if (e.name === 'TimeoutError') return '12초를 기다렸지만 답이 오지 않았습니다.';
  if (/HTTP/.test(e.message)) return `서버가 오류(${e.message.slice(5)})를 돌려줬습니다.`;
  return '연결되지 않았습니다.';
}

const day = (w) => { const [, m, d] = w.split('-').map(Number); return `${m}월 ${d}일`; };

// 화면에 있는 추천(page.week)이 최신인지 확인하고 결과를 한 줄로 알린다.
export async function checkWeek(box, page) {
  const say = (state, text, button) => {
    box.dataset.state = state; box.textContent = text;
    if (button) { const b = document.createElement('button'); b.type = 'button'; b.textContent = button.text; b.onclick = button.run; box.append(b); }
  };
  const again = { text: '다시 확인', run: () => checkWeek(box, page) };
  const kept = `${day(page.week)} 주 추천은 그대로 쓸 수 있습니다.`;
  say('loading', '새 추천이 나왔는지 확인하는 중입니다.');
  try {
    const s = await request(`${page.base}status.json`, () => say('slow', `확인이 늦어지고 있습니다. ${kept}`));
    if (!s.count) return say('empty', '이번 주 추천이 비어 있습니다. 아래에서 라벨의 W를 직접 넣어 꽂아 볼 수 있습니다.', again);
    if (s.week > page.week) return say('new', `${day(s.week)} 주 추천이 새로 나왔습니다.`, { text: '새 추천 보기', run: () => location.reload() });
    if (!s.ok) return say('api', `GenRank.com ${s.reason} 새 추천을 받지 못했습니다. ${kept}`, again);
    if (Date.now() - new Date(s.week) > 12 * 864e5) return say('old', `새 측정이 아직 나오지 않았습니다. 가장 최근인 ${day(s.week)} 주 추천입니다.`, again);
    say('ok', `${day(s.week)} 주에 측정한 최신 추천입니다. 제품 ${s.count}개.`);
  } catch (e) { say('error', `새 추천을 확인하지 못했습니다. ${why(e)} ${kept}`, again); }
}

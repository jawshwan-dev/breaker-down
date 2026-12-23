// 멀티탭과 차단기 계산. 화면과 정적 페이지가 같은 함수를 쓴다.
export const VOLT = 220;
export const BREAKER = 20;            // 전열 분기 차단기 정격(한국화재보험협회)
export const NO_TRIP = BREAKER * 1.13; // IEC 60898-1: 이만큼은 1시간 안에 안 끊어도 된다
export const TRIP = BREAKER * 1.45;    // IEC 60898-1: 이만큼이면 1시간 안에 끊어야 한다
export const MARGIN = 0.8;             // 정격의 80%까지만 쓰자는 여유
export const STRIPS = {
  a: { key: 'a', amp: 16, holes: 4, cutoff: true, name: '16A, 차단 버튼 있음' },
  b: { key: 'b', amp: 16, holes: 4, cutoff: false, name: '16A, 차단 버튼 없음' },
  c: { key: 'c', amp: 10, holes: 3, cutoff: false, name: '10A, 가는 전선' },
};
const sum = (xs) => xs.reduce((n, x) => n + x.w, 0);
export const amps = (w) => w / VOLT;
export const fmtA = (a) => (Math.round(a * 10) / 10).toFixed(1);
export const fmtW = (w) => Math.round(w).toLocaleString('en-US');
export const room = (strip, items) => Math.max(0, Math.floor(strip.amp * MARGIN * VOLT) - sum(items));

export function judge(strip, onStrip, onWall = []) {
  const s = amps(sum(onStrip)), total = s + amps(sum(onWall)), eps = 1e-9;
  const over = s > strip.amp + eps;
  let level;
  if (total >= TRIP - eps) level = 'trip';
  else if (total > NO_TRIP + eps) level = 'maybe';
  else if (over) level = 'silent';
  else if (total > BREAKER + eps) level = 'wall';
  else if (s > strip.amp * MARGIN + eps) level = 'tight';
  else level = onStrip.length + onWall.length ? 'ok' : 'empty';
  return { level, strip: s, total, over, stripW: sum(onStrip), totalW: sum(onStrip) + sum(onWall) };
}

export function words(strip, j) {
  const A = fmtA(j.strip), T = fmtA(j.total), R = strip.amp;
  const where = j.over ? `멀티탭은 ${R}A짜리인데 ${A}A가 흐릅니다. ` : '';
  switch (j.level) {
    case 'empty': return { head: '빈 멀티탭입니다', body: '아래에서 지금 쓰는 가전과 사려는 가전을 꽂아 보세요.' };
    case 'ok': return { head: '아직 여유 있습니다', body: `멀티탭에 ${A}A. ${R}A의 80%인 ${fmtA(R * MARGIN)}A 안쪽입니다.` };
    case 'tight': return { head: '더는 꽂지 마세요', body: `멀티탭에 ${A}A. ${R}A를 넘지는 않지만 오래 켜 두기에는 여유가 없습니다.` };
    case 'wall': return { head: '벽 속 전선이 꽉 찼습니다', body: `멀티탭은 괜찮지만 같은 차단기에 모두 ${T}A가 걸립니다. ${fmtA(NO_TRIP)}A까지는 차단기가 한 시간을 버텨도 됩니다.` };
    case 'silent': return { head: '넘쳤는데, 차단기는 안 내려갑니다', body: where + (strip.cutoff ? '멀티탭의 차단 버튼이 끊어 주기를 기다려야 합니다. 집 차단기는 20A라 움직이지 않습니다.' : '집 차단기는 20A라 움직이지 않고, 이 멀티탭에는 끊어 줄 장치가 없습니다. 전선만 뜨거워집니다.') };
    case 'maybe': return { head: '내려갈 수도, 버틸 수도 있습니다', body: `${where}${j.total > j.strip ? `차단기에는 벽 콘센트 몫까지 ${T}A가 걸립니다. ` : ''}규격상 ${fmtA(NO_TRIP)}A와 ${fmtA(TRIP)}A 사이에서는 차단기가 언제 내려갈지 정해져 있지 않습니다.` };
    case 'trip': return { head: '차단기 내려감', body: `${where}${j.total > j.strip ? `차단기에는 벽 콘센트 몫까지 ${T}A가 걸립니다. ` : ''}차단기는 ${fmtA(TRIP)}A부터 한 시간 안에 반드시 내려가야 합니다. 많이 넘칠수록 빨리 내려갑니다.` };
  }
}

// 계속 켜 두는 것을 뺀 자리에, 센 것부터 채워 같이 켜도 되는 묶음을 만든다.
export function turns(strip, items) {
  const limit = strip.amp * MARGIN * VOLT;
  const base = items.filter((i) => i.always), rest = items.filter((i) => !i.always).sort((a, b) => b.w - a.w);
  const free = limit - sum(base);
  const wall = [], groups = [];
  for (const it of rest) {
    if (it.w > free) { wall.push(it); continue; }
    const g = groups.find((g) => sum(g) + it.w <= free);
    if (g) g.push(it); else groups.push([it]);
  }
  return { base, groups, wall };
}

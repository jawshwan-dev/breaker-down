// 답변 글에서 소비전력(W)과 전기 안전 안내를 찾는 규칙.
const NUM = String.raw`(?<![A-Za-z0-9\-.,])(\d{1,2},\d{3}|\d{2,4}|\d(?:\.\d+)?(?=\s*(?:kW|KW|㎾)))`;
const WATT = new RegExp(NUM + String.raw`\s*(kW|KW|㎾|W|와트)(?![A-Za-z0-9/])`, 'g');
export function watts(text) {
  const out = [];
  for (const m of text.matchAll(WATT)) {
    let n = Number(m[1].replace(',', ''));
    if (/k|㎾/i.test(m[2]) && m[2] !== 'W') n *= 1000;
    if (n >= 100 && n <= 8000) out.push({ w: Math.round(n), at: m.index, len: m[0].length });
  }
  return out;
}
// 전기 용량을 조심하라는 말. "과부하가 적습니다"(기계 성능)나 "누전 방지"(제품 기능)는 세지 않는다.
export const SAFETY = /멀티탭|멀티\s*탭|연장선|릴선|문어발|차단기(?!능)|단독\s*콘센트|콘센트에\s*(?:단독|직접)/;
export const clean = (s) => s.replace(/\(?\[[^\]]*\]\([^)]*\)\)?/g, '').replace(/\[\d+\]/g, '').replace(/[*#`>|]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[-•:]\s*/, '');
// 주어진 자리를 담은 문장 하나
export function sentence(text, at) {
  const s = Math.max(text.lastIndexOf('\n', at), text.lastIndexOf('. ', at) + 1, text.lastIndexOf('다.', at) + 1, 0);
  const ends = [text.indexOf('\n', at), text.indexOf('. ', at) + 1 || -1, text.indexOf('다.', at) + 2].filter((i) => i > at);
  return clean(text.slice(s, ends.length ? Math.min(...ends) : text.length));
}

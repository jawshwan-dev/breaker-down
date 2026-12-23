// 멀티탭 장면과 전류 눈금자. 정적 페이지와 브라우저가 같은 함수를 쓴다.
import { NO_TRIP, TRIP, BREAKER, fmtA, fmtW } from './core.mjs';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const socket = (plugged) => `<svg viewBox="0 0 72 72" aria-hidden="true"><circle class="well" cx="36" cy="36" r="29"/><rect class="clip" x="33" y="6" width="6" height="10" rx="1.5"/><rect class="clip" x="33" y="56" width="6" height="10" rx="1.5"/>${
  plugged ? '<g class="plug"><circle cx="36" cy="36" r="24"/><path d="M36 60 V72" /><path class="grip" d="M27 27h18M27 36h18M27 45h18"/></g>' : '<circle class="pin" cx="24" cy="36" r="4.2"/><circle class="pin" cx="48" cy="36" r="4.2"/>'}</svg>`;

export function heat(level, over) { return level === 'trip' ? 'dead' : over ? 'hot' : level === 'tight' ? 'warm' : 'cool'; }

export function scene(strip, onStrip, onWall, j) {
  const down = j.level === 'trip';
  const holes = Math.max(strip.holes, onStrip.length);
  const cells = Array.from({ length: holes }, (_, i) => {
    const it = onStrip[i];
    return it
      ? `<li><button type="button" class="hole" data-pull="${esc(it.id)}" aria-label="${esc(it.name)} ${fmtW(it.w)}W 뽑기">${socket(true)}<span class="tag"><b>${esc(it.short || it.name)}</b><span>${fmtW(it.w)}W</span></span></button></li>`
      : `<li><span class="hole free">${socket(false)}<span class="tag none">빈 구멍</span></span></li>`;
  }).join('');
  const wall = onWall.length ? `<ul class="walled" aria-label="벽 콘센트에 꽂은 것">${onWall.map((it) => `<li><button type="button" data-pull="${esc(it.id)}" aria-label="${esc(it.name)} 벽에서 뽑기">${esc(it.short || it.name)} <span>${fmtW(it.w)}W</span></button></li>`).join('')}</ul>` : '';
  return `<div class="room ${heat(j.level, j.over)}" data-level="${j.level}">
<svg class="wires" viewBox="0 0 390 172" aria-hidden="true">
<path class="inwall" d="M66 104 V132 H282 V98"/>
<g class="board"><rect x="24" y="12" width="84" height="94" rx="4"/><rect class="mccb" x="38" y="22" width="56" height="74" rx="3"/><rect class="slot" x="54" y="36" width="24" height="40" rx="2"/><rect class="lever" x="57" y="${down ? 57 : 38}" width="18" height="17" rx="2"/><text x="66" y="33">ON</text><text x="66" y="90">${BREAKER}A</text></g>
<g class="outlet"><rect x="240" y="24" width="${onWall.length ? 122 : 84}" height="76" rx="8"/><circle class="well" cx="282" cy="62" r="25"/><g class="plug"><circle cx="282" cy="62" r="20"/><path class="grip" d="M274 54h16M274 62h16M274 70h16"/></g>${onWall.length ? '<g class="plug"><circle cx="335" cy="62" r="20"/><path class="grip" d="M327 54h16M327 62h16M327 70h16"/></g>' : ''}</g>
<path class="cord" d="M282 82 C282 128 376 96 372 136 C370 158 352 160 346 172"/>
</svg>
${wall}
<ul class="strip" style="--n:${holes}">${cells}</ul>
</div>`;
}

const X = (a) => 14 + Math.min(a, 33) / 33 * 362;
export function ruler(strip, j) {
  const R = strip.amp, n = X(j.total), big = j.total > 33;
  let ticks = '';
  for (let a = 0; a <= 32; a += 2) ticks += `<path class="t" d="M${X(a).toFixed(1)} 44v${a % 4 ? 5 : 9}"/>`;
  return `<svg class="ruler" viewBox="0 0 390 96" role="img" aria-label="전류 ${fmtA(j.total)}A. 멀티탭 한계 ${R}A, 차단기가 한 시간 안에 반드시 내려가는 전류 ${fmtA(TRIP)}A">
<defs><pattern id="hz" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="var(--wall)"/><rect width="3.2" height="7" fill="var(--hot)"/></pattern></defs>
<rect class="base" x="${X(0)}" y="28" width="${X(33) - X(0)}" height="16"/>
<rect class="gap" x="${X(R).toFixed(1)}" y="28" width="${(X(NO_TRIP) - X(R)).toFixed(1)}" height="16" fill="url(#hz)"/>
<rect class="dither" x="${X(NO_TRIP).toFixed(1)}" y="28" width="${(X(TRIP) - X(NO_TRIP)).toFixed(1)}" height="16"/>
<rect class="cut" x="${X(TRIP).toFixed(1)}" y="28" width="${(X(33) - X(TRIP)).toFixed(1)}" height="16"/>${ticks}
<g class="lab"><text x="${X(R).toFixed(1)}" y="68" text-anchor="middle">${R}A</text><text x="${X(R).toFixed(1)}" y="82" text-anchor="middle">멀티탭 한계</text>
<text x="${X(TRIP).toFixed(1)}" y="68" text-anchor="middle">${fmtA(TRIP)}A</text><text x="${X(TRIP).toFixed(1)}" y="82" text-anchor="middle">차단기 내려감</text></g>
<g class="needle" style="transform:translateX(${n.toFixed(1)}px)"><path d="M0 46 L-7 22 H7 Z"/><text x="0" y="16" text-anchor="${n > 340 ? 'end' : n < 40 ? 'start' : 'middle'}">${fmtA(j.total)}A${big ? ' 넘음' : ''}</text></g>
</svg><p class="gapnote"><i></i>빗금은 멀티탭이 넘쳐도 차단기가 가만히 있는 구간입니다.</p>`;
}

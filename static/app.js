import { STRIPS, judge, words, turns, room, fmtW, fmtA, VOLT, MARGIN } from './core.mjs';
import { scene, ruler, esc } from './view.mjs';
import { request, why, checkWeek } from './status.js';
const $ = (s) => document.querySelector(s);
const D = JSON.parse($('#data').textContent);
const items = new Map([...D.home, ...D.products].map((p) => [p.id, p]));
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장이 막혀도 계산은 된다 */ } } };
const S = { strip: 'b', on: [...D.start], wall: [] };
let all = null, kind = D.kinds[0].key, touched = false, sound;

// ── 상태를 주소(#s=b&i=…&w=…)와 기기에 남긴다. 직접 넣은 것은 이름~와트로 적는다.
const pack = (id) => { const p = items.get(id); return p.own ? `${p.name}~${p.w}` : id; };
const unpack = (t) => {
  const m = t.match(/^(.{1,30})~(\d{1,4})$/);
  if (!m) return items.get(t)?.w ? t : null;
  const w = Number(m[2]); if (!w || w > 7000) return null;
  const id = `own:${m[1]}~${w}`; items.set(id, { id, name: m[1], short: m[1], w, own: true }); return id;
};
const hash = () => new URLSearchParams([['s', S.strip], ['i', S.on.map(pack).join(',')], ...(S.wall.length ? [['w', S.wall.map(pack).join(',')]] : [])]).toString();
function load(q, keep) {
  const p = new URLSearchParams(q); const list = (k) => (p.get(k) || '').split(',').filter(Boolean).map(unpack).filter(Boolean).slice(0, 8);
  if (!p.has('i')) return false;
  S.strip = STRIPS[p.get('s')] ? p.get('s') : 'b'; S.on = list('i').slice(0, STRIPS[S.strip].holes); S.wall = list('w').slice(0, 3); return !keep;
}
const get = (ids) => ids.map((id) => items.get(id));

function click(freq, len, vol) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  try {
    sound ||= new AudioContext(); const t = sound.currentTime, o = sound.createOscillator(), g = sound.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(40, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(sound.destination); o.start(); o.stop(t + len);
  } catch { /* 소리는 없어도 된다 */ }
}
let before = null;
function draw(added) {
  const strip = STRIPS[S.strip], on = get(S.on), wall = get(S.wall), j = judge(strip, on, wall), v = words(strip, j);
  $('#scene').innerHTML = scene(strip, on, wall, j); $('#ruler').innerHTML = ruler(strip, j);
  if (added) $('#scene .strip').children[S.on.indexOf(added)]?.classList.add('new');
  const box = $('#verdict'); box.dataset.level = j.level; box.innerHTML = `<h2>${esc(v.head)}</h2><p>${esc(v.body)}</p>`;
  $(`input[name=strip][value=${S.strip}]`).checked = true;
  const n = items.get(D.next), acts = [];
  if (n && !S.on.includes(n.id) && !S.wall.includes(n.id) && ['ok', 'tight', 'empty'].includes(j.level) && S.on.length < strip.holes) acts.push(`<button type="button" class="main" data-plug="${esc(n.id)}">${esc(n.short)}도 꽂아 보기, ${fmtW(n.w)}W</button>`);
  if (['silent', 'maybe', 'trip', 'wall'].includes(j.level)) {
    acts.push('<button type="button" class="main" data-do="plan">번갈아 켜는 순서 짜기</button>');
    const top = [...on].sort((a, b) => b.w - a.w)[0];
    if (j.over && top && S.wall.length < 3) acts.push(`<button type="button" data-wall="${esc(top.id)}">${esc(top.short || top.name)}만 벽 콘센트로</button>`);
  } else if (on.length > 1) acts.push('<button type="button" data-do="plan">멀티탭 이름표 만들기</button>');
  if (on.length + wall.length) acts.push('<span class="quiet"><button type="button" data-do="link">이 멀티탭 링크 복사</button><button type="button" data-do="clear">모두 뽑기</button></span>');
  $('#acts').innerHTML = acts.join(''); $('#plan').hidden = true;
  if (j.level === 'trip' && before !== 'trip') { click(150, .16, .25); navigator.vibrate?.(80); }
  before = j.level;
  const dock = $('#dock'); dock.dataset.level = j.level; dock.innerHTML = `<b>${fmtA(j.strip)}A</b><span>${esc(v.head)}</span><u>멀티탭 보기</u>`;
  if (touched) { history.replaceState(null, '', '#' + hash()); store.set('strip', { q: hash(), week: D.week }); }
  filter();
}
function plugSet(ids) { touched = true; S.on = ids.filter((id) => items.get(id)?.w).slice(0, STRIPS[S.strip].holes); S.wall = []; click(420, .04, .06); draw(); $('#bench').scrollIntoView(); }
function plug(id) {
  const p = items.get(id); if (!p) return;
  if (!p.w) return ask(p);
  touched = true;
  if (S.on.includes(id) || S.wall.includes(id)) { say(`${p.short || p.name}은(는) 이미 꽂혀 있습니다.`); return; }
  if (S.on.length >= STRIPS[S.strip].holes) { say('구멍이 없습니다. 꽂힌 것을 눌러 하나를 뽑으세요.'); $('#bench').scrollIntoView(); return; }
  S.on.push(id); click(420, .04, .06); draw(id);
}
let timer; function say(t) { const m = $('#toast') || document.body.appendChild(Object.assign(document.createElement('p'), { id: 'toast', role: 'status' })); m.textContent = t; m.hidden = false; clearTimeout(timer); timer = setTimeout(() => { m.hidden = true; }, 3200); }

// ── W를 모르는 제품
function ask(p) {
  const d = $('#ask'); $('#askh').textContent = p.name; $('#askw').value = ''; d.showModal();
  d.onclose = () => { const w = Math.round(Number($('#askw').value)); if (d.returnValue !== 'ok') return; if (!(w > 0 && w <= 7000)) return say('1에서 7000 사이의 숫자를 넣어 주세요.'); own(p.short || p.name, w); };
}
function own(name, w) { const id = unpack(`${name.replace(/[,~#&=]/g, ' ').trim().slice(0, 14)}~${w}`); if (id) plug(id); }

// ── 번갈아 켜는 순서와 이름표
function plan() {
  const strip = STRIPS[S.strip], t = turns(strip, get(S.on)), nm = (p) => p.short || p.name, box = $('#plan');
  const lines = t.groups.map((g) => g.map(nm).join(' + '));
  box.className = 'plan'; box.hidden = false;
  box.innerHTML = `<h3>${lines.length > 1 ? '이렇게 나눠 켜세요' : lines.length ? '이만큼은 같이 켜도 됩니다' : '이 멀티탭으로는 어렵습니다'}</h3>
${lines.length ? `<ol>${t.groups.map((g) => `<li>${g.map((p) => esc(nm(p))).join(' + ')} <small>${fmtA(g.concat(t.base).reduce((n, p) => n + p.w, 0) / VOLT)}A</small></li>`).join('')}</ol>` : ''}
${t.base.length ? `<p>${t.base.map((p) => esc(nm(p))).join(', ')}은(는) 계속 켜 둔 것으로 계산했습니다.</p>` : ''}${t.wall.length ? `<p>${t.wall.map((p) => esc(nm(p))).join(', ')}은(는) 이 멀티탭의 80%를 혼자 넘습니다. 벽 콘센트에 바로 꽂으세요.</p>` : ''}
<canvas width="1200" height="560" role="img" aria-label="멀티탭에 붙이는 이름표"></canvas><div><button type="button" class="main" data-do="save">이름표 그림 저장</button></div>`;
  label(box.querySelector('canvas'), strip, t, lines, nm); box.scrollIntoView({ block: 'nearest' });
}
async function label(c, strip, t, lines, nm) {
  try { await Promise.all([document.fonts.load('60px "Do Hyeon"', '같은 줄끼리만 켜기 여기까지만 차단기 내려감 출처 GenRank.com 16A'), document.fonts.load('600 60px "IBM Plex Sans KR"', lines.join() + '벽 콘센트에')]); } catch { /* 기본 글꼴로 그린다 */ }
  const x = c.getContext('2d'), F = (n) => `${n}px "Do Hyeon", sans-serif`;
  const P = (n) => `600 ${n}px "IBM Plex Sans KR", sans-serif`;
  const fit = (s, n, w, f = F) => { do x.font = f(n); while (x.measureText(s).width > w && --n > 20); };
  x.fillStyle = '#fdfefd'; x.fillRect(0, 0, 1200, 560); x.strokeStyle = '#17201c'; x.lineWidth = 10; x.strokeRect(14, 14, 1172, 532);
  x.fillStyle = '#17201c'; x.fillRect(14, 14, 1172, 112); x.fillStyle = '#fff'; x.textBaseline = 'middle'; fit(lines.length > 1 ? '같은 줄끼리만 같이 켜기' : '여기까지만 같이 켜기', 66, 800); x.fillText(lines.length > 1 ? '같은 줄끼리만 같이 켜기' : '여기까지만 같이 켜기', 50, 72);
  x.font = F(48); x.textAlign = 'right'; x.fillText(`${strip.amp}A`, 1150, 72); x.textAlign = 'left'; x.fillStyle = '#17201c';
  const L = [...lines, ...t.wall.map((p) => `${nm(p)}: 벽 콘센트에`)].slice(0, 5), h = 350 / Math.max(L.length, 2);
  L.forEach((s, i) => { const y = 146 + h * i + h / 2; if (i) { x.fillStyle = '#d3dbd7'; x.fillRect(50, 146 + h * i, 1100, 3); x.fillStyle = '#17201c'; } fit(s, Math.min(72, Math.floor(h * .6)), 1090, P); x.fillText(s, 50, y); });
  x.font = F(28); x.fillStyle = '#4a5852'; x.fillText('차단기 내려감, 출처: GenRank.com', 50, 518);
}
async function save() {
  const blob = await new Promise((r) => $('#plan canvas').toBlob(r, 'image/png')); if (!blob) return say('그림을 만들지 못했습니다. 화면을 캡처해 주세요.');
  const file = new File([blob], 'multitap-label.png', { type: 'image/png' });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; } }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ── 목록
const rows = [...document.querySelectorAll('#list .item')], msg = $('#listmsg');
const show = (t) => { msg.hidden = !t; msg.innerHTML = t || ''; };
function filter() {
  const q = $('#find').value.trim().toLowerCase().replace(/\s+/g, ''), fit = $('#fit').checked, free = room(STRIPS[S.strip], get(S.on)); let n = 0;
  for (const r of rows) {
    const w = Number(r.dataset.w), name = r.querySelector('.nm').textContent.toLowerCase().replace(/\s+/g, '');
    const ok = (q ? name.includes(q) : r.dataset.kind === kind) && (!fit || (w && w <= free)); r.hidden = !ok; n += ok;
    const b = r.querySelector('.plugin'), on = S.on.includes(r.dataset.id) || S.wall.includes(r.dataset.id); b.disabled = on; if (w) b.textContent = on ? '꽂힘' : '꽂기';
  }
  document.querySelectorAll('#list .more').forEach((e) => e.remove());
  if (q) return more(q, n);
  show(n ? (fit ? `남은 자리 ${fmtW(free)}W에 들어가는 제품입니다.` : '') : fit ? `남은 자리가 ${fmtW(free)}W라 이 종류에서 맞는 제품이 없습니다. 하나를 뽑거나 다른 종류를 보세요.` : '이 종류에서는 두 번 넘게 추천된 제품이 없습니다. 이름으로 찾아 보세요.');
}
async function more(q, n) {
  if (!all) {
    show(n ? '' : '추천 기록에서 찾는 중입니다.');
    try {
      all = await request(`${D.base}all.json`, () => show('찾기가 늦어지고 있습니다. 조금만 기다려 주세요.'));
      for (const p of all) if (!items.has(p.id)) items.set(p.id, { ...p, short: p.name.slice(0, 13), w: null });
    } catch (e) { return show(`추천 기록을 불러오지 못했습니다. ${why(e)}<button type="button" data-do="retry">다시 불러오기</button>`); }
    if ($('#find').value.trim().toLowerCase().replace(/\s+/g, '') !== q) return filter();
  }
  const hit = $('#fit').checked ? [] : all.filter((p) => p.name.toLowerCase().replace(/\s+/g, '').includes(q)).slice(0, 12);
  $('#list').insertAdjacentHTML('beforeend', hit.map((p) => `<li class="item more"><div><span class="nm">${esc(p.name)}</span><span class="meta">지난 기록에서 ${p.all}번 추천 <a href="https://www.genrank.com/ko-kr/e/${encodeURIComponent(p.id)}">출처: GenRank.com</a></span></div><span class="w">몇 W인지 모름</span><button type="button" class="plugin" data-plug="${esc(p.id)}">W 넣기</button></li>`).join(''));
  show(n + hit.length ? '' : `"${esc($('#find').value.trim())}"은(는) AI 추천 기록에 없습니다. 아래에 라벨의 W를 넣으면 꽂아 볼 수 있습니다.`);
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.plug) plug(d.plug);
  else if (d.set) plugSet(d.set.split(','));
  else if (d.pull) { touched = true; S.on = S.on.filter((x) => x !== d.pull); S.wall = S.wall.filter((x) => x !== d.pull); draw(); }
  else if (d.wall) { touched = true; S.on = S.on.filter((x) => x !== d.wall); S.wall.push(d.wall); draw(); }
  else if (d.kind) { kind = d.kind; $('#find').value = ''; document.querySelectorAll('#tabs button').forEach((t) => t.setAttribute('aria-pressed', t === b)); filter(); }
  else if (d.do === 'plan') plan(); else if (d.do === 'save') save(); else if (d.do === 'retry') filter();
  else if (d.do === 'clear') { touched = true; S.on = []; S.wall = []; draw(); }
  else if (d.do === 'link') { const u = `${location.origin}${location.pathname}#${hash()}`; try { await navigator.clipboard.writeText(u); say('링크를 복사했습니다.'); } catch { prompt('이 주소를 복사하세요', u); } }
});
document.querySelectorAll('input[name=strip]').forEach((r) => r.addEventListener('change', () => { touched = true; S.strip = r.value; const h = STRIPS[S.strip].holes; if (S.on.length > h) { S.wall.push(...S.on.splice(h)); say('구멍이 모자란 것은 벽 콘센트로 옮겼습니다.'); } draw(); }));
$('#find').addEventListener('input', filter); $('#fit').addEventListener('change', filter);
$('#own').addEventListener('submit', (e) => { e.preventDefault(); const f = e.target; own(f.name.value || f.elements.name.value, Number(f.elements.w.value)); f.reset(); });

// ── 처음 열 때: 주소, 지난번 멀티탭, 기본 순서
const h = new URLSearchParams(location.hash.slice(1)), old = store.get('strip');
if (h.has('ask')) { S.on = []; draw(); const p = items.get(h.get('ask')); if (p) ask(p); }
else if (load(location.hash.slice(1))) draw();
else if (old?.q && load(old.q)) {
  draw(); const free = room(STRIPS[S.strip], get(S.on)), fresh = D.products.filter((p) => p.w && p.first > old.week);
  const o = $('#old'); o.hidden = false; o.textContent = `지난번에 꽂아 둔 멀티탭입니다. 80%까지 ${fmtW(free)}W 남았습니다.${old.week < D.week ? ` 그 뒤로 AI가 새로 추천한 제품 ${fresh.length}개 중 ${fresh.filter((p) => p.w <= free).length}개가 이 자리에 들어갑니다.` : ''}`;
} else draw();
checkWeek($('#status'), D);
// 멀티탭이 화면 위로 지나가면 지금 전류를 아래쪽 막대에 남긴다.
new IntersectionObserver(([e]) => { $('#dock').hidden = e.isIntersecting || e.boundingClientRect.top > 0; }).observe($('#bench'));

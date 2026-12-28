// data/의 답변을 읽어 dist/에 정적 사이트를 만든다. 설치할 패키지 없음.
import { cp, mkdir, readFile, readdir, rm, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { STRIPS, judge, words, fmtA, fmtW, amps, NO_TRIP, TRIP } from '../lib/core.mjs';
import { warnings, sets, setHistory, combos } from '../lib/find.mjs';
import { scene, ruler, esc } from '../lib/view.mjs';
import { watts, SAFETY, sentence, clean } from '../lib/watts.mjs';

const SITE = process.env.SITE_URL || 'https://jawshwan-dev.github.io/breaker-down/';
const BASE = new URL(SITE).pathname;
const GR = 'https://www.genrank.com/ko-kr';
const json = async (p) => JSON.parse(await readFile(p, 'utf8'));
const { kinds } = await json('data/plug.json');
const { specs, home } = await json('data/specs.json');
const files = (await readdir('data/answers')).filter((f) => f.endsWith('.json')).sort();
const weeks = await Promise.all(files.map((f) => json(`data/answers/${f}`)));
if (!weeks.length) throw new Error('data/answers가 비어 있습니다. 먼저 node scripts/collect.mjs를 실행하세요.');
const last = weeks.at(-1);
const day = (w, y = true) => { const [a, b, c] = w.split('-').map(Number); return `${y ? `${a}년 ` : ''}${b}월 ${c}일`; };
const WEEK = `${day(last.week)} 주`, WK = `${day(last.week, false)} 주`;
const AI = { 'Claude Haiku 5.5': 'Claude', 'Gemini 3.5 Flash-Lite': 'Gemini', 'GPT-6 Luna': 'ChatGPT', 'Google AI Overviews': '구글 AI 개요', 'Naver AI Tab': '네이버 AI탭', 'Naver AI Briefing': '네이버 AI 브리핑', 'Google AI Mode': '구글 AI 모드', 'Microsoft Copilot': 'Copilot' };
const aiName = (n) => AI[n] || n;
const eLink = (slug) => `${GR}/e/${encodeURIComponent(slug)}`;
const qLink = (slug) => `${GR}/q/${encodeURIComponent(slug)}`;
const cLink = (key) => `${GR}/c/${key}`;
// 받침이 있으면 은, 없으면 는
const neun = (s) => (s.charCodeAt(s.length - 1) - 0xac00) % 28 ? '은' : '는';
const src = (href, week = last.week) => `<span class="src">출처: <a href="${href}">GenRank.com</a>, ${day(week)} 주 측정</span>`;
const kindOf = new Map(kinds.flatMap((k) => k.questions.map((q) => [q, k])));

// ── 답변 세기
const stat = () => ({ n: 0, w: 0, s: 0 });
const total = stat(), byKind = new Map(kinds.map((k) => [k.key, { all: stat(), last: stat() }])), ent = new Map();
for (const wk of weeks) for (const q of wk.questions) {
  const k = kindOf.get(q.slug); if (!k) continue;
  const b = byKind.get(k.key);
  for (const a of q.answers) {
    a.w = watts(a.text); a.safe = SAFETY.test(a.text);
    for (const s of wk === last ? [total, b.all, b.last] : [total, b.all]) { s.n++; if (a.w.length) s.w++; if (a.safe) s.s++; }
    for (const e of new Map(a.entities.map((e) => [e.slug, e])).values()) {
      const m = ent.get(e.slug) || { slug: e.slug, name: e.name, per: new Map() };
      const c = m.per.get(k.key) || { all: 0, last: 0, first: wk.week };
      c.all++; if (wk === last) c.last++;
      m.per.set(k.key, c); ent.set(e.slug, m);
    }
  }
}
// 여러 종류에 이름이 나온 브랜드는 가장 많이 나온 종류 하나로만 센다.
for (const m of ent.values()) { const [kind, c] = [...m.per].sort((a, b) => b[1].all - a[1].all)[0]; Object.assign(m, { kind, ...c }); delete m.per; }
// ── 새로 나온 제품: 이번 주 답변의 같은 줄에 모델명과 W가 하나씩만 있으면 그 값을 쓴다.
function fromAnswer(m) {
  const model = m.name.match(/[A-Z]{2,}-?[A-Z0-9]*\d{3,}[A-Z0-9]*/)?.[0];
  if (!model) return null;
  for (const q of last.questions) for (const a of q.answers) for (const line of a.text.split('\n')) {
    if (!line.includes(model)) continue;
    const ws = [...new Set(watts(line).map((x) => x.w))];
    if (ws.length === 1) return { w: ws[0], from: 'answer', q: q.slug, ref: `${aiName(a.ai)} 답변의 ${model}` };
  }
  return null;
}
const FROM = { maker: '제조사 표기', shop: '판매처 상품정보', abroad: '해외판 표기', answer: 'AI 답변에 적힌 값' };
const products = [];
for (const m of ent.values()) {
  const sp = specs[m.slug];
  if (sp) products.push({ ...m, ...sp });
  else if (m.last >= 1 && /\d|[A-Z]{3,}/.test(m.name)) {
    const f = m.all >= 4 && fromAnswer(m);
    if (!f && m.last < 2) continue; // W도 모르고 한 번만 나온 제품은 이름 찾기에서만 보인다
    products.push({ ...m, id: m.slug, short: m.name.length > 14 ? m.name.slice(0, 13) + '…' : m.name, ...(f || { w: null }) });
  }
}
products.sort((a, b) => !!b.w - !!a.w || b.last - a.last || b.all - a.all);
const byId = new Map(products.map((p) => [p.id, p]));
const known = products.filter((p) => p.w);
const kName = (key) => kinds.find((k) => k.key === key).name;
const kLast = (key) => byKind.get(key).last.n;

// ── 이 서비스가 찾은 것: 추천 제품 세 개를 16A 멀티탭에 함께 켜면
const combo = combos(known);
const warn = warnings(weeks, kinds, known), wOf = (key) => warn.find((x) => x.key === key);
const bySlug = new Map(products.map((p) => [p.slug, p])), aiSets = sets(last, kinds, bySlug), hist = setHistory(weeks, kinds, bySlug);
const pct = (a, b) => `${Math.round(a / b * 100)}%`;

// ── 화면 조각
const exists = (p) => access(p).then(() => true, () => false);
async function page(path, { title, desc, body, og, cls = '', ld }) {
  const url = SITE + path; let img = 'home';
  for (const o of [].concat(og || [])) if (await exists(`static/og/${o}.png`)) { img = o; break; }
  const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${encodeURI(decodeURI(url))}">
<meta property="og:type" content="website"><meta property="og:locale" content="ko_KR"><meta property="og:site_name" content="차단기 내려감"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${encodeURI(decodeURI(url))}"><meta property="og:image" content="${SITE}og/${img}.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#c9d5cf"><link rel="icon" href="${BASE}icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Do+Hyeon&family=IBM+Plex+Sans+KR:wght@400;600&display=swap">
<link rel="stylesheet" href="${BASE}style.css">${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replaceAll('<', '\\u003c')}</script>` : ''}</head>
<body class="${cls}"><header class="top"><a class="logo" href="${BASE}">차단기 내려감</a><nav><a href="${BASE}found/">데이터에서 찾은 것</a><a href="${BASE}q/">AI 답변</a></nav></header>
<main>${body}</main>
<footer><p>추천 제품과 답변 <b>출처: <a href="${GR}">GenRank.com</a></b>, ${WEEK} 측정. AI가 많이 추천한 순서이지 품질이나 판매 순위가 아닙니다.</p>
<p>계산은 220V, 모든 제품이 가장 세게 돌 때, 한 차단기에 다른 기기가 없을 때를 가정합니다. 실제 배선은 집마다 다릅니다. 차단기가 자주 내려가거나 콘센트가 뜨거우면 전기공사업체나 한국전기안전공사(1588-7500)에 물어보세요.</p>
<p><a href="https://github.com/jawshwan-dev/breaker-down">소스 코드</a></p></footer></body></html>`;
  const dir = 'dist/' + decodeURI(path);
  await mkdir(dir, { recursive: true }); await writeFile(dir + 'index.html', html); urls.push(url);
}
const urls = [];
// 공유 그림 이름. 한글 주소는 짧은 해시로 바꾼다.
const ogName = (t, id) => `${t}-${/^[a-z0-9-]+$/.test(id) ? id : createHash('sha1').update(id).digest('hex').slice(0, 10)}`;
const row = (p) => `<li class="item" data-id="${esc(p.id)}" data-kind="${p.kind}"${p.w ? ` data-w="${p.w}"` : ''}><div><a class="nm" href="${BASE}p/${encodeURIComponent(p.id)}/">${esc(p.name)}</a><span class="meta">${WK} 답 ${kLast(p.kind)}편 중 ${p.last}편 추천 <a href="${eLink(p.slug)}">출처: GenRank.com</a></span></div><span class="w">${p.w ? `${fmtW(p.w)}W` : '몇 W인지 모름'}</span><button type="button" class="plugin" data-plug="${esc(p.id)}">${p.w ? '꽂기' : 'W 넣기'}</button></li>`;
const chain = (ids) => ids.map((id) => byId.get(id)).filter((p) => p?.w);

await rm('dist', { recursive: true, force: true }); await mkdir('dist', { recursive: true });
await cp('static', 'dist', { recursive: true });
for (const f of ['core.mjs', 'view.mjs']) await cp(`lib/${f}`, `dist/${f}`);

const FACT = ['grill', 'coffee', 'hair', 'airfryer'].map(wOf);
const factBars = `<ul class="bars">${FACT.map((f) => `<li><b>${f.name}</b><span class="mid">${f.mid ? `${fmtW(f.mid)}W` : ''}</span><span class="bar" aria-hidden="true">${f.warned ? `<i style="width:${(f.warned / f.n * 100 / 0.3).toFixed(1)}%"></i>` : ''}</span><span class="cnt">답 ${f.n}편 중 <b>${f.warned}편</b>이 멀티탭이나 차단기를 말함</span></li>`).join('')}</ul>`;
const HEAD = { ok: '여유 있음', tight: '꽉 참', silent: '넘침, 차단기는 안 내려감', maybe: '넘침, 차단기는 모름', trip: '넘침, 차단기 내려감', empty: '' };
const setRow = (s) => `<li${s.j.over ? ' class="over"' : ''}><div class="who"><b>${aiName(s.ai)}</b><span class="amp">${fmtA(s.j.strip)}A</span></div>
<span class="load" aria-hidden="true"><i style="width:${Math.min(100, s.j.strip / 24 * 100).toFixed(1)}%"></i></span>
<p>${s.picks.map((x) => x.p ? `<a href="${qLink(x.q)}">${esc(x.p.short)}</a>` : `<span class="no">${x.name}${neun(x.name)} 몇 W인지 모르는 제품뿐</span>`).join(', ')}</p>
<div class="go"><span>${s.full ? HEAD[s.j.level] : `${s.items.length}개만으로 ${HEAD[s.j.level]}`}</span><button type="button" data-set="${s.items.map((p) => esc(p.id)).join(',')}">이대로 꽂기</button></div></li>`;
// ── 첫 화면. 추천이 가장 많은 에어프라이어와 커피머신이 이미 꽂혀 있고, 그릴이 다음 차례다.
const first = (kind, max) => known.find((p) => p.kind === kind && p.w <= max);
let start = chain(['buddycook', 'philips-1200']); if (start.length < 2) start = [first('airfryer', 1500), first('coffee', 1500)].filter(Boolean);
const next = byId.get('anbang-ultra')?.w ? byId.get('anbang-ultra') : first('grill', 2000) || known.find((p) => !start.includes(p));
const j0 = judge(STRIPS.b, start), v0 = words(STRIPS.b, j0);
const slim = (p) => ({ id: p.id, name: p.name, short: p.short, w: p.w, kind: p.kind, first: p.first, ...(p.always && { always: true }) });
const DATA = { week: last.week, base: BASE, start: start.map((p) => p.id), next: next?.id, products: products.map(slim), home, kinds: kinds.map((k) => ({ key: k.key, name: k.name })) };
await page('', {
  title: '차단기 내려감: 그 가전, 우리 집 멀티탭이 버틸까요?', og: 'home', cls: 'home',
  desc: `AI가 추천한 에어프라이어, 커피머신, 전기그릴을 사기 전에 우리 집 멀티탭에 꽂아 보세요. 멀티탭이 넘치는지, 차단기가 내려가는지 바로 보입니다.`,
  ld: { '@context': 'https://schema.org', '@type': 'WebApplication', name: '차단기 내려감', url: SITE, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', inLanguage: 'ko', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' } },
  body: `<div class="left"><h1>그 가전, 우리 집 멀티탭이 버틸까요?</h1><p class="lead">AI가 추천한 제품을 사기 전에 꽂아 보세요.</p>
<div id="old" hidden></div>
<section id="bench" aria-label="우리 집 멀티탭"><div id="scene">${scene(STRIPS.b, start, [], j0)}</div>
<div class="verdict" id="verdict" aria-live="polite"><h2>${v0.head}</h2><p>${v0.body}</p></div>
<div class="acts" id="acts">${next ? `<button type="button" class="main" data-plug="${esc(next.id)}">${esc(next.short)}도 꽂아 보기, ${fmtW(next.w)}W</button>` : ''}</div>
<div id="ruler">${ruler(STRIPS.b, j0)}</div>
<div id="plan" hidden></div></section></div>
<div class="right"><fieldset class="strips"><legend>우리 집 멀티탭은</legend><div>${Object.values(STRIPS).map((s) => `<label><input type="radio" name="strip" value="${s.key}"${s.key === 'b' ? ' checked' : ''}><span>${s.name}</span></label>`).join('')}</div><p>뒷면에 <b>16A 250V</b>나 <b>10A 250V</b>라고 적혀 있습니다. 차단 버튼은 튀어나왔다가 눌러 되돌리는 작은 단추입니다.</p></fieldset>
<section id="sets" aria-labelledby="setsh"><h2 id="setsh">어느 AI 말대로 사면 넘칠까</h2>
<p>AI마다 추천한 에어프라이어, 커피머신, 전기그릴을 16A 멀티탭 하나에 꽂았습니다. 소비전력을 아는 제품 중 가장 먼저 부른 것입니다.</p>
<ul class="ais">${aiSets.map(setRow).join('')}</ul>
<p>${weeks.length}주 동안 한 AI의 추천으로 세 가지를 다 꽂을 수 있던 적은 ${hist.n}번입니다. <b>${hist.over === hist.n ? `${hist.n}번 모두` : `${hist.over}번`} 멀티탭이 넘쳤고, 그중 ${hist.silent}번은 차단기도 내려가지 않는 구간</b>이었습니다. ${src(cLink('products-home'))}</p></section>
<section class="fact"><h2>비슷하게 센데, 멀티탭 이야기는 그릴에만 몰려 있습니다</h2>
${factBars}<p>소비전력은 추천 제품의 가운데 값입니다. ${day(weeks[0].week)} 주부터 ${weeks.length}주치 답을 셌습니다. ${src(cLink('products-home-coffee-machines'))} <a href="${BASE}found/">센 방법과 나머지 결과</a></p></section>
<section id="pick" aria-labelledby="pickh"><h2 id="pickh">AI가 추천한 제품</h2><p id="status" class="status" role="status" data-state="ok">${WK}에 측정한 추천입니다. 제품 ${products.length}개.</p>
<div class="tools"><label class="find"><span>제품 이름 찾기</span><input id="find" type="search" placeholder="예: 바리스타, 쿠쿠" autocomplete="off"></label><label class="fit"><input type="checkbox" id="fit"><span>남은 자리에 맞는 것만</span></label></div>
<div class="tabs" id="tabs" role="group" aria-label="종류">${kinds.map((k, i) => `<button type="button" data-kind="${k.key}" aria-pressed="${i === 0}">${k.name}</button>`).join('')}<button type="button" data-kind="home" aria-pressed="false">쓰던 것</button></div>
<p id="listmsg" class="msg" role="status" hidden></p>
<ul class="list" id="list">${products.map((p) => row(p)).join('')}${home.map((h) => `<li class="item" data-id="${h.id}" data-kind="home" data-w="${h.w}"><div><span class="nm">${h.name}</span><span class="meta"><a href="${h.url}">${h.ref}</a></span></div><span class="w">${fmtW(h.w)}W</span><button type="button" class="plugin" data-plug="${h.id}">꽂기</button></li>`).join('')}</ul>
<form id="own" class="own"><h3>목록에 없으면 라벨을 보고 넣으세요</h3><label><span>이름</span><input name="name" maxlength="14" required placeholder="전자레인지"></label><label><span>소비전력(W)</span><input name="w" type="number" inputmode="numeric" min="1" max="7000" required placeholder="1100"></label><button>꽂기</button></form></section>
</div>
<dialog id="ask"><form method="dialog"><h2 id="askh"></h2><p>이 제품의 소비전력은 찾지 못했습니다. 제품 바닥이나 상품 상세의 <b>소비전력</b>을 넣어 주세요.</p><label><span>소비전력(W)</span><input id="askw" type="number" inputmode="numeric" min="1" max="7000"></label><div><button value="no">닫기</button><button value="ok" class="main">꽂기</button></div></form></dialog>
<a id="dock" href="#bench" hidden></a>
<noscript><p class="msg">꽂아 보기에는 자바스크립트가 필요합니다. 제품별 결과는 위 목록의 제품 이름을 누르면 볼 수 있습니다.</p></noscript>
<script id="data" type="application/json">${JSON.stringify(DATA).replaceAll('<', '\\u003c')}</script><script type="module" src="${BASE}app.js"></script>`,
});

// ── 찾기에서 쓰는 전체 이름(처음 찾을 때만 받는다)
await writeFile('dist/all.json', JSON.stringify([...ent.values()].filter((m) => !specs[m.slug] && !byId.has(m.slug) && m.all >= 2).sort((a, b) => b.all - a.all).map((m) => ({ id: m.slug, name: m.name, kind: m.kind, all: m.all }))));

// ── 제품
const quote = (p) => {
  for (const wk of [...weeks].reverse()) for (const q of wk.questions) for (const a of q.answers) {
    const e = a.entities.find((x) => x.slug === p.slug); if (!e) continue;
    const key = (p.short || p.name).split(' ')[0], at = Math.max(a.text.indexOf(p.name), a.text.indexOf(key)); if (at < 0) continue;
    const s = sentence(a.text, at); if (s.length >= 25 && s.length <= 170 && !/https?:|\|/.test(s)) return { s, ai: aiName(a.ai), q: q.slug, week: wk.week };
  }
};
for (const p of products) {
  const path = `p/${encodeURIComponent(p.id)}/`, q = quote(p), k = kinds.find((k) => k.key === p.kind);
  const partners = p.w ? known.filter((x) => x.id !== p.id && x.kind !== p.kind) : [];
  const test1 = (s) => partners.map((x) => ({ x, l: judge(STRIPS[s], [p, x]).level }));
  const r16 = test1('b'), ok16 = r16.filter((r) => r.l === 'ok'), over16 = r16.filter((r) => r.l === 'silent');
  const alone = p.w && judge(STRIPS.c, [p]);
  const pick = (rs) => { const seen = new Set(); return rs.filter((r) => !seen.has(r.x.kind) && seen.add(r.x.kind)).slice(0, 6).map((r) => `<li><a href="${BASE}p/${encodeURIComponent(r.x.id)}/">${esc(r.x.name)}</a> <span>합 ${fmtW(p.w + r.x.w)}W, ${fmtA(amps(p.w + r.x.w))}A</span></li>`).join(''); };
  const where = p.from === 'answer' ? `<a href="${qLink(p.q)}">${esc(p.ref)}</a> (출처: GenRank.com)` : `<a href="${esc(p.url || '')}">${esc(p.ref || '')}</a>`;
  await page(path, {
    title: p.w ? `${p.name} 소비전력 ${fmtW(p.w)}W, 멀티탭에 꽂아도 될까` : `${p.name}, 멀티탭에 꽂아도 될까`, og: [ogName('p', p.id), `k-${p.kind}`],
    desc: p.w ? `${p.name}는 ${fmtW(p.w)}W, 220V에서 ${fmtA(amps(p.w))}A입니다. 16A 멀티탭에 무엇과 같이 켜도 되는지, 무엇과 켜면 넘치는지 확인하세요.` : `${p.name}의 소비전력을 넣으면 우리 집 멀티탭이 버티는지 알려 줍니다.`,
    body: `<article class="doc"><p class="crumb"><a href="${BASE}k/${p.kind}/">${k.name}</a></p><h1>${esc(p.name)}</h1>
${p.w ? `<p class="big">${fmtW(p.w)}W <span>멀티탭 ${fmtA(amps(p.w))}A를 씁니다</span></p><p>${FROM[p.from]}, ${where}.${p.caution ? ` ${esc(p.caution)}` : ''}</p>
<div class="still">${ruler(STRIPS.b, judge(STRIPS.b, [p]))}</div>
<p>${alone.over ? `10A라고 적힌 가는 멀티탭은 이 제품 하나로 넘칩니다. 벽 콘센트에 바로 꽂으세요.` : alone.level === 'tight' ? '10A라고 적힌 멀티탭이라면 이것 하나로 꽉 찹니다.' : `16A 멀티탭에 혼자 꽂으면 여유가 있습니다. 80%까지 ${fmtW(Math.max(0, 2816 - p.w))}W가 남습니다.`}</p>
<p><a class="btn" href="${BASE}#i=${encodeURIComponent(p.id)}">우리 집 멀티탭에 꽂아 보기</a></p>
${ok16.length ? `<h2>16A 멀티탭에 같이 켜도 되는 것</h2><ul class="pairs">${pick(ok16)}</ul>` : ''}${over16.length ? `<h2>같이 켜면 멀티탭이 넘치는 것</h2><ul class="pairs">${pick(over16)}</ul><p>이 조합에서 20A 차단기는 내려가지 않습니다. 멀티탭만 정격을 넘깁니다.</p>` : ''}`
      : `<p>제조사와 판매처, ${weeks.length}주치 AI 답변에서 소비전력을 찾지 못했습니다. 제품 바닥의 라벨에 적힌 W를 넣으면 바로 계산합니다.</p><p><a class="btn" href="${BASE}#ask=${encodeURIComponent(p.id)}">W 넣고 꽂아 보기</a></p>`}
${p.kind === 'induction' ? '<p>인덕션처럼 센 제품은 멀티탭에 꽂지 말고 벽 콘센트에 혼자 꽂으라고 <a href="https://www.lge.co.kr/support/solutions-20153187959242">LG전자</a>가 안내합니다.</p>' : ''}<h2>AI가 추천한 기록</h2><p>${WK} ${k.name} 답 ${kLast(p.kind)}편 중 ${p.last}편, ${weeks.length}주 동안 ${p.all}편이 이 제품을 추천했습니다. ${src(eLink(p.slug))}</p>
${q ? `<blockquote><p>${esc(q.s)}</p><cite>${q.ai}, <a href="${qLink(q.q)}">GenRank.com</a>, ${day(q.week)} 주</cite></blockquote>` : ''}
</article>`,
  });
}

// ── 종류
for (const k of kinds) {
  const b = byKind.get(k.key), ps = products.filter((p) => p.kind === k.key), ws = ps.filter((p) => p.w).map((p) => p.w);
  await page(`k/${k.key}/`, {
    title: `AI가 추천한 ${k.name} 소비전력과 멀티탭`, og: `k-${k.key}`,
    desc: `AI가 추천한 ${k.name}${ws.length ? `는 ${fmtW(Math.min(...ws))}W에서 ${fmtW(Math.max(...ws))}W까지 씁니다` : ''}. 16A 멀티탭에 무엇과 같이 켜도 되는지 제품마다 확인하세요.`,
    body: `<article class="doc"><h1>AI가 추천한 ${k.name}, 몇 W일까</h1><p>${k.name}를 추천한 답 ${b.all.n}편 가운데 W 숫자가 나온 답은 ${b.all.w}편(${pct(b.all.w, b.all.n)}), 멀티탭이나 차단기를 말한 답은 ${b.all.s}편입니다. ${src(cLink(k.category))}</p>
<ul class="list plain">${ps.map((p) => `<li class="item"><div><a class="nm" href="${BASE}p/${encodeURIComponent(p.id)}/">${esc(p.name)}</a><span class="meta">${WK} 답 ${kLast(k.key)}편 중 ${p.last}편 추천 <a href="${eLink(p.slug)}">출처: GenRank.com</a></span></div><span class="w">${p.w ? `${fmtW(p.w)}W` : '몇 W인지 모름'}</span></li>`).join('') || '<li class="item"><div>이번 주에는 두 번 넘게 추천된 제품이 없습니다. 답변마다 다른 제품을 불렀습니다.</div></li>'}</ul>
<h2>AI에게 물은 질문</h2><ul class="links">${k.questions.map((s) => last.questions.find((q) => q.slug === s)).filter(Boolean).map((q) => `<li><a href="${BASE}q/${q.slug}/">${esc(q.text)}</a></li>`).join('')}</ul></article>`,
  });
}

// ── 질문
const qs = last.questions.filter((q) => kindOf.has(q.slug));
for (const q of qs) {
  const w = q.answers.filter((a) => a.w.length).length, s = q.answers.filter((a) => a.safe).length;
  const cite = (a) => {
    const at = a.safe ? a.text.search(SAFETY) : a.w[0]?.at; if (at === undefined || at < 0) return '';
    const t = sentence(a.text, at); return t.length > 12 && t.length < 260 && !/https?:/.test(t) ? `<blockquote><p>${esc(t)}</p></blockquote>` : '';
  };
  await page(`q/${q.slug}/`, {
    title: `"${q.text}" AI 답변에 몇 W인지 적혀 있을까`, og: [ogName('q', q.slug), `k-${kindOf.get(q.slug).key}`],
    desc: `AI ${q.answers.length}곳에 "${q.text}"라고 물었더니 소비전력을 적은 답은 ${w}편, 멀티탭이나 차단기를 말한 답은 ${s}편이었습니다.`,
    body: `<article class="doc"><p class="crumb"><a href="${BASE}k/${kindOf.get(q.slug).key}/">${kindOf.get(q.slug).name}</a></p><h1>${esc(q.text)}</h1><p>답 ${q.answers.length}편 중 W를 적은 답 ${w}편, 멀티탭이나 차단기를 말한 답 ${s}편. ${src(qLink(q.slug))}</p>
<ul class="answers">${q.answers.map((a) => `<li><h2>${aiName(a.ai)}</h2><p>${a.w.length ? `W를 적었습니다: ${[...new Set(a.w.map((x) => fmtW(x.w)))].slice(0, 5).join('W, ')}W` : 'W를 적지 않았습니다'}. ${a.safe ? '멀티탭이나 차단기를 말했습니다.' : '멀티탭 이야기는 없습니다.'}</p>${cite(a)}</li>`).join('')}</ul><p><a class="btn" href="${BASE}">추천 제품 꽂아 보기</a></p></article>`,
  });
}
await page('q/', { title: 'AI 답변에 소비전력이 적혀 있을까', og: 'q', desc: `콘센트에 꽂는 가전을 묻는 질문 ${qs.length}개에서 AI가 소비전력과 멀티탭을 말했는지 답변마다 표시했습니다.`,
  body: `<article class="doc"><h1>AI는 몇 W인지 말해 줬을까</h1><p>질문을 누르면 AI마다 무엇을 말했는지 나옵니다. ${src(GR)}</p>${kinds.map((k) => `<h2>${k.name}</h2><ul class="links">${k.questions.map((s) => qs.find((q) => q.slug === s)).filter(Boolean).map((q) => `<li><a href="${BASE}q/${q.slug}/">${esc(q.text)}</a> <span>W ${q.answers.filter((a) => a.w.length).length}편 / ${q.answers.length}편</span></li>`).join('')}</ul>`).join('')}</article>` });

// ── 찾은 것
const quoteTrip = (() => { for (const wk of [...weeks].reverse()) for (const q of wk.questions) for (const a of q.answers) { const at = a.text.search(/멀티탭에 꽂으면 차단기가 내려갈/); if (at >= 0) return { s: sentence(a.text, at), ai: aiName(a.ai), q: q.slug, week: wk.week }; } })();
await page('found/', { title: '멀티탭이 넘쳐도 차단기가 안 내려가는 구간', og: 'found', desc: `AI가 추천한 서로 다른 가전 셋을 16A 멀티탭에 함께 켜는 조합 ${fmtW(combo.n)}가지 중 ${pct(combo.silent, combo.n)}가 멀티탭만 넘치고 차단기는 가만히 있는 구간에 들어갑니다.`,
  body: `<article class="doc"><h1>멀티탭이 넘쳐도 차단기는 가만히 있습니다</h1>
<p>많은 사람이 멀티탭을 너무 많이 쓰면 차단기가 내려가 막아 준다고 생각합니다. 멀티탭은 보통 16A, 그 콘센트를 맡는 차단기는 20A입니다. <a href="https://www.kfpa.or.kr/webzine/202510/disaster8.html">한국화재보험협회</a>는 멀티탭이 16A를 넘겨도 이 차단기는 차단되지 않는다고 설명합니다.</p>
<div class="still">${ruler(STRIPS.b, judge(STRIPS.b, [...start, next].filter(Boolean)))}</div><p>바늘은 ${[...start, next].filter(Boolean).map((p) => esc(p.name)).join(', ')}를 함께 켠 자리입니다.</p>
<h2>추천 제품 셋을 함께 켜면</h2><p>이번 주까지 AI가 추천했고 소비전력을 확인한 제품은 ${known.length}개입니다. 종류가 서로 다른 셋을 고르는 조합 ${fmtW(combo.n)}가지를 16A 멀티탭에 모두 꽂아 봤습니다.</p>
<table><tbody><tr><th scope="row">멀티탭 정격 안</th><td>${fmtW(combo.ok)}가지</td><td>${pct(combo.ok, combo.n)}</td></tr><tr class="hotrow"><th scope="row">멀티탭은 넘치고 차단기는 안 내려감</th><td>${fmtW(combo.silent)}가지</td><td>${pct(combo.silent, combo.n)}</td></tr><tr><th scope="row">내려갈 수도, 버틸 수도</th><td>${fmtW(combo.maybe)}가지</td><td>${pct(combo.maybe, combo.n)}</td></tr><tr><th scope="row">한 시간 안에 차단기 내려감</th><td>${fmtW(combo.trip)}가지</td><td>${pct(combo.trip, combo.n)}</td></tr></tbody></table><p>${src(cLink('products-home'))}</p>
<h2>세 가지를 다 꽂아 본 AI는 모두 넘쳤습니다</h2><p>한 AI가 추천한 에어프라이어, 커피머신, 전기그릴을 16A 멀티탭에 함께 꽂았습니다. 세 가지 모두 소비전력을 아는 ${hist.n}번 ${hist.over === hist.n ? '모두' : `가운데 ${hist.over}번이`} 16A를 넘었고, ${hist.silent}번은 차단기가 내려가지 않는 구간이었습니다. 아래는 ${WK}입니다.</p><div class="scroll"><table><thead><tr><th scope="col">AI</th><th scope="col">먼저 추천한 제품</th><th scope="col">전류</th></tr></thead><tbody>${aiSets.map((s) => `<tr${s.j.over ? ' class="hotrow"' : ''}><th scope="row">${aiName(s.ai)}</th><td class="wrap">${s.items.map((p) => `<a href="${eLink(p.slug)}">${esc(p.name)}</a>`).join(', ')}</td><td>${fmtA(s.j.strip)}A</td></tr>`).join('')}</tbody></table></div><p>${src(cLink('products-home'))}</p>
<h2>비슷하게 센데, 멀티탭 이야기는 그릴에만 몰려 있습니다</h2>${factBars}<p>전기그릴 질문에는 베란다나 야외에서 쓰는 경우가 들어 있어 멀티탭 이야기가 더 자주 나왔을 수 있습니다. 커피머신은 답이 네 배 많은데도 ${wOf('coffee').warned}편뿐입니다.</p><p>${day(weeks[0].week)} 주부터 ${weeks.length}주 동안 콘센트에 꽂는 가전 질문 ${kindOf.size}개에 나온 답 ${fmtW(total.n)}편을 셌습니다. 멀티탭이나 차단기를 말한 답은 ${total.s}편(${(total.s / total.n * 100).toFixed(1)}%)이고, 그중 ${wOf('grill').warned + wOf('induction').warned}편이 전기그릴과 인덕션 답입니다.</p>
<div class="scroll"><table><thead><tr><th scope="col">종류</th><th scope="col">답</th><th scope="col">W가 나온 답</th><th scope="col">멀티탭·차단기를 말한 답</th></tr></thead><tbody>${kinds.map((k) => { const b = byKind.get(k.key).all; return `<tr><th scope="row"><a href="${cLink(k.category)}">${k.name}</a></th><td>${b.n}</td><td>${b.w} <small>${pct(b.w, b.n)}</small></td><td>${b.s}</td></tr>`; }).join('')}</tbody></table></div><p>${src(GR)}. 종류 이름을 누르면 GenRank.com의 그 카테고리가 열립니다.</p>
${quoteTrip ? `<h2>차단기가 내려간다고 말한 답도 있습니다</h2><blockquote><p>${esc(quoteTrip.s)}</p><cite>${quoteTrip.ai}, <a href="${qLink(quoteTrip.q)}">GenRank.com</a>, ${day(quoteTrip.week)} 주</cite></blockquote><p>벽 콘센트에 따로 꽂으라는 조언은 맞습니다. 다만 차단기가 막아 줄 것이라고 믿으면 안 됩니다. 멀티탭은 그보다 먼저 넘칩니다.</p>` : ''}
<h2>계산 방법</h2><ul class="how"><li>전류는 소비전력을 220V로 나눕니다. 4,000W라고 적힌 16A 멀티탭도 220V에서는 <a href="https://www.segye.com/newsView/20261106509977">3,520W</a>에서 16A가 됩니다.</li><li>여유는 정격의 80%까지로 봅니다. <a href="https://www.lge.co.kr/support/solutions-20153187959242">LG전자 안내</a>도 약 80%를 안전 기준으로 듭니다.</li><li>주택용 차단기 규격(<a href="https://www.se.com/za/en/faqs/FA369327">IEC 60898-1</a>)은 정격의 1.13배인 ${fmtA(NO_TRIP)}A에서 한 시간 동안 끊지 않고, 1.45배인 ${fmtA(TRIP)}A에서는 한 시간 안에 끊도록 정합니다. 그 사이는 제품마다 다릅니다.</li><li>W가 나온 답은 100에서 8,000 사이의 숫자 뒤에 W, kW, 와트가 붙은 답을 모두 셌습니다. 모델명에 든 W는 뺐습니다. 다른 제품의 W만 적은 답도 들어가므로 실제보다 후하게 센 값입니다.</li><li>멀티탭이나 차단기를 말한 답은 멀티탭, 연장선, 릴선, 차단기, 단독 콘센트라는 말이나 콘센트에 단독·직접 꽂으라는 말이 있는 답입니다. "과부하가 적습니다"처럼 기계 성능을 말한 답은 세지 않습니다.</li><li>AI별 결과는 종류마다 그 AI가 가장 먼저 부른 제품 중 소비전력을 확인한 것으로 계산합니다. 확인한 제품을 부르지 않은 종류는 비워 둡니다.</li><li>구멍이 4개 이상인 멀티탭은 KS C 8305에 따라 과부하 보호장치를 답니다. 오래된 제품이나 3구 제품에는 없을 수 있습니다.</li></ul></article>` });

await writeFile('dist/404.html', (await readFile('dist/found/index.html', 'utf8')).replace(/<main>[\s\S]*<\/main>/, `<main><article class="doc"><h1>여기에는 아무것도 안 꽂혀 있습니다</h1><p>주소가 바뀌었거나 이번 주 추천에서 빠진 제품입니다.</p><p><a class="btn" href="${BASE}">첫 화면에서 제품 찾기</a></p></article></main>`).replace(/<title>.*?<\/title>/, '<title>없는 주소입니다 | 차단기 내려감</title>').replace(/<link rel="canonical"[^>]*>/, '<meta name="robots" content="noindex">'));
await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${encodeURI(decodeURI(u))}</loc><lastmod>${last.week}</lastmod></url>`).join('')}</urlset>`);
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
await writeFile('dist/.nojekyll', '');
// 화면(static/status.js)이 읽는 자료 상태: 어느 주까지 받았고, 마지막 받기가 성공했는지
const st = await json('data/status.json').catch(() => ({ ok: true, reason: '' }));
await writeFile('dist/status.json', JSON.stringify({ ...st, week: last.week, count: products.length }));
await writeFile('dist/build.json', JSON.stringify({ week: last.week, pages: urls.length, products: products.map((p) => ({ id: p.id, name: p.name, og: ogName('p', p.id), short: p.short, w: p.w, kind: p.kind })), kinds: kinds.map((k) => ({ key: k.key, name: k.name })), combo, total, warn, hist, sets: aiSets.map((s) => ({ ai: aiName(s.ai), a: s.j.strip, level: s.j.level, full: s.full })), qs: qs.map((q) => ({ og: ogName('q', q.slug), text: q.text, kind: kindOf.get(q.slug).key, w: q.answers.filter((a) => a.w.length).length, n: q.answers.length })) }));
console.log(`${last.week} 주, 페이지 ${urls.length}개, 제품 ${products.length}개(W 확인 ${known.length}개)`, combo, total);

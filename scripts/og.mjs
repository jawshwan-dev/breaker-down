// 공유 그림을 다시 그릴 때만 쓴다: npx playwright가 있는 곳에서 node scripts/build.mjs && node scripts/og.mjs
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { STRIPS, judge, fmtA, fmtW, amps } from '../lib/core.mjs';
import { ruler, scene, esc } from '../lib/view.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const { products, kinds, combo, qs } = JSON.parse(await readFile('dist/build.json', 'utf8'));
const css = await readFile('static/style.css', 'utf8');
const byId = (id) => products.find((p) => p.id === id);
await mkdir('static/og', { recursive: true });
const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1200, height: 630 } });
const shot = async (name, h1, sub, art) => {
  await page.setContent(`<html lang="ko"><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Do+Hyeon&family=IBM+Plex+Sans+KR:wght@400;600&display=swap"><style>${css}
body{background:var(--wall);width:1200px;height:630px;padding:46px 60px;display:flex;flex-direction:column}h1{font-size:78px;word-break:keep-all;margin:0;line-height:1.15}p.s{font-size:34px;margin:10px 0 0}.art{margin-top:auto;position:relative}.art .gapnote{display:none}.foot{position:absolute;right:60px;top:20px;font-size:22px}.room .wires{display:none}.room .strip{padding-top:14px}.hole svg{max-width:150px}.tag{font-size:26px}.tag span{font-size:32px}.room .strip{padding-bottom:96px}.room .strip:before{height:calc(100% - 96px)}</style></head><body><span class="foot">차단기 내려감</span><h1>${h1}</h1><p class="s">${sub}</p><div class="art">${art}</div></body></html>`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `static/og/${name}.png` });
};
const trio = ['buddycook', 'philips-1200', 'anbang-ultra'].map(byId), jt = judge(STRIPS.b, trio);
await shot('home', '그 가전, 우리 집<br>멀티탭이 버틸까요?', 'AI가 추천한 제품을 사기 전에 꽂아 보세요', scene(STRIPS.b, trio, [], jt));
await shot('found', '멀티탭이 넘쳐도<br>차단기는 가만히 있습니다', `추천 제품 셋을 함께 켜면 ${Math.round(combo.silent / combo.n * 100)}%가 빗금 구간`, ruler(STRIPS.b, jt));
for (const k of kinds) { const ps = products.filter((p) => p.kind === k.key && p.w).slice(0, 4); await shot(`k-${k.key}`, `AI가 추천한 ${k.name},<br>몇 W일까`, ps.length ? '같이 켜도 되는지 꽂아 보세요' : 'AI는 말해 주지 않았습니다', scene(STRIPS.b, ps, [], judge(STRIPS.b, ps.slice(0, 1)))); }
for (const p of products) await shot(p.og, esc(p.name), p.w ? `${fmtW(p.w)}W, 멀티탭 ${fmtA(amps(p.w))}A` : '몇 W인지 라벨을 보고 꽂아 보세요', ruler(STRIPS.b, judge(STRIPS.b, p.w ? [p] : [])));
await shot('q', 'AI는 몇 W인지<br>말해 줬을까', `가전 질문 ${qs.length}개에 AI가 한 답을 모두 살펴봤습니다`, ruler(STRIPS.b, jt));
for (const q of qs) await shot(q.og, esc(q.text), `AI 답 ${q.n}편 중 W를 적은 답 ${q.w}편`, scene(STRIPS.b, products.filter((p) => p.kind === q.kind && p.w).slice(0, 2), [], judge(STRIPS.b, [])));
await b.close();

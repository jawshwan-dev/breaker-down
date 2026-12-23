// GenRank.com API v2에서 전기를 쓰는 가전 질문과 AI 답변 원문을 받아 data/에 저장한다.
// 키는 환경 변수 GENRANK_API_KEY로만 읽는다. 이미 받은 측정 주는 다시 받지 않는다.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const KEY = process.env.GENRANK_API_KEY?.trim();
if (!KEY) { console.error('GENRANK_API_KEY 환경 변수가 없습니다.'); process.exit(1); }
const BASE = 'https://www.genrank.com/api/v2';
const GAP_MS = 2300; // 분당 30건 한도 안에서
const MAX_QUESTIONS = 150;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, params = {}) {
  const url = new URL(BASE + path);
  url.searchParams.set('language', 'ko');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for (let attempt = 1; ; attempt++) {
    await sleep(GAP_MS);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${KEY}` } });
    if (res.ok) return res.json();
    const body = await res.json().catch(() => ({}));
    const wait = Number(res.headers.get('retry-after') || 20);
    const retry = (res.status === 429 && body.code === 'RATE_LIMITED') || res.status >= 500;
    if (!retry || attempt >= 4) throw new Error(`${path} ${res.status} ${body.code || ''} ${body.error || ''}`);
    await sleep(Math.min(wait, 70) * 1000);
  }
}

// 질문 문장에 이 낱말이 있으면 콘센트에 꽂는 가전으로 본다.
const WORDS = ['에어프라이어', '커피머신', '전기그릴', '히터', '온풍기', '전기장판', '전기요', '온수매트', '드라이기', '드라이어', '고데기',
  '전기포트', '밥솥', '전자레인지', '오븐', '인덕션', '토스터', '건조기', '세탁기', '식기세척기', '다리미', '스타일러', '음식물처리기',
  '에어컨', '냉장고', '제습기', '가습기', '공기청정기', '청소기', '멀티탭', '난방', '그릴', '정수기', '비데', '노트북', '컴퓨터', '모니터', 'TV', '프로젝터', '서큘레이터', '믹서', '블렌더', '착즙기', '충전기'];
const CATEGORIES = ['products-home-appliances-small', 'products-home-appliances-major', 'products-home-coffee-machines', 'products-home-air',
  'products-home-grills', 'products-home-vacuums', 'products-home-bidets', 'products-home-water-purifiers'];

const runs = await api('/runs', { weeks: 12 });
const done = runs.runs.filter((r) => r.scope === 'national' && r.status === 'completed').map((r) => r.week_start).sort();
const week = done.at(-1);
if (!week) throw new Error('끝난 측정 주가 없습니다.');
const saved = await readFile('data/questions.json', 'utf8').then(JSON.parse).catch(() => null);
if (saved?.week === week && !process.argv.includes('--force')) { console.log(`${week} 자료가 이미 있습니다.`); process.exit(0); }

const keys = new Set(CATEGORIES);
for (const w of WORDS.slice(0, 22).concat('멀티탭')) {
  const r = await api('/categories', { q: w, limit: 5 });
  for (const c of r.categories) if (c.level >= 2 || c.parent_key) keys.add(c.key);
}
const picked = new Map();
const seen = [];
for (const key of keys) {
  try {
    const r = await api(`/categories/${key}/questions`, { limit: 200 });
    for (const q of r.questions) {
      if (q.status !== 'active' || q.region_id) continue;
      seen.push({ slug: q.slug, text: q.text, category: key });
      if ((CATEGORIES.includes(key) || WORDS.some((w) => q.text.includes(w))) && !picked.has(q.slug)) picked.set(q.slug, { slug: q.slug, text: q.text, category: key });
    }
  } catch (e) { console.warn(key, e.message); }
}
const list = [...picked.values()].slice(0, MAX_QUESTIONS);
console.log(`질문 ${list.length}개, ${week}`);

const answers = [];
for (let i = 0; i < list.length; i += 25) {
  const r = await api('/questions/results', { slugs: list.slice(i, i + 25).map((q) => q.slug).join(',') });
  for (const x of r.results) for (const a of x.responses) answers.push({
    q: x.question.slug, week: a.week_start || x.week_start, ai: x.models.find((m) => m.model_id === a.model_id)?.name || a.model_id,
    status: a.status, text: a.response_text, entities: (a.entities || []).map((e) => ({ slug: e.slug, name: e.name, rank: e.rank })),
  });
}
await mkdir('data', { recursive: true });
await writeFile('data/answers.json', JSON.stringify(answers, null, 0).replaceAll('},{"q"', '},\n{"q"'));
await writeFile('data/questions.json', JSON.stringify({ source: 'GenRank.com', week, weeks: done, fetched_at: new Date().toISOString(), questions: list, seen }, null, 1));
console.log(`답변 ${answers.length}편 저장`);

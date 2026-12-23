// GenRank.com API v2에서 콘센트에 꽂는 가전 질문(data/plug.json)의 AI 답변 원문을 받아 data/answers/<측정 주>.json에 저장한다.
// 키는 환경 변수 GENRANK_API_KEY로만 읽는다. 한 번 받은 주는 다시 받지 않는다(숫자가 바뀌지 않으므로).
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

const KEY = process.env.GENRANK_API_KEY?.trim();
if (!KEY) { console.error('GENRANK_API_KEY 환경 변수가 없습니다.'); process.exit(1); }
const BASE = 'https://www.genrank.com/api/v2';
const FIRST_WEEK = '2026-10-25';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, params = {}) {
  const url = new URL(BASE + path);
  url.searchParams.set('language', 'ko');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for (let attempt = 1; ; attempt++) {
    await sleep(2200); // 분당 30건 한도 안에서
    const res = await fetch(url, { headers: { Authorization: `Bearer ${KEY}` } });
    if (res.ok) return res.json();
    const body = await res.json().catch(() => ({}));
    if (res.status === 404) return null; // 그 주에 재지 않은 질문
    const retry = body.code === 'RATE_LIMITED' || res.status >= 500;
    if (!retry || attempt >= 4) throw new Error(`${path} ${res.status} ${body.code || ''} ${body.error || ''}`);
    await sleep(Math.min(Number(res.headers.get('retry-after') || 20), 70) * 1000);
  }
}

const { kinds } = JSON.parse(await readFile('data/plug.json', 'utf8'));
const slugs = kinds.flatMap((k) => k.questions);
const { runs } = await api('/runs', { weeks: 12 });
const weeks = [...new Set(runs.filter((r) => r.scope === 'national' && r.status === 'completed' && r.week_start >= FIRST_WEEK).map((r) => r.week_start))].sort();
if (!weeks.length) throw new Error('끝난 측정 주가 없습니다.');
await mkdir('data/answers', { recursive: true });
const have = new Set((await readdir('data/answers')).map((f) => f.replace('.json', '')));

for (const week of weeks.filter((w) => !have.has(w))) {
  const out = { source: 'GenRank.com', week, fetched_at: new Date().toISOString(), questions: [] };
  for (const slug of slugs) {
    const r = await api(`/questions/${slug}/results`, { week });
    if (!r) continue;
    out.questions.push({
      slug, text: r.question.text,
      answers: r.responses.filter((a) => a.status === 'ok' && a.response_text).map((a) => ({
        ai: r.models.find((m) => m.model_id === a.model_id)?.name || a.model_id,
        text: a.response_text,
        entities: (a.entities || []).map((e) => ({ slug: e.slug, name: e.name, rank: e.rank })),
      })),
    });
  }
  if (!out.questions.length) { console.warn(week, '받은 답이 없어 저장하지 않습니다.'); continue; }
  await writeFile(`data/answers/${week}.json`, JSON.stringify(out, null, 1));
  console.log(week, out.questions.length, '질문', out.questions.reduce((n, q) => n + q.answers.length, 0), '답변');
}

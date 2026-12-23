# 차단기 내려감

AI가 추천한 가전을 사기 전에 우리 집 멀티탭에 꽂아 보는 웹 서비스입니다.

**https://jawshwan-dev.github.io/breaker-down/**

새 전기그릴을 결제하기 전날 밤, 지금 쓰는 멀티탭에 자리가 있는지 궁금한 사람이 엽니다. 에어프라이어와 커피머신이 꽂힌 멀티탭에 그릴을 꽂으면 전선이 빨개지는데 차단기는 그대로 있습니다. 멀티탭은 보통 16A, 집 차단기는 20A라서 그렇습니다.

## 데이터에서 찾은 것

2026년 10월 25일 주부터 12월 20일 주까지 9주, 질문 21개의 AI 답변 1,384편을 셌습니다.

- 커피머신을 추천한 답 528편 중 W 숫자가 한 번이라도 나온 답은 17편, 멀티탭이나 콘센트를 말한 답은 3편입니다.
- 추천 제품 중 소비전력을 확인한 35개에서 종류가 다른 셋을 골라 16A 멀티탭에 함께 켜면, 4,139가지 중 2,505가지(61%)가 멀티탭 정격은 넘고 차단기는 내려가지 않는 구간에 들어갑니다.

세는 방법과 최신 숫자는 [찾은 것](https://jawshwan-dev.github.io/breaker-down/found/)에 있습니다.

## 실행

Node.js 22 이상만 있으면 됩니다. 설치할 패키지가 없습니다. 받은 답변이 `data/answers/`에 있어 API 키 없이도 돌아갑니다.

```
npm test
npm start        # http://localhost:8790
```

새 측정 주를 받을 때만 키가 필요합니다. 키는 환경 변수로만 읽습니다.

```
GENRANK_API_KEY=grk_... npm run collect
```

GitHub Actions가 매주 새 측정 주를 확인해 받고 GitHub Pages에 배포합니다. 키는 저장소 Secrets에 있습니다. API가 응답하지 않으면 저장해 둔 지난주 자료로 배포하고, 화면에 어느 주의 자료인지 적습니다.

## 쓴 GenRank.com API

- `GET /api/v2/runs`: 끝난 측정 주 확인
- `GET /api/v2/questions/{slug}/results`: 질문마다 AI 답변 원문, 추천된 제품

## 구조

| 파일 | 하는 일 |
|---|---|
| `data/plug.json` | 콘센트에 꽂는 가전 질문 21개 |
| `data/specs.json` | 제품별 소비전력과 확인한 곳 |
| `lib/core.mjs` | 멀티탭과 차단기 계산, 켜는 순서 |
| `lib/watts.mjs` | 답변에서 W와 멀티탭 언급을 찾는 규칙 |
| `lib/view.mjs` | 멀티탭 장면과 전류 눈금자 |
| `scripts/collect.mjs` | API에서 받아 저장 |
| `scripts/build.mjs` | 정적 페이지 생성 |
| `static/` | 스타일, 화면 동작, 공유 그림 |

## 계산 기준

- 220V, 모든 제품이 가장 세게 돌 때. 전류(A) = 소비전력(W) / 220
- 멀티탭 16A, 전열 분기 차단기 20A: [한국화재보험협회](https://www.kfpa.or.kr/webzine/202510/disaster8.html)
- 차단기는 정격의 1.13배에서 1시간 동안 끊지 않고 1.45배에서 1시간 안에 끊음: [IEC 60898-1](https://www.se.com/za/en/faqs/FA369327)
- 여유는 정격의 80%까지: [LG전자](https://www.lge.co.kr/support/solutions-20153187959242)

실제 배선과 차단기는 집마다 다릅니다. 이 계산은 참고용입니다.

## 출처

추천 제품과 AI 답변 출처: GenRank.com. AI가 많이 추천한 순서이며 품질이나 판매 순위가 아닙니다. 제품별 소비전력의 출처는 `data/specs.json`과 제품 페이지에 있습니다. 글꼴은 Google Fonts의 Do Hyeon과 IBM Plex Sans KR(OFL)입니다. 코드와 문구, 그림은 Claude(Anthropic)와 함께 만들었습니다.

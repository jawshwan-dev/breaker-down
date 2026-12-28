# 차단기 내려감

AI가 추천한 가전을 사기 전에 우리 집 멀티탭에 꽂아 보는 웹 서비스입니다.

**https://jawshwan-dev.github.io/breaker-down/**

새 전기그릴을 결제하기 전날 밤, 지금 쓰는 멀티탭에 자리가 있는지 궁금한 사람이 엽니다. 에어프라이어와 커피머신이 꽂힌 멀티탭에 그릴을 꽂으면 전선이 빨개지는데 차단기는 그대로 있습니다. 멀티탭은 보통 16A, 집 차단기는 20A라서 그렇습니다.

![휴대폰 화면 네 장. 가전 셋을 꽂아 전선이 빨개진 멀티탭, AI별 전류 비교, 아래쪽에 지금 전류가 남아 있는 제품 목록, API가 늦을 때의 안내](docs/phone.png)

![데스크톱 화면. 왼쪽에는 벽과 멀티탭이 고정되고 오른쪽에서 AI별 추천과 제품을 고른다](docs/desktop.png)

휴대폰에서는 목록을 내려도 지금 몇 A인지 아래쪽 막대에 남고, 1000px부터는 멀티탭과 목록이 두 칸으로 나뉩니다.

## 데이터에서 찾은 것

2026년 10월 25일 주부터 12월 27일 주까지 10주, 질문 21개의 AI 답변 1,510편을 셌습니다. 아래 결과는 첫 화면에 근거 링크와 함께 나옵니다.

- **한 AI 말대로 셋을 사면 멀티탭이 넘칩니다.** 한 AI가 추천한 에어프라이어, 커피머신, 전기그릴을 16A 멀티탭에 함께 꽂으면, 세 가지 모두 소비전력을 아는 42번 모두 16A를 넘었습니다. 40번은 차단기도 내려가지 않는 구간이었습니다. 이번 주는 Claude 21.4A, Gemini 21.8A, ChatGPT 20.0A, 네이버 AI탭 22.7A, 네이버 AI 브리핑 21.8A입니다. 구글 AI 개요는 소비전력을 아는 에어프라이어가 없어 두 개만 꽂은 12.0A로 따로 표시합니다.
- **멀티탭 이야기는 그릴에만 몰려 있습니다.** 전기그릴 답은 144편 중 35편이 멀티탭이나 차단기를 말했는데, 비슷하게 센 커피머신은 576편 중 1편, 드라이기는 216편 중 0편입니다.
- 추천 제품 중 소비전력을 아는 36개에서 종류가 다른 셋을 고르는 4,582가지 중 2,528가지(55%)가 멀티탭 정격은 넘고 차단기는 내려가지 않는 구간에 들어갑니다.

계산은 `lib/find.mjs`에 있고, 세는 방법과 최신 숫자는 [데이터에서 찾은 것](https://jawshwan-dev.github.io/breaker-down/found/)에 있습니다.

## 느리거나 실패하거나 비었을 때

`static/status.js`가 화면을 열 때마다 최신 자료를 확인하고, 제품 목록 위에 한 줄로 알립니다. 주소 끝의 `?test=`로 직접 볼 수 있습니다.

| 상황 | 화면에 나오는 말 | 보기 |
|---|---|---|
| 3초 넘게 느림 | 확인이 늦어지고 있습니다. 12월 27일 주 추천은 그대로 쓸 수 있습니다. | [?test=slow](https://jawshwan-dev.github.io/breaker-down/?test=slow#pick) |
| 연결 실패, 서버 오류, 12초 초과 | 새 추천을 확인하지 못했습니다. (이유) + 다시 확인 단추 | [?test=error](https://jawshwan-dev.github.io/breaker-down/?test=error#pick) |
| 빈 결과 | 이번 주 추천이 비어 있습니다. 라벨의 W를 직접 넣어 꽂아 볼 수 있습니다. | [?test=empty](https://jawshwan-dev.github.io/breaker-down/?test=empty#pick) |
| GenRank.com API 실패 | GenRank.com API 응답이 너무 늦어서 새 추천을 받지 못했습니다. | [?test=api](https://jawshwan-dev.github.io/breaker-down/?test=api#pick) |

API 실패는 `scripts/collect.mjs`가 네 번까지 다시 시도한 뒤 이유를 `data/status.json`에 남기고, 사이트는 받아 둔 가장 최근 주로 계속 돌아갑니다. 이 문구들은 `test/status.test.mjs`가 확인합니다.

## 주소

페이지 115개가 저마다 제목, 설명, 공유 그림, 정식 주소를 갖고 [사이트맵](https://jawshwan-dev.github.io/breaker-down/sitemap.xml)에 들어갑니다. `scripts/build.mjs`가 만듭니다.

| 종류 | 예시 |
|---|---|
| 제품 82개 | [/p/anbang-ultra/](https://jawshwan-dev.github.io/breaker-down/p/anbang-ultra/) |
| 종류 9개 | [/k/coffee/](https://jawshwan-dev.github.io/breaker-down/k/coffee/) |
| 질문 21개 | [/q/home-grills-best-electric-grill/](https://jawshwan-dev.github.io/breaker-down/q/home-grills-best-electric-grill/) |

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
| `lib/find.mjs` | AI별 추천 세트, 멀티탭 언급, 조합 세기 |
| `lib/watts.mjs` | 답변에서 W와 멀티탭 언급을 찾는 규칙 |
| `lib/view.mjs` | 멀티탭 장면과 전류 눈금자 |
| `scripts/collect.mjs` | API에서 받아 저장 |
| `scripts/build.mjs` | 정적 페이지 생성 |
| `static/status.js` | 느림, 실패, 빈 결과, 지난 자료 안내 |
| `static/app.js` | 꽂기, 켜는 순서, 이름표, 찾기 |
| `static/og/` | 페이지마다 다른 공유 그림 |
| `test/` | 계산, 찾은 것, 상태 안내 검사 19개 |

## 계산 기준

- 220V, 모든 제품이 가장 세게 돌 때. 전류(A) = 소비전력(W) / 220
- 멀티탭 16A, 전열 분기 차단기 20A: [한국화재보험협회](https://www.kfpa.or.kr/webzine/202510/disaster8.html)
- 차단기는 정격의 1.13배에서 1시간 동안 끊지 않고 1.45배에서 1시간 안에 끊음: [IEC 60898-1](https://www.se.com/za/en/faqs/FA369327)
- 여유는 정격의 80%까지: [LG전자](https://www.lge.co.kr/support/solutions-20153187959242)

실제 배선과 차단기는 집마다 다릅니다. 이 계산은 참고용입니다.

## 출처

추천 제품과 AI 답변 출처: GenRank.com. AI가 많이 추천한 순서이며 품질이나 판매 순위가 아닙니다. 제품별 소비전력의 출처는 `data/specs.json`과 제품 페이지에 있습니다. 글꼴은 Google Fonts의 Do Hyeon과 IBM Plex Sans KR(OFL)입니다. 코드와 문구, 그림은 Claude(Anthropic)와 함께 만들었습니다.

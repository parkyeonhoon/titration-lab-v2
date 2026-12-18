# 가상 중화 적정 실험실 + 실험 상태 기반 AI 조교 (프로토타입)

고등학교 '화학 반응의 세계' 산·염기 평형 단원의 중화 적정 탐구 수업(7차시)을 위한 웹 가상 실험실입니다.
학생은 한 페이지에 한 단계씩 진행하고, 실험실 안의 AI 조교는 정답 대신 질문으로 학생의 사고를 이끕니다.

- 실험실 주소: https://parkyeonhoon.github.io/titration-lab-v2/
- 첫 화면에서 **[학생으로 시작]** 또는 **[교사로 시작]**을 고릅니다. (프로토타입이라 로그인이 없습니다)

> ⚠️ **프로토타입 시연용입니다.** 실제 수업에 쓰기 전에는 **교사 화면 접근 제한과 학생 로그인을 반드시 추가해야 합니다.**
> 지금은 주소를 아는 사람 누구나 교사 화면(정답 확인, 기록 삭제 포함)에 들어갈 수 있습니다.

## 둘러보는 방법 (시연)

1. 첫 화면 → **[교사로 시작]** → **T1 수업 설정**에서 **[시연 데이터 넣기]**
   - 가상 학생 3명(1모둠 1·2번, 2모둠 1번)의 3차시 실험, 4차시 제출, 5차시 비교 기록이 생깁니다.
2. **T2 현황판** → 이름표를 누르면 **T4 학생 기록**(그래프, 13번 원본과 17번 최종본, AI 대화)
3. **T5 평가 관리**에서 채점 기준표와 정답 확인, **T6**에서 CSV 내려받기
4. 첫 화면 → **[학생으로 시작]** → 빈 이름표(예: 3모둠 1번)로 직접 실험해 보기

## 수업 흐름과 AI 조교

| 차시 | 페이지 | AI 조교 |
|---|---|---|
| 1 | 1 이론 학습 | 질문 모드 |
| 2 | 2 탐구 문제와 계획 | 질문 모드 |
| 3 | 3 미지 시료 → 4 표준 용액 → 5 지시약 → 6 실험대 → 7 회차 결과 → 8 기록 정리 (최대 3회차) | 질문 모드 |
| 4 | 9 데이터 고르기 → 10 점 고르기 → 11 그래프 → 12 해석 → 13 제출 | **잠금** |
| 5 | 14 AI 결과 받기 → 15 차이 찾기 → 16 수용·거부 → 17 최종 해석 제출 | 비교 모드 |
| 6 | 18 성찰 (교사가 열 때만) | 질문 모드 |
| 7 | E0~E4 수행평가 (학생마다 무작위 시료, 실험 1회) | **잠금** |

- 교사는 **T3 진행 제어**에서 차시 열기·잠그기, AI 조교 켜기·끄기, 성찰·평가 모드를 바꿉니다.
- 13번(4차시 원본)은 제출 후 절대 바뀌지 않고, 17번 최종 해석은 따로 저장됩니다.

## 구성

| 구성 | 내용 |
|---|---|
| 화면 | HTML, CSS, 바닐라 JavaScript (빌드 없음), GitHub Pages |
| 서버 | Cloudflare Worker (`worker/`) — 저장 API, pH 계산, AI 중계 |
| 저장 | Cloudflare D1 (`worker/schema.sql`) — 개인정보(이름 등)는 저장하지 않음 |
| AI | OpenAI API (모델: `worker/wrangler.toml`의 `AI_MODEL`) — Worker에서만 호출 |

```
index.html, css/, js/        학생·교사 화면 (js/pages/p*.js, e*.js, t*.js)
js/chem.js                   pH 계산 모델 (전하 균형식)
worker/worker.js, demo.js    Cloudflare Worker
worker/schema.sql            D1 테이블
tests/*.test.mjs             node 테스트
AGENTS.md                    AI 코딩 에이전트용 규칙
```

## 보안과 비용

- **정답(미지 시료의 정체·농도)은 서버(D1)에만** 있습니다. 학생 화면은 pH 값 표만 받고, AI 조교에게도 보내지 않습니다.
- API 키는 Worker의 비밀 값(Secret)에만 있습니다. 저장소에는 없습니다.
  ```
  cd worker
  npx wrangler secret put API_KEY
  ```
- 남용 방지: 이름표 하나당 AI 질문 **1분 6회**, 서버 전체 **하루 500회**(`DAILY_AI_LIMIT`).
- **API 제공사 콘솔에서 월 사용 한도를 꼭 설정하세요.** (OpenAI: platform.openai.com → Settings → Limits)
- 요청은 `ALLOWED_ORIGIN`(실험실 주소)에서 온 것만 받습니다.

## 가상 실험실 모델의 한계

- 25 °C, 활동도 보정 없는 이상 용액으로 pH를 계산합니다. 1가 산(염산, 폼산, 아세트산)만 다룹니다.
- 뷰렛 꼭지 조작, 흔들어 섞기 같은 **손 조작은 연습할 수 없습니다.**
- 실제 실험의 다양한 오차는 재현하지 못하고, 교사가 켜면 작은 측정 오차(pH ±0.02, 눈금 ±0.02 mL)만 더해집니다.
- 그래서 6차시에 실제 적정 실험 영상과 비교하는 활동을 둡니다.

## 직접 설치하기 (처음 한 번)

```
cd worker
npx wrangler login
npx wrangler d1 create titration_lab_v2        # 나온 database_id를 wrangler.toml에 넣기
npx wrangler d1 execute titration_lab_v2 --remote --file=schema.sql
npx wrangler secret put API_KEY
npx wrangler deploy                             # 나온 주소를 js/config.js의 workerUrl에 넣기
```

GitHub 저장소 Settings → Pages → Branch `main`, 폴더 `/ (root)`로 화면을 공개합니다.

## 테스트

```
node tests/chem.test.mjs      # pH 계산을 교과서 값과 비교
node tests/flow.test.mjs      # 페이지 이동, 차시 잠금, 제출 잠금, 평가 1회 제한
node tests/worker.test.mjs    # 서버: 잠금 페이지 AI 거절, 정답 미전송, 제출 잠금 (Node 22.13 이상)
```

# 요즘랭킹 (YOJEUM RANKING)

요즘 뜨는 밈·문화·먹거리·디저트·카페·핫플을 분야별 순위로 보여 주고, 누구나 하루 한 표를 보태는 랭킹 플랫폼입니다.
운영: 주식회사 블랭크 · 사이트 https://yojeumranking.naadaa87.workers.dev

## 구조

- **Cloudflare Workers + D1** 한 개로 돌아갑니다. GitHub `main`에 올리면 Cloudflare가 `npm run build` → `npx wrangler deploy`로 자동 배포합니다.
- 홈·순위·항목·랭킹몰·외국어 순위 페이지, `llms.txt`, 사이트맵, RSS, 공개 API는 **Worker가 요청 때 최신 판으로 그립니다**(60초 캐시).
- 놀이터·제보센터·커뮤니티·회원·안내 문서는 빌드 때 `public/`에 정적 HTML로 만들어집니다.
- D1 표는 처음 요청 때 자동으로 만들어지고, `content/rankings.mjs`의 첫 순위 자료(분야 6, 순위 13, 항목 96)가 들어갑니다. 관리 화면에서 고친 항목은 이후 자료 파일을 고쳐도 덮어쓰지 않습니다.

## 순위 계산(요즘지수)

`(검색 관심 × 비중 + 투표 × 비중 + 사이트 반응 × 비중) ÷ 쓴 비중의 합` — 기본 40·40·20, 순위마다 다르게 둘 수 있습니다.

- 검색 관심: 네이버 데이터랩(키가 있을 때, 아침판에 받아 옴). 키가 없으면 공개 자료로 매긴 **편집부 기준값**을 쓰고 화면에 그렇게 표시합니다.
- 투표: 순위마다 하루 한 표, 회원 2표·비회원 1표, 최근 7일. 기본 20표가 모이기 전에는 계산에서 뺍니다. 같은 곳에서 하루 5표가 넘는 비회원 표는 보류됩니다.
- 사이트 반응: 조회·저장(×3)·한줄평(×5)·공유(×4)·월드컵 우승(×2).
- 광고·랭킹몰·제보·회원 등급은 계산에 넣지 않고, 관리 화면에도 순위를 손으로 바꾸는 기능이 없습니다.

## 하루 세 번 갱신(Cron, UTC)

| cron | 한국 시간 | 하는 일 |
|---|---|---|
| `0 22 * * *` | 07:00 | 아침판 + 데이터랩 수집 + (월요일) 1위 맞히기 채점 |
| `0 9 * * *` | 18:00 | 저녁판 |
| `0 14 * * *` | 23:00 | 밤판 |
| `0 18 * * *` | 03:00 | 오래된 기록 정리 |

에디터 봇(Claude 정기 점검)은 `BOT_KEY`로 `/api/bot/state`를 읽고 `/api/bot/queue`에 **제안만** 올립니다. 운영자가 관리 화면 ‘검토 대기함’에서 승인해야 반영됩니다.

## Cloudflare에 넣을 비밀 값 (Settings → Variables and Secrets → Secret)

저장소에는 절대 적지 마세요.

| 이름 | 용도 |
|---|---|
| `ADMIN_KEY` | 관리 화면(/admin) 비밀번호 — **꼭 넣기** |
| `BOT_KEY` | 에디터 봇 제안 키 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | 구글 로그인 (콜백 `/auth/google/callback`) |
| `KAKAO_REST_KEY`, `KAKAO_CLIENT_SECRET` | 카카오 로그인 (콜백 `/auth/kakao/callback`) |
| `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` | 네이버 데이터랩 검색어 트렌드 |
| `RESEND_API_KEY`, `MAIL_FROM` | 제보 확인·비밀번호 재설정 메일 |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` | 제보 양식 자동 입력 방지(선택) |

## 한눈에 랭킹(/lists)

매일 오전 10시·오후 5시에 새 판을 올립니다. 글은 `content/editions/날짜-am|pm.json`, 방법은 `docs/한눈에랭킹-발행-가이드.md`, 도구는 `scripts/lists/`(cards.py 카드 이미지, check.mjs 검사, ping.mjs 배포 확인·IndexNow).

## 자주 고치는 곳

- 첫 순위 자료: `content/rankings.mjs` · 패밀리 서비스: `content/family.mjs`
- 점수·등급·뱃지·게시판: `content/levels.mjs` · 놀이 문제: `content/play.mjs`
- 검색엔진 소유 확인 값: `site.config.mjs` → `verify`
- 디자인: `public/css/yozm.css` (흰 바탕 + 바이올렛 #5B3DF5)

## AI·검색 노출

robots.txt(검색·AI 봇 이름별 허용), 사이트맵(hreflang), RSS, 구조화 데이터(ItemList·Dataset·FAQPage·BreadcrumbList), 순위·항목 주소 끝 `.md`(또는 `Accept: text/markdown`), `/llms.txt`, `/api/v1/*` 공개 API와 `/openapi.json`, AI 비서 제보 API(`POST /api/v1/submissions`), IndexNow.

## 로컬에서 보기

```
npm install
npm run build
npx wrangler dev
```

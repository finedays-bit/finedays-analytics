<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 파인데이즈 매출 분석기에서 일하는 법

읽는 순서: `README.md` → 기획은 `~/do-better-workspace-v2/10-projects/15-파인데이즈-매출분석기/webapp-prd.md`,
진행 상황은 같은 폴더 `progress.md`.

## Node

`nvm use` (`.nvmrc` = 22). 기본 node 가 18이라 그냥 실행하면 안 돈다.

## 이 앱은 "없는 것을 만들지 않는" 것이 전부다

숫자를 더 보여주려다 없는 것을 지어내면, 그 숫자가 몇 주 뒤에 사실처럼 인용된다.
아래는 전부 **한 번씩 실제로 틀렸다가 고친 것**이다. 모르고 "개선"하면 다시 틀린다.

- **영수증번호가 없으면 객단가를 만들지 않는다.** 줄 수로 나눠서 객단가라고 부르지 않는다.
  `summarize()` 가 `null` 을 돌려주고 화면은 왜 비었는지를 적는다
- **연령·성별은 POS 에서 나오지 않는다.** 추정해서 채우지 않는다. 대신 시간대·객단가·
  장바구니·연관구매로 손님을 본다
- **월 합계표는 월 단위로만 쓴다.** `Upload.granularity === "month"` 인 줄은 주간·요일·
  시간대·객단가 화면이 쓰지 않는다(`loadDept` 의 `dayLines`). 쓰면 그 달 1일에 전부 몰린
  그림이 나오는데, 그건 사실이 아니라 파일 형식의 그림자다
- **같은 길이끼리 비교한다.** 이번 주가 2일치면 지난주도 2일치만 본다(`comparablePrevWeek`).
  안 지켰을 때 멀쩡한 주가 −82.8% 로 나왔다
- **끝난 주만 추세로 쓴다.** 진행 중인 주를 "3주 연속" 판정에 넣으면 멀쩡한 상품이 전부
  식는 것으로 잡힌다

## 권한은 화면이 아니라 서버가 막는다

데이터를 읽는 자리의 **첫 줄**이 `requireUser()` · `requireDept()` · `requireOwner()` 여야 한다.
`loadDept()` 가 그 역할을 겸한다 — 부서를 판정하기 전에 세션을 본다.

판정 기준은 이것이다: **직원 PIN 으로 소정님 화면 주소를 직접 쳤을 때 응답 본문에 숫자가
나가지 않는가.** 작가·매입처별 매출은 화면에서 빼는 것이 아니라 `canSeeVendors` 가 false 면
`byVendor()` 를 아예 부르지 않는다.

로그인은 운영앱(`~/finedays-ops`)의 `staff` 테이블과 PIN 을 그대로 쓴다. 직원이 앱마다 다른
번호를 외우지 않게. 쿠키 이름만 다르다(`fda_session`).

## 저장소 드라이버가 둘이다

`lib/store/local.ts`(파일 한 장)와 `lib/store/supabase.ts` 가 같은 인터페이스를 구현한다.
**한쪽만 고치면 로컬과 배포에서 동작이 갈린다.** 로직을 바꾸면 둘 다 고친다.

환경변수가 있으면 Supabase 를 쓰고, production 에서 없으면 켜지지 않고 죽는다 —
Vercel 은 파일시스템이 읽기 전용이라 로컬 드라이버로 올리면 업로드가 조용히 사라진다.

## 엑셀

`XLSX.read(..., { raw: true })`. **`cellDates` 를 켜지 않는다.** SheetJS 가 `"2026-01"` 같은 값을
날짜로 추측하면서 로컬 시간대만큼 밀린 시리얼을 만들고, 그러면 모든 거래가 오전 9시에 일어난
것이 된다. 실제로 그렇게 됐었다.

열 이름을 코드에 박지 않는다. `/upload` 화면에서 사람이 고르고 POS 이름별로 저장한다.
`lib/parse.ts` 의 `HINTS` 는 첫 추천일 뿐이다 — 구체적인 이름을 앞에 둔다. `수량`을 먼저 두면
심포니 프로의 `매입수량`이 먼저 걸려 매출이 매입으로 둔갑한다.

## 날짜

`soldAt` 은 `"YYYY-MM-DDTHH:mm"` **문자열**이고 한국 시간이다. `Date` 로 바꿔 담지 않는다 —
어딘가에서 UTC 로 한 번 더 돌아 시간대가 밀린다. `lib/date.ts` 를 쓰고 `new Date().getDate()`
같은 것을 직접 쓰지 않는다.

## 확인

```bash
npm run typecheck && npm run build
npm run dev            # 환경변수가 없으면 파일 저장소 + 샘플 데이터로 뜬다
npm run load -- --file "…" --dept MD --pos "심포니 프로" --month 2026-06
```

로컬 개발 계정은 `소정 (개발용)` / `문구 직원` / `브런치 직원`, PIN 은 전부 `0000` 이다.
`lib/store/local.ts` 에만 있고 배포에는 없다.

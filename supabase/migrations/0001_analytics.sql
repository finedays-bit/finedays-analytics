-- 파인데이즈 매출 분석기 스키마
-- 원본: ~/do-better-workspace-v2/10-projects/15-파인데이즈-매출분석기/webapp-prd.md 4장
--
-- 운영앱(finedays-ops)과 **같은 Supabase 프로젝트**에 올린다.
-- 로그인은 운영앱의 `staff` 테이블을 그대로 쓴다 — 직원이 앱마다 다른 번호를 외우지 않게.
-- 그래서 여기서는 staff 를 만들지 않고, 분석기 전용 테이블 세 개만 더한다.
--
-- 실행: Supabase 대시보드 → SQL Editor 에 이 파일 전체를 붙여넣고 Run.

-- ── 업로드 1건 ──────────────────────────────────────────
-- 리포트의 모든 숫자에 "어느 파일 · 어느 기간 · 몇 행"을 붙이기 위한 기록.
-- 사본을 사본이라고 표시하는 자리다.
create table if not exists analytics_upload (
  id           uuid primary key default gen_random_uuid(),
  department   department not null,          -- 운영앱이 만든 enum 을 그대로 쓴다 (MD / FNB)
  file_name    text not null,
  sheet_name   text not null,
  row_count    int  not null,
  from_date    date not null,                -- 파일명이 아니라 실제 행에서 뽑은 기간
  to_date      date not null,
  -- 'day'   = 거래일(시)이 줄마다 있다. 주간·시간대 분석이 된다
  -- 'month' = 상품별 월 합계표다. 달 안에서는 아무것도 구분되지 않는다
  granularity  text not null default 'day' check (granularity in ('day', 'month')),
  mapping      jsonb not null,               -- 이 파일의 열 → 우리 필드
  skipped      jsonb not null default '[]',  -- 버린 행과 이유. 조용히 버리지 않는다
  uploaded_by  uuid references staff (id) on delete set null,
  uploaded_at  timestamptz not null default now()
);
create index if not exists analytics_upload_dept_idx
  on analytics_upload (department, from_date desc);

-- ── 거래 1줄 ────────────────────────────────────────────
-- 이 테이블이 앱의 전부다. 집계는 매번 계산하고 저장해두지 않는다 —
-- 미리 합쳐두면 매핑을 고쳤을 때 옛 숫자가 남는다.
create table if not exists analytics_sale_line (
  id              bigint generated always as identity primary key,
  upload_id       uuid not null references analytics_upload (id) on delete cascade,
  department      department not null,
  -- 한국 시간 문자열 "YYYY-MM-DDTHH:mm" 을 그대로 담는다.
  -- timestamptz 로 바꾸면 어디선가 UTC 로 한 번 더 돌아 시간대가 밀린다.
  -- 실제로 SheetJS 가 그렇게 밀린 값을 만들어 모든 거래가 오전 9시가 된 적이 있다.
  sold_at         text not null,
  receipt_no      text,        -- 없으면 객단가·장바구니·연관구매를 계산하지 않는다
  member_no       text,        -- 없으면 재구매를 계산하지 않는다
  product_code    text,
  product_name    text not null,
  vendor          text,        -- 문구는 작가·매입처. F&B 는 비어 있다
  category        text,
  qty             int  not null,
  amount          bigint not null,
  discount        bigint,
  channel         text,        -- F&B 전용. 매장 / 배달
  payment_method  text,
  stock           int          -- 문구 POS 에만 있는 열
);
create index if not exists analytics_line_dept_date_idx
  on analytics_sale_line (department, sold_at);
create index if not exists analytics_line_upload_idx
  on analytics_sale_line (upload_id);
create index if not exists analytics_line_product_idx
  on analytics_sale_line (department, product_name);

-- ── POS 별 열 매핑 ──────────────────────────────────────
-- 한 번 고르면 다음 업로드에서 자동으로 붙는다.
-- 심포니 프로와 이지포스는 양식이 다르고, 양식은 언젠가 바뀐다.
create table if not exists analytics_mapping (
  pos_name    text primary key,
  mapping     jsonb not null,
  updated_at  timestamptz not null default now()
);

-- ── RLS ─────────────────────────────────────────────────
-- 서버가 service role 키로만 붙고 브라우저에는 Supabase 키를 내려보내지 않는다.
-- 정책을 따로 만들지 않으므로, 켜두면 anon 키로는 아무것도 못 읽는다.
alter table analytics_upload    enable row level security;
alter table analytics_sale_line enable row level security;
alter table analytics_mapping   enable row level security;

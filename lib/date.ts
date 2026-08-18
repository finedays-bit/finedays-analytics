// 날짜는 항상 한국 시간이다. soldAt 은 "YYYY-MM-DDTHH:mm" 문자열이고
// 여기서 시간대 변환을 하지 않는다 — 자르고 붙일 뿐이다.
// 운영앱 src/lib/date.ts 와 같은 규칙.

export const dateOf = (soldAt: string) => soldAt.slice(0, 10);
export const hourOf = (soldAt: string) => Number(soldAt.slice(11, 13));

/** 0=월 … 6=일. 한 주는 월요일에 시작한다 */
export function weekdayOf(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export const WEEKDAY_LABEL = ["월", "화", "수", "목", "금", "토", "일"];

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** 그 날짜가 속한 주(월~일)의 시작일 */
export const weekStart = (ymd: string) => addDaysYmd(ymd, -weekdayOf(ymd));
export const weekEnd = (ymd: string) => addDaysYmd(weekStart(ymd), 6);

export const monthStart = (ymd: string) => ymd.slice(0, 7) + "-01";
export function monthEnd(ymd: string): string {
  const [y, m] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

export const shiftDays = addDaysYmd;

export function shiftMonths(ymd: string, months: number): string {
  const [y, m] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  return t.toISOString().slice(0, 7) + "-01";
}

/** 두 날짜 사이의 모든 날 (양끝 포함) */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDaysYmd(d, 1)) out.push(d);
  return out;
}

/** 오늘 (한국 시간) */
export function todayKst(): string {
  const now = new Date();
  const kst = new Date(now.getTime() + (now.getTimezoneOffset() + 540) * 60000);
  return `${kst.getFullYear()}-${String(kst.getMonth() + 1).padStart(2, "0")}-${String(kst.getDate()).padStart(2, "0")}`;
}

export const fmtWon = (n: number) => n.toLocaleString("ko-KR") + "원";
export const fmtNum = (n: number) => n.toLocaleString("ko-KR");

export function fmtRange(from: string, to: string) {
  return `${from.slice(5).replace("-", ".")} – ${to.slice(5).replace("-", ".")}`;
}

/** 증감률. 이전 기간이 0이면 퍼센트를 만들지 않는다 (0에서 나눈 값을 지어내지 않는다) */
export function pctChange(now: number, prev: number): number | null {
  if (prev === 0) return null;
  return ((now - prev) / prev) * 100;
}

/**
 * 같은 길이끼리 비교하기 위한 직전 기간.
 * 이번 주가 2일치인데 지난주 7일치와 비교하면 언제나 폭락으로 보인다.
 */
export function comparablePrevWeek(from: string, to: string) {
  const len = daysBetween(from, to).length;
  const pf = addDaysYmd(from, -7);
  return { from: pf, to: addDaysYmd(pf, len - 1) };
}

/** 달도 마찬가지. 15일까지 왔으면 지난달도 15일까지만 본다 */
export function comparablePrevMonth(from: string, to: string) {
  const len = daysBetween(from, to).length;
  const pf = shiftMonths(from, -1);
  const pEnd = monthEnd(pf);
  const want = addDaysYmd(pf, len - 1);
  return { from: pf, to: want > pEnd ? pEnd : want };
}

/** 받침이 있으면 앞의 것, 없으면 뒤의 것. "엽서이(가)" 같은 문장을 안 쓰기 위해 */
export function josa(word: string, pair: "이/가" | "은/는" | "을/를"): string {
  const [withBatchim, without] = pair.split("/");
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return without;
  return (code - 0xac00) % 28 > 0 ? withBatchim : without;
}

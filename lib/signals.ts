// "그래서 다음 주에 뭘 할까" — 눈에 띈 것을 짚어주는 데까지가 이 파일의 일이다.
//
// 모델이 감으로 조언하게 두지 않는다. 규칙으로 뽑고, 신호마다 어느 숫자에서
// 나왔는지를 함께 낸다. 판단은 소정님이 한다.
// 규칙 표는 PRD 6장에 있다.

import type { Department, SaleLine } from "./types";
import { dateOf, fmtNum, fmtWon, josa, shiftDays, weekEnd, weekStart, WEEKDAY_LABEL } from "./date";
import {
  associations,
  byProduct,
  hourWeekdayHeatmap,
  slice,
  summarize,
  ticketDistribution,
  hasStock,
  type Period,
} from "./analytics";

export type Signal = {
  kind: string;
  /** 화면에 굵게 나가는 한 줄 */
  headline: string;
  /** 이 숫자가 어디서 나왔는지 */
  basis: string;
  tone: "up" | "down" | "flat";
};

/** 상품별 주간 시계열. 뜨는 것·식는 것 판정의 재료 */
function weeklySeries(lines: SaleLine[], weeks: string[]) {
  const map = new Map<string, { name: string; stock?: number; qty: number[]; amount: number[] }>();
  const idx = new Map(weeks.map((w, i) => [w, i]));
  for (const l of lines) {
    const w = weekStart(dateOf(l.soldAt));
    const i = idx.get(w);
    if (i == null) continue;
    const key = l.productCode || l.productName;
    let e = map.get(key);
    if (!e)
      map.set(
        key,
        (e = {
          name: l.productName,
          stock: l.stock,
          qty: Array(weeks.length).fill(0),
          amount: Array(weeks.length).fill(0),
        })
      );
    e.qty[i] += l.qty;
    e.amount[i] += l.amount;
    if (l.stock != null) e.stock = l.stock;
  }
  return map;
}

const strictlyUp = (a: number[]) => a.every((v, i) => i === 0 || v > a[i - 1]);
const strictlyDown = (a: number[]) => a.every((v, i) => i === 0 || v < a[i - 1]);

/** 상품별 월 시계열. 날짜가 없는 월 합계표에서도 추세는 볼 수 있다 */
function monthlySeries(lines: SaleLine[], months: string[]) {
  const map = new Map<string, { name: string; qty: number[]; amount: number[] }>();
  const idx = new Map(months.map((m, i) => [m, i]));
  for (const l of lines) {
    const i = idx.get(l.soldAt.slice(0, 7));
    if (i == null) continue;
    const key = l.productCode || l.productName;
    let e = map.get(key);
    if (!e)
      map.set(key, (e = { name: l.productName, qty: Array(months.length).fill(0), amount: Array(months.length).fill(0) }));
    e.qty[i] += l.qty;
    e.amount[i] += l.amount;
  }
  return map;
}

export type SignalInput = {
  all: SaleLine[];
  /** 날짜가 줄마다 있는 것만. 비어 있으면 주간·시간대 규칙을 아예 돌리지 않는다 */
  dayLines?: SaleLine[];
  department: Department;
  period: Period;
  prevPeriod: Period;
  /** 월간 목표. F&B 만 있다 */
  monthlyGoal?: number;
};

export function buildSignals({
  all,
  dayLines,
  department,
  period,
  prevPeriod,
  monthlyGoal,
}: SignalInput): Signal[] {
  const out: Signal[] = [];
  const day = dayLines ?? all;
  const cur = slice(all, period);
  const prev = slice(all, prevPeriod);
  if (cur.length === 0) return out;

  // 날짜가 줄마다 없는 파일(월 합계표)만 있을 때 — 볼 수 있는 것은 달 단위 추세뿐이다
  if (day.length === 0) {
    const months = [...new Set(all.map((l) => l.soldAt.slice(0, 7)))].sort();
    if (months.length >= 3) {
      const last3 = months.slice(-3);
      const series = monthlySeries(all, last3);
      const rising: { name: string; qty: number[] }[] = [];
      const falling: { name: string; qty: number[] }[] = [];
      for (const e of series.values()) {
        if (strictlyUp(e.qty) && e.qty[2] >= 5) rising.push({ name: e.name, qty: e.qty });
        if (strictlyDown(e.qty) && e.qty[0] >= 5) falling.push({ name: e.name, qty: e.qty });
      }
      const note = last3.join(" → ");
      for (const p of rising.sort((a, b) => b.qty[2] - a.qty[2]).slice(0, 4))
        out.push({
          kind: "뜨는 것",
          headline: `${p.name}${josa(p.name, "이/가")} 3개월 연속 올랐습니다`,
          basis: `월 수량 ${p.qty.join(" → ")}개 · ${note}`,
          tone: "up",
        });
      for (const p of falling.sort((a, b) => b.qty[0] - a.qty[0]).slice(0, 4))
        out.push({
          kind: "식는 것",
          headline: `${p.name}${josa(p.name, "이/가")} 3개월 연속 내렸습니다`,
          basis: `월 수량 ${p.qty.join(" → ")}개 · ${note}`,
          tone: "down",
        });
    } else {
      out.push({
        kind: "데이터",
        headline: "달이 3개는 있어야 추세를 말할 수 있습니다",
        basis: `지금 올라온 달: ${months.join(", ") || "없음"}. 두 달까지는 증감만 보고 추세라고 부르지 않습니다`,
        tone: "flat",
      });
    }
    if (monthlyGoal && department === "FNB") out.push(...goalSignal(all, period, monthlyGoal));
    return out;
  }

  // ── 빈 시간대 ─────────────────────────────────────────
  // 최근 4주를 놓고 본다. 한 주만 보면 그날 하루 사정에 흔들린다
  const recent4 = slice(day, { from: shiftDays(period.to, -27), to: period.to });
  const heat = hourWeekdayHeatmap(recent4);
  if (heat.mean > 0) {
    // 영업 전·후 시간을 "비어 있다"고 말하면 쓸모가 없다.
    // 그래서 전체 평균이 아니라 **그 시간대의 다른 요일 평균**과 견준다 —
    // 다른 요일에는 손님이 오는 시간인데 이 요일만 비어 있을 때가 신호다.
    const hourMean = new Map<number, number>();
    for (const h of heat.hours) {
      const row = heat.cells.filter((c) => c.hour === h);
      hourMean.set(h, row.reduce((s, c) => s + c.perDay, 0) / (row.length || 1));
    }
    const dead = heat.cells
      .filter((c) => {
        const hm = hourMean.get(c.hour) ?? 0;
        // 그 시간대 자체가 장사가 되는 시간이어야 하고 (영업시간 판정),
        // 그 안에서 이 요일만 확연히 낮아야 한다
        return c.occurrences >= 3 && hm >= heat.mean * 0.5 && c.perDay < hm * 0.35;
      })
      .sort((a, b) => a.perDay / (hourMean.get(a.hour) || 1) - b.perDay / (hourMean.get(b.hour) || 1))
      .slice(0, 3);
    for (const c of dead) {
      const hm = hourMean.get(c.hour) ?? 0;
      const ratio = hm ? Math.round((c.perDay / hm) * 100) : 0;
      out.push({
        kind: "빈 시간대",
        headline: `${WEEKDAY_LABEL[c.weekday]} ${c.hour}시대가 비어 있습니다 (다른 요일 같은 시간의 ${ratio}%)`,
        basis: `최근 4주 · 그 칸 하루 평균 ${fmtWon(c.perDay)} / ${c.hour}시대 전체 요일 평균 ${fmtWon(Math.round(hm))}`,
        tone: "down",
      });
    }
  }

  // ── 뜨는 것 / 식는 것 ─────────────────────────────────
  // 끝나지 않은 주를 넣으면 멀쩡한 상품이 전부 "식는 것"으로 잡힌다.
  // 화요일에 보면 그 주는 2일치이므로 언제나 직전 주보다 작다.
  let w0 = weekStart(period.to);
  if (weekEnd(w0) > period.to) w0 = shiftDays(w0, -7);
  const weeks = [shiftDays(w0, -21), shiftDays(w0, -14), shiftDays(w0, -7), w0];
  const weekNote = `${weeks[1].slice(5)}~ 주부터 ${w0.slice(5)}~ 주까지 (끝난 주만)`;
  const series = weeklySeries(day, weeks);

  // 재고는 문구에만 있는 개념이다. F&B POS 에는 현재고 열이 없다 —
  // 재고를 조건으로 걸면 브런치 쪽에서는 이 신호가 아예 안 나온다.
  const stockKnown = hasStock(all);
  const rising: { name: string; qty: number[] }[] = [];
  const falling: { name: string; qty: number[]; stock?: number }[] = [];
  for (const e of series.values()) {
    const last3 = e.qty.slice(1);
    if (strictlyUp(last3) && last3[2] >= 5) rising.push({ name: e.name, qty: e.qty });
    if (strictlyDown(last3) && last3[0] >= 3 && (!stockKnown || (e.stock ?? 0) > 0))
      falling.push({ name: e.name, qty: e.qty, stock: stockKnown ? e.stock : undefined });
  }
  for (const p of rising.sort((a, b) => b.qty[3] - a.qty[3]).slice(0, 3)) {
    out.push({
      kind: "뜨는 것",
      headline: `${p.name}${josa(p.name, "이/가")} 3주 연속 올랐습니다`,
      basis: `주간 수량 ${p.qty.slice(1).join(" → ")}개 · ${weekNote}`,
      tone: "up",
    });
  }
  for (const p of falling.sort((a, b) => b.qty[1] - a.qty[1]).slice(0, 3)) {
    out.push({
      kind: "식는 것",
      headline:
        p.stock != null
          ? `${p.name}${josa(p.name, "이/가")} 3주 연속 내렸고 재고가 ${p.stock}점 남았습니다`
          : `${p.name}${josa(p.name, "이/가")} 3주 연속 내렸습니다`,
      basis: `주간 수량 ${p.qty.slice(1).join(" → ")}개 · ${weekNote}`,
      tone: "down",
    });
  }

  // ── 죽은 재고 ─────────────────────────────────────────
  if (hasStock(all)) {
    const cut = shiftDays(period.to, -55); // 8주
    const lastSold = new Map<string, string>();
    const stocks = new Map<string, { name: string; stock: number }>();
    for (const l of all) {
      const key = l.productCode || l.productName;
      const d = dateOf(l.soldAt);
      if (!lastSold.has(key) || d > lastSold.get(key)!) lastSold.set(key, d);
      if (l.stock != null) stocks.set(key, { name: l.productName, stock: l.stock });
    }
    const dead = [...stocks.entries()].filter(
      ([k, v]) => v.stock > 0 && (lastSold.get(k) ?? "0000-00-00") < cut
    );
    if (dead.length > 0) {
      out.push({
        kind: "죽은 재고",
        headline: `${dead.length}종이 8주째 팔리지 않았고 재고가 남아 있습니다`,
        basis: `${cut} 이후 판매 0 · 재고 합계 ${fmtNum(dead.reduce((s, [, v]) => s + v.stock, 0))}점 — ${dead
          .slice(0, 3)
          .map(([, v]) => v.name)
          .join(", ")}${dead.length > 3 ? " 외" : ""}`,
        tone: "down",
      });
    }
  }

  // ── 붙어 다니는 조합 ─────────────────────────────────
  const pairs = associations(slice(day, period), 3, 3);
  if (pairs && pairs.length > 0) {
    for (const p of pairs.filter((x) => (x.lift ?? 0) > 1.2).slice(0, 2)) {
      out.push({
        kind: "함께 산 조합",
        headline: `${p.a} + ${p.b}${josa(p.b, "이/가")} 같은 영수증에 ${p.count}번 함께 올랐습니다`,
        basis: `전체 영수증의 ${p.support.toFixed(1)}% · 우연히 겹칠 확률보다 ${p.lift!.toFixed(1)}배`,
        tone: "up",
      });
    }
  }

  // ── 객단가 이동 ───────────────────────────────────────
  const tdNow = ticketDistribution(slice(day, period));
  const tdPrev = ticketDistribution(slice(day, prevPeriod));
  // 표본이 작으면 비중은 쉽게 흔들린다. 양쪽 다 최소 건수를 넘겨야 말한다
  if (tdNow && tdPrev && tdPrev.total >= 30 && tdNow.total >= 30) {
    const moved = tdNow.counts
      .map((c, i) => ({ label: c.label, diff: c.share - tdPrev.counts[i].share }))
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0];
    if (moved && Math.abs(moved.diff) >= 5) {
      out.push({
        kind: "객단가 이동",
        headline: `${moved.label}원 영수증 비중이 ${moved.diff > 0 ? "늘었습니다" : "줄었습니다"} (${moved.diff > 0 ? "+" : ""}${moved.diff.toFixed(1)}%p)`,
        basis: `이번 기간 영수증 ${fmtNum(tdNow.total)}건 vs 지난 기간 ${fmtNum(tdPrev.total)}건`,
        tone: moved.diff > 0 ? "flat" : "down",
      });
    }
  }

  // ── 목표 격차 ─────────────────────────────────────────
  if (monthlyGoal && department === "FNB") out.push(...goalSignal(all, period, monthlyGoal));

  return out;
}

/**
 * 목표 대비. 달이 끝나지 않았으면 남은 날을 지금 페이스로 채워 넣어 본다.
 * 월 합계표만 있을 때는 페이스를 계산하지 않는다 — 그 달이 며칠까지의 숫자인지 파일이 말해주지 않는다.
 */
function goalSignal(all: SaleLine[], period: Period, monthlyGoal: number): Signal[] {
  const mStart = period.to.slice(0, 7) + "-01";
  const s = summarize(slice(all, { from: mStart, to: period.to }));
  if (s.amount === 0) return [];

  const dayOfMonth = Number(period.to.slice(8, 10));
  const daysInMonth = new Date(Number(period.to.slice(0, 4)), Number(period.to.slice(5, 7)), 0).getDate();
  const complete = dayOfMonth >= daysInMonth;
  const pace = complete ? s.amount : Math.round((s.amount / dayOfMonth) * daysInMonth);
  const gap = monthlyGoal - pace;

  return [
    {
      kind: "목표",
      headline: complete
        ? gap > 0
          ? `${mStart.slice(0, 7)} 실적 ${fmtWon(s.amount)}. 목표까지 ${fmtWon(gap)} 모자랐습니다`
          : `${mStart.slice(0, 7)} 실적 ${fmtWon(s.amount)}. 목표를 ${fmtWon(-gap)} 넘었습니다`
        : gap > 0
          ? `이번 달 페이스면 ${fmtWon(pace)}. 목표까지 ${fmtWon(gap)} 모자랍니다`
          : `이번 달 페이스면 ${fmtWon(pace)}. 목표를 ${fmtWon(-gap)} 넘습니다`,
      basis: complete
        ? `${mStart}~${period.to} · 목표 ${fmtWon(monthlyGoal)}`
        : `${mStart}~${period.to} 실적 ${fmtWon(s.amount)} ÷ ${dayOfMonth}일 × ${daysInMonth}일 · 목표 ${fmtWon(monthlyGoal)}`,
      tone: gap > 0 ? "down" : "up",
    },
  ];
}

/**
 * 2026년 브런치 목표 1.08억 / 12 = 월 900만.
 * 출처: 노션 `[전사] 파인데이즈 업무 소통` 2026-01-02 글 (김광호),
 * `30-knowledge/00-wiki/파인데이즈-F&B-운영.md` 경유.
 * 문구(MD)는 기록된 목표가 없어서 넣지 않는다.
 */
export const FNB_MONTHLY_GOAL = 9_000_000;

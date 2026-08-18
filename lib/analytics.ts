// 리포트에 들어가는 모든 숫자는 여기서 나온다.
//
// 원칙 하나: 없는 것은 계산하지 않는다.
// 영수증번호가 없으면 객단가·장바구니·연관구매는 null 을 돌려주고,
// 화면은 "이 리포트는 영수증번호가 있어야 나옵니다"를 띄운다. 지어내지 않는다.

import type { SaleLine } from "./types";
import { dateOf, hourOf, weekdayOf, pctChange } from "./date";

export type Period = { from: string; to: string };

export const inPeriod = (l: SaleLine, p: Period) => {
  const d = dateOf(l.soldAt);
  return d >= p.from && d <= p.to;
};

export const slice = (lines: SaleLine[], p: Period) => lines.filter((l) => inPeriod(l, p));

// ── 요약 ────────────────────────────────────────────────

export type Summary = {
  amount: number;
  qty: number;
  lineCount: number;
  /** 영수증번호가 없으면 null */
  receiptCount: number | null;
  /** 영수증번호가 없으면 null. 줄 수로 나눈 값을 객단가라고 부르지 않는다 */
  avgTicket: number | null;
  /** 매출이 한 건이라도 있었던 날의 수 */
  activeDays: number;
};

export function summarize(lines: SaleLine[]): Summary {
  let amount = 0;
  let qty = 0;
  const receipts = new Set<string>();
  const days = new Set<string>();
  let hasReceipt = false;

  for (const l of lines) {
    amount += l.amount;
    qty += l.qty;
    days.add(dateOf(l.soldAt));
    if (l.receiptNo) {
      receipts.add(l.receiptNo);
      hasReceipt = true;
    }
  }

  const receiptCount = hasReceipt ? receipts.size : null;
  return {
    amount,
    qty,
    lineCount: lines.length,
    receiptCount,
    avgTicket: receiptCount && receiptCount > 0 ? Math.round(amount / receiptCount) : null,
    activeDays: days.size,
  };
}

export const hasReceiptNo = (lines: SaleLine[]) => lines.some((l) => !!l.receiptNo);
export const hasMemberNo = (lines: SaleLine[]) => lines.some((l) => !!l.memberNo);
export const hasStock = (lines: SaleLine[]) => lines.some((l) => l.stock != null);
export const hasVendor = (lines: SaleLine[]) => lines.some((l) => !!l.vendor);

// ── 시간 축 ─────────────────────────────────────────────

export function byDay(lines: SaleLine[]) {
  const m = new Map<string, { date: string; amount: number; qty: number; receipts: Set<string> }>();
  for (const l of lines) {
    const d = dateOf(l.soldAt);
    let e = m.get(d);
    if (!e) m.set(d, (e = { date: d, amount: 0, qty: 0, receipts: new Set() }));
    e.amount += l.amount;
    e.qty += l.qty;
    if (l.receiptNo) e.receipts.add(l.receiptNo);
  }
  return [...m.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ date: e.date, amount: e.amount, qty: e.qty, receipts: e.receipts.size }));
}

export function byWeekday(lines: SaleLine[]) {
  const amount = Array(7).fill(0) as number[];
  const days = Array.from({ length: 7 }, () => new Set<string>());
  for (const l of lines) {
    const d = dateOf(l.soldAt);
    const w = weekdayOf(d);
    amount[w] += l.amount;
    days[w].add(d);
  }
  // 기간에 그 요일이 몇 번 들어 있었는지로 나눠야 비교가 된다.
  // 5주짜리 기간에 월요일만 5번이면 합계로 비교하는 순간 월요일이 이긴다.
  return amount.map((a, i) => ({
    weekday: i,
    amount: a,
    occurrences: days[i].size,
    perDay: days[i].size ? Math.round(a / days[i].size) : 0,
  }));
}

/** 요일 × 시간 히트맵. 하루 평균으로 환산한다 */
export function hourWeekdayHeatmap(lines: SaleLine[], openHour = 9, closeHour = 22) {
  const grid = new Map<string, number>();
  const days = Array.from({ length: 7 }, () => new Set<string>());
  for (const l of lines) {
    const d = dateOf(l.soldAt);
    const w = weekdayOf(d);
    const h = hourOf(l.soldAt);
    days[w].add(d);
    const k = w + ":" + h;
    grid.set(k, (grid.get(k) ?? 0) + l.amount);
  }
  const hours: number[] = [];
  for (let h = openHour; h <= closeHour; h++) hours.push(h);

  const cells = hours.flatMap((h) =>
    Array.from({ length: 7 }, (_, w) => {
      const n = days[w].size;
      const total = grid.get(w + ":" + h) ?? 0;
      return { weekday: w, hour: h, total, perDay: n ? Math.round(total / n) : 0, occurrences: n };
    })
  );
  const max = Math.max(0, ...cells.map((c) => c.perDay));
  const mean = cells.length ? cells.reduce((s, c) => s + c.perDay, 0) / cells.length : 0;
  return { hours, cells, max, mean };
}

// ── 상품 ────────────────────────────────────────────────

export type ProductAgg = {
  key: string;
  name: string;
  code?: string;
  vendor?: string;
  category?: string;
  amount: number;
  qty: number;
  /** 그 상품이 팔린 날의 수 */
  days: number;
  stock?: number;
  lastSold: string;
};

export function byProduct(lines: SaleLine[]): ProductAgg[] {
  const m = new Map<string, ProductAgg & { _days: Set<string> }>();
  for (const l of lines) {
    const key = l.productCode || l.productName;
    let e = m.get(key);
    if (!e) {
      m.set(
        key,
        (e = {
          key,
          name: l.productName,
          code: l.productCode,
          vendor: l.vendor,
          category: l.category,
          amount: 0,
          qty: 0,
          days: 0,
          stock: l.stock,
          lastSold: l.soldAt,
          _days: new Set(),
        })
      );
    }
    e.amount += l.amount;
    e.qty += l.qty;
    e._days.add(dateOf(l.soldAt));
    if (l.soldAt > e.lastSold) e.lastSold = l.soldAt;
    if (l.stock != null) e.stock = l.stock;
  }
  return [...m.values()]
    .map(({ _days, ...rest }) => ({ ...rest, days: _days.size }))
    .sort((a, b) => b.amount - a.amount);
}

export function byVendor(lines: SaleLine[]) {
  const m = new Map<string, { vendor: string; amount: number; qty: number; skus: Set<string> }>();
  let total = 0;
  for (const l of lines) {
    if (!l.vendor) continue;
    let e = m.get(l.vendor);
    if (!e) m.set(l.vendor, (e = { vendor: l.vendor, amount: 0, qty: 0, skus: new Set() }));
    e.amount += l.amount;
    e.qty += l.qty;
    e.skus.add(l.productCode || l.productName);
    total += l.amount;
  }
  return [...m.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((e) => ({
      vendor: e.vendor,
      amount: e.amount,
      qty: e.qty,
      skus: e.skus.size,
      share: total ? (e.amount / total) * 100 : 0,
    }));
}

export function byCategory(lines: SaleLine[]) {
  const m = new Map<string, number>();
  let total = 0;
  for (const l of lines) {
    const k = l.category || "(분류 없음)";
    m.set(k, (m.get(k) ?? 0) + l.amount);
    total += l.amount;
  }
  return [...m.entries()]
    .map(([category, amount]) => ({ category, amount, share: total ? (amount / total) * 100 : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

// ── 기간 비교 ───────────────────────────────────────────

export type Mover = {
  key: string;
  name: string;
  vendor?: string;
  amount: number;
  prevAmount: number;
  delta: number;
  qty: number;
  prevQty: number;
  qtyDelta: number;
  pct: number | null;
};

/**
 * 금액과 수량을 함께 낸다.
 * 수량은 그대론데 금액만 올랐으면 할인이 줄어든 것이지 더 팔린 것이 아니다.
 */
export function movers(cur: SaleLine[], prev: SaleLine[]): Mover[] {
  const c = new Map(byProduct(cur).map((p) => [p.key, p]));
  const p = new Map(byProduct(prev).map((x) => [x.key, x]));
  const keys = new Set([...c.keys(), ...p.keys()]);
  return [...keys]
    .map((k) => {
      const a = c.get(k);
      const b = p.get(k);
      const amount = a?.amount ?? 0;
      const prevAmount = b?.amount ?? 0;
      const qty = a?.qty ?? 0;
      const prevQty = b?.qty ?? 0;
      return {
        key: k,
        name: a?.name ?? b?.name ?? k,
        vendor: a?.vendor ?? b?.vendor,
        amount,
        prevAmount,
        delta: amount - prevAmount,
        qty,
        prevQty,
        qtyDelta: qty - prevQty,
        pct: pctChange(amount, prevAmount),
      };
    })
    .sort((x, y) => y.delta - x.delta);
}

// ── 소비형태 (영수증번호가 있어야 나온다) ───────────────

export type Basket = { receiptNo: string; amount: number; qty: number; skus: number; soldAt: string };

export function baskets(lines: SaleLine[]): Basket[] | null {
  if (!hasReceiptNo(lines)) return null;
  const m = new Map<string, { amount: number; qty: number; skus: Set<string>; soldAt: string }>();
  for (const l of lines) {
    if (!l.receiptNo) continue;
    let e = m.get(l.receiptNo);
    if (!e) m.set(l.receiptNo, (e = { amount: 0, qty: 0, skus: new Set(), soldAt: l.soldAt }));
    e.amount += l.amount;
    e.qty += l.qty;
    e.skus.add(l.productCode || l.productName);
    if (l.soldAt < e.soldAt) e.soldAt = l.soldAt;
  }
  return [...m.entries()].map(([receiptNo, e]) => ({
    receiptNo,
    amount: e.amount,
    qty: e.qty,
    skus: e.skus.size,
    soldAt: e.soldAt,
  }));
}

export const TICKET_BUCKETS = [0, 5000, 10000, 20000, 30000, 50000, 100000];

export function ticketDistribution(lines: SaleLine[]) {
  const bs = baskets(lines);
  if (!bs) return null;
  const counts = TICKET_BUCKETS.map((lo, i) => {
    const hi = TICKET_BUCKETS[i + 1];
    const label = hi ? lo / 1000 + "–" + hi / 1000 + "천" : lo / 10000 + "만원+";
    const n = bs.filter((b) => b.amount >= lo && (hi == null || b.amount < hi)).length;
    return { label, lo, hi: hi ?? null, count: n, share: bs.length ? (n / bs.length) * 100 : 0 };
  });
  return { total: bs.length, counts };
}

export function basketSize(lines: SaleLine[]) {
  const bs = baskets(lines);
  if (!bs) return null;
  const n = bs.length;
  const skus = bs.reduce((s, b) => s + b.skus, 0);
  const qty = bs.reduce((s, b) => s + b.qty, 0);
  const single = bs.filter((b) => b.skus === 1).length;
  return {
    receipts: n,
    avgSkus: n ? +(skus / n).toFixed(2) : 0,
    avgQty: n ? +(qty / n).toFixed(2) : 0,
    singleItemShare: n ? (single / n) * 100 : 0,
  };
}

export type Pair = { a: string; b: string; count: number; support: number; lift: number | null };

/** 같은 영수증에 함께 오른 상품 쌍. 지지도(support)와 향상도(lift)를 함께 낸다 */
export function associations(lines: SaleLine[], minCount = 3, limit = 15): Pair[] | null {
  if (!hasReceiptNo(lines)) return null;

  const byReceipt = new Map<string, Set<string>>();
  for (const l of lines) {
    if (!l.receiptNo) continue;
    let s = byReceipt.get(l.receiptNo);
    if (!s) byReceipt.set(l.receiptNo, (s = new Set()));
    s.add(l.productName);
  }
  const total = byReceipt.size;
  if (!total) return [];

  const solo = new Map<string, number>();
  const pairCount = new Map<string, number>();
  const pairNames = new Map<string, [string, string]>();

  for (const items of byReceipt.values()) {
    const arr = [...items].sort();
    for (const a of arr) solo.set(a, (solo.get(a) ?? 0) + 1);
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const k = arr[i] + "\u0001" + arr[j];
        pairCount.set(k, (pairCount.get(k) ?? 0) + 1);
        if (!pairNames.has(k)) pairNames.set(k, [arr[i], arr[j]]);
      }
    }
  }

  return [...pairCount.entries()]
    .filter(([, c]) => c >= minCount)
    .map(([k, count]) => {
      const [a, b] = pairNames.get(k)!;
      const pa = (solo.get(a) ?? 0) / total;
      const pb = (solo.get(b) ?? 0) / total;
      const support = count / total;
      return { a, b, count, support: support * 100, lift: pa && pb ? support / (pa * pb) : null };
    })
    .sort((x, y) => y.count - x.count)
    .slice(0, limit);
}

/** 회원번호가 찍히는 건에 한해 재구매를 본다 */
export function repeatRate(lines: SaleLine[]) {
  if (!hasMemberNo(lines)) return null;
  const visits = new Map<string, Set<string>>();
  let memberLines = 0;
  for (const l of lines) {
    if (!l.memberNo) continue;
    memberLines++;
    let s = visits.get(l.memberNo);
    if (!s) visits.set(l.memberNo, (s = new Set()));
    s.add(dateOf(l.soldAt));
  }
  const members = [...visits.values()];
  const repeat = members.filter((s) => s.size >= 2).length;
  return {
    members: members.length,
    repeatMembers: repeat,
    repeatShare: members.length ? (repeat / members.length) * 100 : 0,
    /** 회원번호가 찍힌 줄의 비율. 낮으면 위 숫자를 믿을 수 없다 */
    coverage: lines.length ? (memberLines / lines.length) * 100 : 0,
  };
}

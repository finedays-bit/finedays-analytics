// POS 엑셀 → 거래 줄.
//
// 열 이름을 코드에 박지 않는다. 심포니 프로와 F&B POS 는 양식이 다르고,
// 양식은 언젠가 바뀐다. 박아두면 둘 중 하나는 반드시 깨진다.
// 그래서 헤더를 그대로 화면에 보여주고 사람이 고른 매핑을 받는다.

import type { ColumnMapping, Department, MappingField, SaleLine } from "./types";
import { REQUIRED_FIELDS } from "./types";

export type Sheet = {
  name: string;
  headers: string[];
  rows: Record<string, unknown>[];
};

/** 헤더가 첫 줄이 아닐 수 있다. 값이 가장 많이 찬 줄을 헤더로 본다 */
export function pickHeaderRow(matrix: unknown[][]): number {
  let best = 0;
  let bestFilled = -1;
  const limit = Math.min(matrix.length, 15);
  for (let i = 0; i < limit; i++) {
    const filled = (matrix[i] ?? []).filter((c) => c != null && String(c).trim() !== "").length;
    if (filled > bestFilled) {
      bestFilled = filled;
      best = i;
    }
  }
  return best;
}

export function toSheet(name: string, matrix: unknown[][]): Sheet {
  const hi = pickHeaderRow(matrix);
  const raw = (matrix[hi] ?? []).map((c, i) => {
    const s = String(c ?? "").trim();
    return s || "(빈 열 " + (i + 1) + ")";
  });
  // 같은 이름의 열이 둘이면 매핑이 뒤엉킨다. 뒤에 번호를 붙여 갈라둔다
  const seen = new Map<string, number>();
  const headers = raw.map((h) => {
    const n = (seen.get(h) ?? 0) + 1;
    seen.set(h, n);
    return n === 1 ? h : h + " (" + n + ")";
  });

  const rows: Record<string, unknown>[] = [];
  for (let r = hi + 1; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    if (row.every((c) => c == null || String(c).trim() === "")) continue;
    const o: Record<string, unknown> = {};
    headers.forEach((h, i) => (o[h] = row[i]));
    rows.push(o);
  }
  return { name, headers, rows };
}

// ── 자동 추천 ───────────────────────────────────────────
// 사람이 고르기 전에 먼저 찍어준다. 어디까지나 초안이고 화면에서 고칠 수 있다.

const HINTS: Record<MappingField, string[]> = {
  soldAt: ["거래일시", "판매일시", "일시", "결제일시", "매출일시", "datetime"],
  soldDate: ["거래일자", "판매일자", "매출일자", "일자", "날짜", "영업일", "date"],
  soldTime: ["거래시각", "판매시각", "시각", "시간", "time"],
  receiptNo: ["영수증", "전표", "거래번호", "빌번호", "주문번호", "receipt"],
  memberNo: ["회원", "고객번호", "멤버", "member"],
  productCode: ["상품코드", "바코드", "품목코드", "code", "barcode"],
  productName: ["상품명", "품목명", "메뉴명", "제품명", "상품", "name"],
  vendor: ["매입처", "거래처", "작가", "공급처", "브랜드", "vendor"],
  category: ["분류", "카테고리", "대분류", "중분류", "category"],
  qty: ["수량", "매출수량", "판매수량", "qty"],
  amount: ["매출금액", "판매금액", "금액", "합계", "결제금액", "amount"],
  discount: ["할인", "에누리", "discount"],
  channel: ["채널", "구분", "주문경로", "매장", "배달"],
  paymentMethod: ["결제수단", "결제방법", "지불", "payment"],
  stock: ["현재고", "재고", "stock"],
};

export function suggestMapping(headers: string[], posName: string): ColumnMapping {
  const m: ColumnMapping = { posName };
  const used = new Set<string>();
  for (const [field, hints] of Object.entries(HINTS) as [MappingField, string[]][]) {
    const hit = headers.find(
      (h) => !used.has(h) && hints.some((k) => h.replace(/\s/g, "").toLowerCase().includes(k.toLowerCase()))
    );
    if (hit) {
      m[field] = hit;
      used.add(hit);
    }
  }
  // 날짜+시간이 한 열로 잡혔으면 쪼개진 두 열은 버린다. 둘 다 쓰면 시각이 두 번 들어간다
  if (m.soldAt) {
    delete m.soldDate;
    delete m.soldTime;
  }
  return m;
}

/** 매핑이 성립하는지. 성립하지 않으면 왜인지 사람 말로 돌려준다 */
export function validateMapping(m: ColumnMapping): string[] {
  const errs: string[] = [];
  for (const f of REQUIRED_FIELDS) if (!m[f]) errs.push(labelOf(f) + " 열을 골라야 합니다");
  if (!m.soldAt && !m.soldDate) errs.push("거래일시 또는 거래일자 열을 골라야 합니다");
  return errs;
}

function labelOf(f: MappingField) {
  return { productName: "상품명", qty: "수량", amount: "금액" }[f as "productName"] ?? f;
}

// ── 값 정리 ─────────────────────────────────────────────

export function toNumber(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  // "12,000원", "(1,000)" 같은 것들. 괄호는 음수로 본다
  const s = String(v).trim();
  const neg = /^\(.*\)$/.test(s) || s.startsWith("-");
  const n = Number(s.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * 엑셀 날짜는 세 가지 얼굴로 온다 — 시리얼 숫자, Date 객체, 문자열.
 * 셋 다 받아서 "YYYY-MM-DDTHH:mm" 한국 시간 문자열로 만든다.
 */
export function toDateTime(dateV: unknown, timeV?: unknown): string | null {
  let ymd: string | null = null;
  let hm: string | null = null;

  if (dateV instanceof Date) {
    ymd = dateV.getFullYear() + "-" + pad(dateV.getMonth() + 1) + "-" + pad(dateV.getDate());
    const h = dateV.getHours();
    const mi = dateV.getMinutes();
    if (h || mi) hm = pad(h) + ":" + pad(mi);
  } else if (typeof dateV === "number") {
    // 엑셀 시리얼: 1899-12-30 기준 일수. 소수부가 하루 중 시각
    const days = Math.floor(dateV);
    const frac = dateV - days;
    const base = Date.UTC(1899, 11, 30);
    const d = new Date(base + days * 86400000);
    ymd = d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
    if (frac > 0) {
      const secs = Math.round(frac * 86400);
      hm = pad(Math.floor(secs / 3600)) + ":" + pad(Math.floor((secs % 3600) / 60));
    }
  } else if (dateV != null) {
    const s = String(dateV).trim();
    const md = s.match(/(\d{4})[-./년\s]*(\d{1,2})[-./월\s]*(\d{1,2})/);
    if (md) ymd = md[1] + "-" + pad(Number(md[2])) + "-" + pad(Number(md[3]));
    const mt = s.match(/(\d{1,2}):(\d{2})/);
    if (mt) hm = pad(Number(mt[1])) + ":" + mt[2];
  }

  if (!ymd) return null;

  if (timeV != null && timeV !== "") {
    if (typeof timeV === "number" && timeV < 1) {
      const secs = Math.round(timeV * 86400);
      hm = pad(Math.floor(secs / 3600)) + ":" + pad(Math.floor((secs % 3600) / 60));
    } else if (timeV instanceof Date) {
      hm = pad(timeV.getHours()) + ":" + pad(timeV.getMinutes());
    } else {
      const mt = String(timeV).match(/(\d{1,2}):(\d{2})/);
      if (mt) hm = pad(Number(mt[1])) + ":" + mt[2];
      else {
        // "1430" 같은 형태
        const digits = String(timeV).replace(/\D/g, "");
        if (digits.length === 3 || digits.length === 4) {
          hm = pad(Number(digits.slice(0, -2))) + ":" + digits.slice(-2);
        }
      }
    }
  }

  // 시각이 없으면 00:00 으로 두되, 그 사실은 화면에서 따로 알린다
  return ymd + "T" + (hm ?? "00:00");
}

const str = (v: unknown) => {
  const s = v == null ? "" : String(v).trim();
  return s === "" ? undefined : s;
};

export type ParseResult = {
  lines: SaleLine[];
  skipped: { reason: string; count: number }[];
  /** 시각이 없어 00:00 으로 채운 줄 수. 시간대 분석의 신뢰도가 여기 달렸다 */
  noTimeCount: number;
};

export function parseRows(
  rows: Record<string, unknown>[],
  m: ColumnMapping,
  department: Department,
  uploadId: string
): ParseResult {
  const lines: SaleLine[] = [];
  const skip = new Map<string, number>();
  const bump = (r: string) => skip.set(r, (skip.get(r) ?? 0) + 1);
  let noTimeCount = 0;

  const pick = (row: Record<string, unknown>, col?: string) => (col ? row[col] : undefined);

  for (const row of rows) {
    const name = str(pick(row, m.productName));
    if (!name) {
      bump("상품명이 비어 있음");
      continue;
    }

    const soldAt = toDateTime(pick(row, m.soldAt ?? m.soldDate), pick(row, m.soldTime));
    if (!soldAt) {
      bump("날짜를 읽지 못함");
      continue;
    }
    if (soldAt.endsWith("T00:00")) noTimeCount++;

    const qty = toNumber(pick(row, m.qty));
    const amount = toNumber(pick(row, m.amount));
    if (qty == null || amount == null) {
      bump("수량 또는 금액이 숫자가 아님");
      continue;
    }
    // 0원 0개 줄은 합계행이거나 빈 줄이다. 상품 수를 부풀리므로 뺀다
    if (qty === 0 && amount === 0) {
      bump("수량·금액이 모두 0 (합계행으로 보임)");
      continue;
    }

    lines.push({
      uploadId,
      department,
      soldAt,
      receiptNo: str(pick(row, m.receiptNo)),
      memberNo: str(pick(row, m.memberNo)),
      productCode: str(pick(row, m.productCode)),
      productName: name,
      vendor: str(pick(row, m.vendor)),
      category: str(pick(row, m.category)),
      qty,
      amount,
      discount: toNumber(pick(row, m.discount)) ?? undefined,
      channel: str(pick(row, m.channel)),
      paymentMethod: str(pick(row, m.paymentMethod)),
      stock: toNumber(pick(row, m.stock)) ?? undefined,
    });
  }

  return {
    lines,
    skipped: [...skip.entries()].map(([reason, count]) => ({ reason, count })),
    noTimeCount,
  };
}

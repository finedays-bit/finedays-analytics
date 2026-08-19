import type { Db } from "./store/local";
import type { Department, SaleLine, Upload } from "./types";
import { shiftDays, todayKst, weekdayOf } from "./date";

// 샘플 데이터.
//
// 심포니 프로 파일이 오기 전에 화면을 눌러보기 위한 것이다.
// 상품명·브랜드는 전부 지어낸 이름이다 — 실제 작가·거래처 이름을 쓰면
// 몇 주 뒤 실적으로 오해된다. 화면 맨 위에 샘플이라고 계속 띄운다.

/** 같은 화면을 다시 열면 같은 숫자가 나와야 한다. 그래서 난수를 씨앗으로 고정한다 */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const MD_ITEMS: { name: string; vendor: string; category: string; price: number; weight: number }[] = [
  { name: "달빛문구 밤산책 엽서", vendor: "달빛문구", category: "엽서", price: 2000, weight: 9 },
  { name: "달빛문구 밤산책 스티커", vendor: "달빛문구", category: "스티커", price: 3500, weight: 8 },
  { name: "달빛문구 포스터 A3", vendor: "달빛문구", category: "포스터", price: 10000, weight: 2 },
  { name: "라온스튜디오 고양이 마스킹테이프", vendor: "라온스튜디오", category: "마스킹테이프", price: 4500, weight: 8 },
  { name: "라온스튜디오 고양이 엽서", vendor: "라온스튜디오", category: "엽서", price: 2000, weight: 7 },
  { name: "라온스튜디오 떡메모지", vendor: "라온스튜디오", category: "메모지", price: 3000, weight: 6 },
  { name: "포스트나인 하루 다이어리", vendor: "포스트나인", category: "노트", price: 18000, weight: 3 },
  { name: "포스트나인 필사 노트", vendor: "포스트나인", category: "노트", price: 9000, weight: 6 },
  { name: "포스트나인 인덱스 스티커", vendor: "포스트나인", category: "스티커", price: 2500, weight: 5 },
  { name: "잉크로드 만년필 잉크 30ml", vendor: "잉크로드", category: "필기구", price: 16000, weight: 2 },
  { name: "잉크로드 젤펜 0.4", vendor: "잉크로드", category: "필기구", price: 3000, weight: 9 },
  { name: "잉크로드 연필 세트", vendor: "잉크로드", category: "필기구", price: 6000, weight: 4 },
  { name: "종이산책 편지지 세트", vendor: "종이산책", category: "편지지", price: 5500, weight: 5 },
  { name: "종이산책 미니 카드", vendor: "종이산책", category: "카드", price: 1500, weight: 7 },
  { name: "종이산책 봉투 10매", vendor: "종이산책", category: "편지지", price: 2500, weight: 4 },
  { name: "무늬공방 리넨 파우치", vendor: "무늬공방", category: "잡화", price: 14000, weight: 2 },
  { name: "무늬공방 키링", vendor: "무늬공방", category: "잡화", price: 8000, weight: 3 },
  { name: "무늬공방 손수건", vendor: "무늬공방", category: "잡화", price: 9500, weight: 2 },
  { name: "필사하리니 문장 카드 12매", vendor: "파인데이즈", category: "카드", price: 7000, weight: 4 },
  { name: "파인데이즈 로고 볼펜", vendor: "파인데이즈", category: "필기구", price: 2500, weight: 5 },
];

const FNB_ITEMS: { name: string; vendor: string; category: string; price: number; weight: number }[] = [
  { name: "프렌치 토스트 브런치", vendor: "", category: "브런치", price: 15000, weight: 9 },
  { name: "오믈렛 크로와상 브런치", vendor: "", category: "브런치", price: 14000, weight: 8 },
  { name: "루꼴라 로제 파스타", vendor: "", category: "파스타", price: 16000, weight: 6 },
  { name: "씨푸드 토마토 파스타", vendor: "", category: "파스타", price: 17000, weight: 4 },
  { name: "호박 시금치 뇨끼", vendor: "", category: "브런치", price: 16000, weight: 3 },
  { name: "고구마 스프", vendor: "", category: "사이드", price: 6000, weight: 5 },
  { name: "발사믹 당근 샐러드", vendor: "", category: "사이드", price: 8000, weight: 4 },
  { name: "아메리카노", vendor: "", category: "음료", price: 4500, weight: 14 },
  { name: "카페라떼", vendor: "", category: "음료", price: 5000, weight: 10 },
  { name: "자몽 에이드", vendor: "", category: "음료", price: 6000, weight: 5 },
  { name: "밀크티", vendor: "", category: "음료", price: 5500, weight: 4 },
  { name: "문구브런치 셋트", vendor: "", category: "세트", price: 19000, weight: 3 },
];

/** 요일 가중치 — 주말이 크다 */
const DOW_W = [0.75, 0.7, 0.8, 0.85, 1.05, 1.6, 1.35];

/** 시간대 가중치. 문구는 오후, 브런치는 오전~점심에 몰린다 */
const HOUR_W: Record<Department, Record<number, number>> = {
  MD: { 11: 0.6, 12: 0.9, 13: 1.1, 14: 1.4, 15: 1.5, 16: 1.4, 17: 1.2, 18: 0.9, 19: 0.6 },
  FNB: { 10: 0.8, 11: 1.5, 12: 1.8, 13: 1.5, 14: 0.9, 15: 0.7, 16: 0.6, 17: 0.5, 18: 0.4 },
};

function weightedPick<T extends { weight: number }>(items: T[], r: () => number): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let x = r() * total;
  for (const i of items) {
    x -= i.weight;
    if (x <= 0) return i;
  }
  return items[items.length - 1];
}

function pickHour(dept: Department, r: () => number): number {
  const w = HOUR_W[dept];
  const entries = Object.entries(w).map(([h, weight]) => ({ h: Number(h), weight }));
  return weightedPick(entries, r).h;
}

function buildDept(dept: Department, weeks: number, seed: number) {
  const r = rng(seed);
  const items = dept === "MD" ? MD_ITEMS : FNB_ITEMS;
  const uploadId = "sample-" + dept.toLowerCase();
  const lines: SaleLine[] = [];

  const today = todayKst();
  const from = shiftDays(today, -(weeks * 7 - 1));

  // 재고는 상품마다 한 번 정해두고 끝까지 같은 값을 쓴다 (POS 의 현재고 열과 같은 성격)
  const stock = new Map(items.map((i) => [i.name, Math.floor(r() * 14)]));

  let receiptSeq = 1;
  let memberSeq = 1;
  const memberPool: string[] = [];

  for (let d = from; d <= today; d = shiftDays(d, 1)) {
    const dow = weekdayOf(d);
    // 요일 + 완만한 우상향 + 흔들림
    const progress = 1 + 0.25 * ((Date.parse(d) - Date.parse(from)) / (Date.parse(today) - Date.parse(from) || 1));
    const base = dept === "MD" ? 26 : 18;
    const receipts = Math.max(1, Math.round(base * DOW_W[dow] * progress * (0.75 + r() * 0.5)));

    for (let i = 0; i < receipts; i++) {
      const receiptNo = dept.charAt(0) + d.replace(/-/g, "") + "-" + String(receiptSeq++).padStart(4, "0");
      const hour = pickHour(dept, r);
      const minute = Math.floor(r() * 60);
      const soldAt = d + "T" + String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");

      // 회원번호는 일부에만 찍힌다. 실제 POS 도 그렇다 — 커버율을 화면에 같이 띄운다
      let memberNo: string | undefined;
      if (r() < 0.35) {
        if (memberPool.length > 0 && r() < 0.6) {
          memberNo = memberPool[Math.floor(r() * memberPool.length)];
        } else {
          memberNo = "M" + String(memberSeq++).padStart(5, "0");
          memberPool.push(memberNo);
        }
      }

      const skuCount = dept === "MD" ? 1 + Math.floor(r() * 3) : 1 + Math.floor(r() * 2);
      const chosen = new Set<string>();
      for (let s = 0; s < skuCount; s++) {
        const it = weightedPick(items, r);
        if (chosen.has(it.name)) continue;
        chosen.add(it.name);
        const qty = r() < 0.82 ? 1 : 2;
        lines.push({
          uploadId,
          department: dept,
          soldAt,
          receiptNo,
          memberNo,
          productCode: "S" + String(items.indexOf(it) + 1).padStart(4, "0"),
          productName: it.name,
          vendor: it.vendor || undefined,
          category: it.category,
          qty,
          amount: it.price * qty,
          channel: dept === "FNB" ? (r() < 0.08 ? "배달" : "매장") : undefined,
          paymentMethod: r() < 0.85 ? "카드" : "현금",
          // 현재고는 문구 POS 에만 있는 열이다. 브런치 POS 에는 없다
          stock: dept === "MD" ? stock.get(it.name) : undefined,
        });
      }

      // 브런치를 먹고 음료를 하나 더 시키는 흐름. 연관구매 화면이 뭔가를 보여줄 수 있게
      if (dept === "FNB" && r() < 0.55) {
        const drink = FNB_ITEMS.filter((x) => x.category === "음료")[Math.floor(r() * 4)];
        if (drink && !chosen.has(drink.name)) {
          lines.push({
            uploadId,
            department: dept,
            soldAt,
            receiptNo,
            memberNo,
            productCode: "S" + String(FNB_ITEMS.indexOf(drink) + 1).padStart(4, "0"),
            productName: drink.name,
            category: drink.category,
            qty: 1,
            amount: drink.price,
            channel: "매장",
            paymentMethod: "카드",
          });
        }
      }
    }
  }

  const upload: Upload = {
    id: uploadId,
    department: dept,
    fileName: "(샘플 데이터)",
    sheetName: "sample",
    rowCount: lines.length,
    fromDate: from,
    toDate: today,
    uploadedAt: today + "T00:00",
    mapping: { posName: "샘플" },
    skipped: [],
    granularity: "day",
  };

  return { upload, lines };
}

export function buildSample(): Db {
  const md = buildDept("MD", 14, 20260818);
  const fnb = buildDept("FNB", 14, 77120825);
  return {
    uploads: [md.upload, fnb.upload],
    lines: [...md.lines, ...fnb.lines],
    mappings: [],
  };
}

export const SAMPLE_UPLOAD_IDS = ["sample-md", "sample-fnb"];
export const isSample = (id: string) => SAMPLE_UPLOAD_IDS.includes(id);

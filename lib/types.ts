// 파인데이즈 소매매출 분석기 — 데이터 형태
// 원본: 10-projects/15-파인데이즈-매출분석기/webapp-prd.md 4장

export type Department = "MD" | "FNB";

export const DEPT_LABEL: Record<Department, string> = {
  MD: "문구",
  FNB: "브런치",
};

/**
 * 거래 한 줄. 이 앱의 전부다.
 * 집계는 전부 여기서 계산한다 — 미리 합쳐서 저장해두지 않는다.
 * 저장해두면 매핑을 고쳤을 때 옛 숫자가 남는다.
 */
export type SaleLine = {
  uploadId: string;
  department: Department;
  /** "YYYY-MM-DDTHH:mm" — 한국 시간. 문자열로 두고 잘라 쓴다. 시간대 변환을 하지 않는다 */
  soldAt: string;
  /** 없으면 장바구니·연관구매·객단가를 계산하지 않는다 */
  receiptNo?: string;
  /** 없으면 재구매·층간 이동을 계산하지 않는다 */
  memberNo?: string;
  productCode?: string;
  productName: string;
  /** 문구는 작가/매입처, F&B는 없을 수 있다 */
  vendor?: string;
  category?: string;
  qty: number;
  amount: number;
  discount?: number;
  /** F&B 전용. 매장 / 배달 */
  channel?: string;
  paymentMethod?: string;
  /** 있을 때만 재고 관련 신호를 낸다 */
  stock?: number;
};

/** 리포트에 "어느 파일 · 어느 기간 · 몇 행"을 붙이기 위한 기록 */
export type Upload = {
  id: string;
  department: Department;
  fileName: string;
  sheetName: string;
  rowCount: number;
  /** 실제로 들어온 데이터의 기간. 파일명이 아니라 행에서 뽑는다 */
  fromDate: string;
  toDate: string;
  uploadedAt: string;
  mapping: ColumnMapping;
  /** 파싱 중 버린 행과 이유. 조용히 버리지 않는다 */
  skipped: { reason: string; count: number }[];
  /**
   * 이 파일이 어느 단위인가.
   * "day"   — 거래일(또는 거래일시)이 줄마다 있다. 주간·시간대 분석이 된다
   * "month" — 상품별 월 합계표다. 달 안에서는 아무것도 구분되지 않는다.
   *           주간·요일·시간대·객단가 화면을 이 데이터로 만들지 않는다
   */
  granularity: "day" | "month";
};

/** POS 열 이름 → 우리 필드. 화면에서 고르고 저장해서 다음부터 자동으로 붙인다 */
export type ColumnMapping = {
  /** 이 매핑이 어느 POS 것인지. "심포니 프로" 같은 이름 */
  posName: string;
  soldAt?: string;
  /** 날짜와 시간이 열 두 개로 나뉘어 있을 때 */
  soldDate?: string;
  soldTime?: string;
  receiptNo?: string;
  memberNo?: string;
  productCode?: string;
  productName?: string;
  vendor?: string;
  category?: string;
  qty?: string;
  amount?: string;
  discount?: string;
  channel?: string;
  paymentMethod?: string;
  stock?: string;
};

export type MappingField = keyof Omit<ColumnMapping, "posName">;

/** 없으면 파싱 자체를 거절하는 것 */
export const REQUIRED_FIELDS: MappingField[] = ["productName", "qty", "amount"];

export const FIELD_LABEL: Record<MappingField, string> = {
  soldAt: "거래일시 (날짜+시간 한 열)",
  soldDate: "거래일자",
  soldTime: "거래시각",
  receiptNo: "영수증번호",
  memberNo: "회원번호",
  productCode: "상품코드 · 바코드",
  productName: "상품명",
  vendor: "매입처 · 작가",
  category: "분류",
  qty: "수량",
  amount: "금액",
  discount: "할인액",
  channel: "채널 (매장/배달)",
  paymentMethod: "결제수단",
  stock: "현재고",
};

/** 이게 없으면 못 만드는 화면을 사람 말로 알려주기 위한 표 */
export const FIELD_UNLOCKS: Partial<Record<MappingField, string>> = {
  receiptNo: "객단가 · 장바구니 크기 · 함께 산 조합",
  memberNo: "재구매 · 층간 이동",
  vendor: "작가별 매출 · 점유율",
  stock: "죽은 재고 · 소진율",
  discount: "할인 영향 분리",
};

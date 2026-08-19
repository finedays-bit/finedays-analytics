import "server-only";
import { notFound } from "next/navigation";
import type { Department } from "./types";
import { getLines, getUploads } from "./store";
import { isSample } from "./sample";
import { requireDept, canSeeVendorBreakdown, visibleDepts } from "./auth";

export function toDept(seg: string): Department {
  if (seg === "md") return "MD";
  if (seg === "fnb") return "FNB";
  notFound();
}

/** 화면마다 반복되는 준비 — 부서 판정 · 줄 읽기 · 샘플 여부 */
export async function loadDept(seg: string) {
  const department = toDept(seg);
  // 데이터를 읽기 전에 막는다. 직원이 다른 부서 주소를 직접 쳐도 여기서 걸린다
  const session = await requireDept(department);
  const [lines, uploads] = await Promise.all([getLines(department), getUploads(department)]);

  // 월 합계표에서 온 줄은 하루 안에서 아무것도 구분되지 않는다.
  // 주간·요일·시간대·객단가 화면은 이 줄들을 쓰지 않는다 — 쓰면 그 달 1일에 전부 몰린
  // 그림이 나오고, 그건 사실이 아니라 파일 형식의 그림자다.
  const monthIds = new Set(uploads.filter((u) => u.granularity === "month").map((u) => u.id));
  const dayLines = lines.filter((l) => !monthIds.has(l.uploadId));
  const monthUploads = uploads.filter((u) => monthIds.has(u.id));

  return {
    department,
    seg,
    /** 전부. 월간 리포트·상품 표처럼 달 단위로 충분한 화면이 쓴다 */
    lines,
    /** 날짜가 줄마다 있는 것만. 주간·시간대·객단가 화면이 쓴다 */
    dayLines,
    uploads,
    monthUploads,
    /** 올라온 것이 전부 월 합계표인가 */
    monthOnly: lines.length > 0 && dayLines.length === 0,
    /** 지금 보고 있는 것이 샘플인지. 실적으로 착각하지 않도록 화면 맨 위에 띄운다 */
    sampleOnly: uploads.length > 0 && uploads.every((u) => isSample(u.id)),
    label: department === "MD" ? "문구" : "브런치",
    session,
    /** 작가·매입처별 매출은 정산으로 이어지는 숫자라 소정님만 본다 */
    canSeeVendors: canSeeVendorBreakdown(session),
    depts: visibleDepts(session),
  };
}

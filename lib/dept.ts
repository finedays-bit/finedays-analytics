import "server-only";
import { notFound } from "next/navigation";
import type { Department } from "./types";
import { getLines, getUploads } from "./store";
import { isSample } from "./sample";

export function toDept(seg: string): Department {
  if (seg === "md") return "MD";
  if (seg === "fnb") return "FNB";
  notFound();
}

/** 화면마다 반복되는 준비 — 부서 판정 · 줄 읽기 · 샘플 여부 */
export async function loadDept(seg: string) {
  const department = toDept(seg);
  const [lines, uploads] = await Promise.all([getLines(department), getUploads(department)]);
  return {
    department,
    seg,
    lines,
    uploads,
    /** 지금 보고 있는 것이 샘플인지. 실적으로 착각하지 않도록 화면 맨 위에 띄운다 */
    sampleOnly: uploads.length > 0 && uploads.every((u) => isSample(u.id)),
    label: department === "MD" ? "문구" : "브런치",
  };
}

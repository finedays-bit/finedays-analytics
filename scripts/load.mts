// 파일을 화면 대신 명령줄에서 올린다.
//
// 화면(/upload)과 **같은 함수**를 쓴다 — toSheet · parseRows. 여기서만 되고 화면에서
// 안 되는 일이 생기면 안 되기 때문이다. 한 번에 여러 달을 넣을 때 쓴다.
//
// 저장은 HTTP 가 아니라 Supabase 드라이버를 직접 부른다 — 로그인 PIN 을 스크립트에
// 넣지 않기 위해서다. .env.local 의 SUPABASE_* 를 쓴다.
//
//   npm run load -- --file "…/문구 6월.xlsx" --dept MD --pos "심포니 프로" --month 2026-06
//   npm run load -- --file "…/펼침.csv"      --dept FNB --pos "이지포스"

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import * as XLSX from "xlsx";
import { parseRows, suggestMapping, toSheet, validateMapping } from "../lib/parse.ts";
import type { Department, Upload } from "../lib/types.ts";
import { supabaseDriver } from "../lib/store/supabase.ts";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const file = arg("file");
const dept = (arg("dept") ?? "MD") as Department;
const posName = arg("pos") ?? "알 수 없음";
const month = arg("month");

if (!file) {
  console.error("--file 이 필요합니다");
  process.exit(1);
}

// cellDates 를 끈다 — 시리얼 숫자로 받아 toDateTime 이 UTC 산술로 푼다
const wb = XLSX.read(readFileSync(file), { type: "buffer", raw: true });
const sheetName = wb.SheetNames[0];
const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], {
  header: 1,
  raw: true,
  defval: null,
  blankrows: false,
}) as unknown[][];

const sheet = toSheet(sheetName, matrix);
const mapping = suggestMapping(sheet.headers, posName);

console.log("파일:", basename(file), "| 시트:", sheetName, "|", sheet.rows.length, "행");
console.log("열:", sheet.headers.join(" · "));
console.log("자동 매핑:", JSON.stringify(mapping, null, 1));

const errs = validateMapping(mapping, month);
if (errs.length) {
  console.error("매핑이 성립하지 않습니다:", errs);
  process.exit(1);
}

const res = parseRows(sheet.rows, mapping, dept, "cli", month);
console.log(`읽은 줄 ${res.lines.length} · 버린 줄`, res.skipped);
if (res.suspectedTotalRow) console.warn("합계행 의심:", res.suspectedTotalRow);

if (!month && res.looksMonthly) {
  console.log("모든 줄이 그 달 1일 00:00 입니다 — 월 단위 파일로 저장합니다");
}
const granularity = month || res.looksMonthly ? "month" : "day";

const dates = res.lines.map((l) => l.soldAt.slice(0, 10)).sort();
const body = {
  department: dept,
  uploadedAt: new Date().toISOString().slice(0, 16),
  fileName: basename(file),
  sheetName,
  fromDate: dates[0],
  toDate: dates[dates.length - 1],
  mapping,
  skipped: res.skipped,
  granularity,
};

const id = await supabaseDriver.saveUpload(
  body as Omit<Upload, "id">,
  res.lines.map((l) => ({ ...l, department: dept }))
);
console.log(`저장됨 — upload ${id} · ${res.lines.length}줄`);

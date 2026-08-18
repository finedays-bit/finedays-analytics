import { NextResponse } from "next/server";
import { saveUpload } from "@/lib/store";
import type { SaleLine, Upload } from "@/lib/types";

type Body = Omit<Upload, "id" | "rowCount" | "uploadedAt" | "granularity"> & {
  lines: SaleLine[];
  granularity?: "day" | "month";
};

export async function POST(req: Request) {
  const body = (await req.json()) as Body;

  if (!Array.isArray(body.lines) || body.lines.length === 0) {
    return new NextResponse("저장할 줄이 없습니다", { status: 400 });
  }
  if (body.department !== "MD" && body.department !== "FNB") {
    return new NextResponse("부서가 올바르지 않습니다", { status: 400 });
  }

  const id = crypto.randomUUID();
  const now = new Date();
  // 업로드 시각도 한국 시간으로 남긴다
  const kst = new Date(now.getTime() + (now.getTimezoneOffset() + 540) * 60000)
    .toISOString()
    .slice(0, 16);

  const upload: Upload = {
    id,
    department: body.department,
    fileName: body.fileName,
    sheetName: body.sheetName,
    rowCount: body.lines.length,
    fromDate: body.fromDate,
    toDate: body.toDate,
    uploadedAt: kst,
    mapping: body.mapping,
    skipped: body.skipped ?? [],
    granularity: body.granularity === "month" ? "month" : "day",
  };

  await saveUpload(
    upload,
    body.lines.map((l) => ({ ...l, uploadId: id, department: body.department }))
  );

  return NextResponse.json({ id, rowCount: upload.rowCount });
}

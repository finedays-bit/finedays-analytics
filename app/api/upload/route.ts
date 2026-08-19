import { NextResponse } from "next/server";
import { saveUpload } from "@/lib/store";
import { getSession } from "@/lib/auth";
import type { SaleLine, Upload } from "@/lib/types";

type Body = Omit<Upload, "id" | "rowCount" | "uploadedAt" | "granularity"> & {
  lines: SaleLine[];
  granularity?: "day" | "month";
};

export async function POST(req: Request) {
  // 화면을 숨기는 것으로는 부족하다. 쓰는 자리는 서버가 막는다
  const session = await getSession();
  if (!session) return new NextResponse("로그인이 필요합니다", { status: 401 });

  const body = (await req.json()) as Body;

  if (!Array.isArray(body.lines) || body.lines.length === 0) {
    return new NextResponse("저장할 줄이 없습니다", { status: 400 });
  }
  if (body.department !== "MD" && body.department !== "FNB") {
    return new NextResponse("부서가 올바르지 않습니다", { status: 400 });
  }
  if (session.role !== "owner" && !session.departments.includes(body.department)) {
    return new NextResponse("그 부서로는 올릴 수 없습니다", { status: 403 });
  }

  const now = new Date();
  // 업로드 시각도 한국 시간으로 남긴다
  const kst = new Date(now.getTime() + (now.getTimezoneOffset() + 540) * 60000)
    .toISOString()
    .slice(0, 16);

  const upload: Omit<Upload, "id"> = {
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

  const id = await saveUpload(
    upload,
    body.lines.map((l) => ({ ...l, department: body.department })),
    session.sid
  );

  return NextResponse.json({ id, rowCount: upload.rowCount });
}

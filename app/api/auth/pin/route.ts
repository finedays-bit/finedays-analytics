import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { bumpPinAttempt, getStaffWithHash } from "@/lib/store";
import { LAST_STAFF_COOKIE, SESSION_COOKIE, SESSION_MAX_AGE, signSession } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { staff_id?: string; pin?: string } | null;
  const staffId = body?.staff_id;
  const pin = body?.pin;
  if (!staffId || !pin || !/^\d{4}$/.test(pin)) {
    return NextResponse.json({ error: "번호가 다릅니다. 다시 눌러주세요." }, { status: 400 });
  }

  // 계정을 잠그지는 않는다 — 못 들어오게 만드는 쪽이 손해가 크다. 속도만 제한한다
  const tries = await bumpPinAttempt(staffId);
  if (tries > 10) {
    return NextResponse.json({ error: "잠시 뒤에 다시 눌러주세요." }, { status: 429 });
  }

  const staff = await getStaffWithHash(staffId);
  if (!staff || !staff.is_active || !(await bcrypt.compare(pin, staff.pin_hash))) {
    return NextResponse.json({ error: "번호가 다릅니다. 다시 눌러주세요." }, { status: 401 });
  }

  const token = await signSession({
    sid: staff.id,
    name: staff.name,
    role: staff.role,
    departments: staff.departments,
  });

  const home =
    staff.role === "owner" || staff.departments.includes("MD") ? "/md" : "/fnb";

  const res = NextResponse.json({ ok: true, home });
  const secure = process.env.NODE_ENV === "production";
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  res.cookies.set(LAST_STAFF_COOKIE, staff.id, {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}

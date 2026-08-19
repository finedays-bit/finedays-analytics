import { SignJWT, jwtVerify } from "jose";
import type { Department } from "./types";

// 운영앱(`~/finedays-ops/src/lib/session.ts`)과 같은 방식이고 같은 SESSION_SECRET 을 쓴다.
// 직원이 앱마다 다른 번호를 외우지 않게 하려고 `staff` 테이블도 그대로 공유한다.
// 쿠키 이름만 다르다 — 나중에 같은 도메인 아래로 합칠 때 서로를 덮어쓰지 않도록.

export const SESSION_COOKIE = "fda_session";
/** 이 기기가 마지막으로 로그인한 이름. httpOnly 가 아니어야 첫 화면에서 바로 쓴다 */
export const LAST_STAFF_COOKIE = "fda_last_staff";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30일

export type Role = "staff" | "owner";

export interface Session {
  sid: string;
  name: string;
  role: Role;
  /** 이 사람이 볼 수 있는 부서. owner 는 전부 */
  departments: Department[];
}

const DEV_SECRET = "finedays-analytics-dev-only-secret";

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET 이 없습니다. Vercel 환경변수에 등록해 주세요.");
    }
    return new TextEncoder().encode(DEV_SECRET);
  }
  return new TextEncoder().encode(s);
}

export async function signSession(s: Session): Promise<string> {
  return new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const p = payload as unknown as Session;
    if (!p?.sid || !p?.role || !Array.isArray(p?.departments)) return null;
    return { sid: p.sid, name: p.name, role: p.role, departments: p.departments };
  } catch {
    return null;
  }
}

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Department } from "./types";
import { SESSION_COOKIE, verifySession, type Session } from "./session";

/**
 * 화면을 숨기는 것이 아니라 서버가 막는다.
 * 데이터를 읽는 모든 자리의 **첫 줄**이 이 함수들 중 하나여야 한다.
 * 직원 PIN 으로 소정님 화면 주소를 직접 쳤을 때 응답 본문에 숫자가 나가지 않는지가 판정 기준이다.
 */

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  return verifySession(jar.get(SESSION_COOKIE)?.value);
}

export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export async function requireOwner(): Promise<Session> {
  const s = await requireUser();
  if (s.role !== "owner") redirect("/md");
  return s;
}

/** 그 부서를 볼 수 있는 사람인가. 아니면 아예 화면을 안 준다 */
export async function requireDept(dept: Department): Promise<Session> {
  const s = await requireUser();
  if (s.role !== "owner" && !s.departments.includes(dept)) redirect("/" + segOf(s));
  return s;
}

export const segOf = (s: Session) =>
  s.role === "owner" || s.departments.includes("MD") ? "md" : "fnb";

/**
 * 이 사람이 볼 수 있는 부서 목록. 화면 위쪽 부서 전환에 쓴다.
 * 직원에게는 자기 부서만 보이고, 다른 부서 주소를 직접 쳐도 requireDept 가 막는다.
 */
export const visibleDepts = (s: Session): Department[] =>
  s.role === "owner" ? ["MD", "FNB"] : s.departments;

/**
 * 작가·매입처별 매출은 소정님만 본다.
 * 정산으로 이어지는 숫자라 직원에게 열어둘 자리가 아니다. 화면에서 빼는 것이 아니라
 * 서버에서 계산 자체를 하지 않는다.
 */
export const canSeeVendorBreakdown = (s: Session) => s.role === "owner";

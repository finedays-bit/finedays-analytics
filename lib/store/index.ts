import "server-only";
import type { Department } from "../types";
import type { Driver } from "./types";
import { localDriver } from "./local";
import { supabaseDriver } from "./supabase";

/**
 * 환경변수가 있으면 Supabase, 없으면 파일 한 장.
 *
 * 배포에서는 반드시 Supabase 여야 한다 — Vercel 은 파일시스템이 읽기 전용이라
 * 로컬 드라이버로 올리면 업로드가 조용히 사라진다. 그래서 production 에서
 * 환경변수가 없으면 켜지지 않고 죽는다. 조용히 잘못 도는 것보다 낫다.
 */
function driver(): Driver {
  const hasSupabase = !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (hasSupabase) return supabaseDriver;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 가 없습니다. " +
        "배포에서는 파일 저장소를 쓸 수 없습니다 — 업로드가 사라집니다."
    );
  }
  return localDriver;
}

export const usingSupabase = () =>
  !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

export const getLines = (d: Department) => driver().getLines(d);
export const getUploads = (d?: Department) => driver().getUploads(d);
export const getMappings = () => driver().getMappings();
export const saveUpload: Driver["saveUpload"] = (u, l, by) => driver().saveUpload(u, l, by);
export const deleteUpload = (id: string) => driver().deleteUpload(id);
export const listStaff = () => driver().listStaff();
export const getStaffWithHash = (id: string) => driver().getStaffWithHash(id);
export const bumpPinAttempt = (id: string) => driver().bumpPinAttempt(id);

export type { Driver, StaffRow } from "./types";

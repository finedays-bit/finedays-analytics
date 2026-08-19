import type { ColumnMapping, Department, SaleLine, Upload } from "../types";

export type StaffRow = {
  id: string;
  name: string;
  departments: Department[];
  role: "staff" | "owner";
};

/**
 * 저장소 드라이버.
 *
 * 두 개가 같은 인터페이스를 구현한다 — `local`(파일 한 장)과 `supabase`.
 * **한쪽만 고치면 로컬과 배포에서 동작이 갈린다.** 로직을 바꾸면 둘 다 고친다.
 * 운영앱 `~/finedays-ops/AGENTS.md` 가 같은 규칙을 두고 있고, 같은 이유다.
 */
export interface Driver {
  getLines(department: Department): Promise<SaleLine[]>;
  getUploads(department?: Department): Promise<Upload[]>;
  getMappings(): Promise<ColumnMapping[]>;
  /** 저장하고 새 upload id 를 돌려준다 */
  saveUpload(upload: Omit<Upload, "id">, lines: SaleLine[], uploadedBy?: string): Promise<string>;
  deleteUpload(id: string): Promise<void>;

  /** 로그인 — 운영앱의 staff 테이블을 그대로 쓴다 */
  listStaff(): Promise<StaffRow[]>;
  getStaffWithHash(
    id: string
  ): Promise<(StaffRow & { is_active: boolean; pin_hash: string }) | null>;
  bumpPinAttempt(staffId: string): Promise<number>;
}

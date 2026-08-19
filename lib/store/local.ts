import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import type { ColumnMapping, SaleLine, Upload } from "../types";
import type { Driver, StaffRow } from "./types";
import { buildSample } from "../sample";

/**
 * 개발용 저장소 — `.data/db.json` 파일 한 장.
 *
 * 배포(Vercel)에서는 쓸 수 없다. 파일시스템이 읽기 전용이고 요청마다 초기화되기 때문에
 * 올려도 업로드가 사라진다. 그래서 환경변수가 있으면 index.ts 가 Supabase 를 고른다.
 */

export type Db = {
  uploads: Upload[];
  lines: SaleLine[];
  mappings: ColumnMapping[];
};

const DB_PATH = path.join(process.cwd(), ".data", "db.json");
const EMPTY: Db = { uploads: [], lines: [], mappings: [] };

async function read(): Promise<Db> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    const db = JSON.parse(raw) as Db;
    return { uploads: db.uploads ?? [], lines: db.lines ?? [], mappings: db.mappings ?? [] };
  } catch {
    return EMPTY;
  }
}

async function write(db: Db): Promise<void> {
  await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(db), "utf8");
}

/**
 * 아무것도 없으면 샘플을 깔아준다.
 * 샘플은 `isSample: true` 로 표시되고 화면 맨 위에 그렇다고 띄운다 —
 * 실적으로 착각할 여지를 남기지 않는다. /uploads 에서 지울 수 있다.
 */
async function getDb(): Promise<Db> {
  const db = await read();
  if (db.uploads.length === 0) {
    const seeded = buildSample();
    await write(seeded);
    return seeded;
  }
  return db;
}

/** 로컬에서 로그인 화면을 눌러보기 위한 계정. 실제 사람이 아니고 배포에는 없다 */
const DEV_STAFF: StaffRow[] = [
  { id: "dev-owner", name: "소정 (개발용)", departments: ["MD", "FNB"], role: "owner" },
  { id: "dev-md", name: "문구 직원 (개발용)", departments: ["MD"], role: "staff" },
  { id: "dev-fnb", name: "브런치 직원 (개발용)", departments: ["FNB"], role: "staff" },
];
const DEV_PIN = "0000";

export const localDriver: Driver = {
  async getLines(department) {
    const db = await getDb();
    return db.lines.filter((l) => l.department === department);
  },

  async getUploads(department) {
    const db = await getDb();
    const us = department ? db.uploads.filter((u) => u.department === department) : db.uploads;
    return [...us].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  },

  async getMappings() {
    return (await getDb()).mappings;
  },

  async saveUpload(upload, lines) {
    const db = await getDb();
    const dup = db.uploads.find(
      (u) =>
        u.department === upload.department &&
        u.fileName === upload.fileName &&
        u.fromDate === upload.fromDate &&
        u.toDate === upload.toDate
    );
    if (dup) {
      db.uploads = db.uploads.filter((u) => u.id !== dup.id);
      db.lines = db.lines.filter((l) => l.uploadId !== dup.id);
    }

    const id = crypto.randomUUID();
    db.uploads.push({ ...upload, id });
    db.lines.push(...lines.map((l) => ({ ...l, uploadId: id })));

    const i = db.mappings.findIndex((m) => m.posName === upload.mapping.posName);
    if (i >= 0) db.mappings[i] = upload.mapping;
    else db.mappings.push(upload.mapping);

    await write(db);
    return id;
  },

  async deleteUpload(id) {
    const db = await getDb();
    db.uploads = db.uploads.filter((u) => u.id !== id);
    db.lines = db.lines.filter((l) => l.uploadId !== id);
    await write(db);
  },

  async listStaff() {
    return DEV_STAFF;
  },

  async getStaffWithHash(id) {
    const s = DEV_STAFF.find((x) => x.id === id);
    if (!s) return null;
    return { ...s, is_active: true, pin_hash: await bcrypt.hash(DEV_PIN, 8) };
  },

  async bumpPinAttempt() {
    return 1;
  },
};

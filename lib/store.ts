import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { ColumnMapping, Department, SaleLine, Upload } from "./types";
import { buildSample } from "./sample";

// 저장소.
//
// 지금은 `.data/db.json` 파일 한 장이다. Supabase 드라이버는 5단계에서 붙인다
// (PRD 7장). 그때까지 소정님이 POS 파일을 올려서 바로 써볼 수 있게 하려고
// 이 단계에서는 설정 없이 도는 것을 우선했다.
//
// 화면과 API 는 이 파일의 함수만 부른다. 드라이버가 바뀌어도 여기만 고친다.

export type Db = {
  uploads: Upload[];
  lines: SaleLine[];
  /** POS 이름별 열 매핑. 한 번 정하면 다음 업로드에서 자동으로 붙는다 */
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
export async function getDb(): Promise<Db> {
  const db = await read();
  if (db.uploads.length === 0) {
    const seeded = buildSample();
    await write(seeded);
    return seeded;
  }
  return db;
}

export async function getLines(department: Department): Promise<SaleLine[]> {
  const db = await getDb();
  return db.lines.filter((l) => l.department === department);
}

export async function getUploads(department?: Department): Promise<Upload[]> {
  const db = await getDb();
  const us = department ? db.uploads.filter((u) => u.department === department) : db.uploads;
  return [...us].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function getMappings(): Promise<ColumnMapping[]> {
  const db = await getDb();
  return db.mappings;
}

export async function saveUpload(upload: Upload, lines: SaleLine[]): Promise<void> {
  const db = await getDb();
  // 같은 파일을 두 번 올리면 두 벌이 된다. 같은 이름·같은 부서·같은 기간은 갈아끼운다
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

  db.uploads.push(upload);
  db.lines.push(...lines);

  const i = db.mappings.findIndex((m) => m.posName === upload.mapping.posName);
  if (i >= 0) db.mappings[i] = upload.mapping;
  else db.mappings.push(upload.mapping);

  await write(db);
}

export async function deleteUpload(id: string): Promise<void> {
  const db = await getDb();
  db.uploads = db.uploads.filter((u) => u.id !== id);
  db.lines = db.lines.filter((l) => l.uploadId !== id);
  await write(db);
}

/** 어느 업로드에서 온 숫자인지 화면에 붙이기 위한 조회 */
export async function uploadsCovering(department: Department, from: string, to: string) {
  const us = await getUploads(department);
  return us.filter((u) => !(u.toDate < from || u.fromDate > to));
}

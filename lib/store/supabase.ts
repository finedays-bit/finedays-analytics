// 여기에는 'server-only' 를 걸지 않는다 — 적재 스크립트(scripts/load.mts)가 이 드라이버를
// 직접 부르기 때문이다. 앱 코드는 lib/store/index.ts 를 거치고 거기에 걸려 있다.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ColumnMapping, Department, SaleLine, Upload } from "../types";
import type { Driver } from "./types";

/**
 * 서버 전용. service role 키로만 붙는다 — 브라우저에는 Supabase 키를 내려보내지 않는다.
 * 누가 무엇을 볼 수 있는지는 이 계층이 아니라 `lib/auth.ts` 가 판단한다.
 */
let client: SupabaseClient | null = null;
function sb(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 가 없습니다");
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

type UploadRow = {
  id: string;
  department: Department;
  file_name: string;
  sheet_name: string;
  row_count: number;
  from_date: string;
  to_date: string;
  granularity: "day" | "month";
  mapping: ColumnMapping;
  skipped: { reason: string; count: number }[];
  uploaded_at: string;
};

type LineRow = {
  upload_id: string;
  department: Department;
  sold_at: string;
  receipt_no: string | null;
  member_no: string | null;
  product_code: string | null;
  product_name: string;
  vendor: string | null;
  category: string | null;
  qty: number;
  amount: number;
  discount: number | null;
  channel: string | null;
  payment_method: string | null;
  stock: number | null;
};

const toUpload = (r: UploadRow): Upload => ({
  id: r.id,
  department: r.department,
  fileName: r.file_name,
  sheetName: r.sheet_name,
  rowCount: r.row_count,
  fromDate: r.from_date,
  toDate: r.to_date,
  granularity: r.granularity,
  mapping: r.mapping,
  skipped: r.skipped ?? [],
  // 화면은 한국 시간 "YYYY-MM-DDTHH:mm" 만 쓴다
  uploadedAt: kst(r.uploaded_at),
});

function kst(iso: string): string {
  const d = new Date(iso);
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  return k.toISOString().slice(0, 16);
}

const nz = <T>(v: T | null): T | undefined => (v == null ? undefined : v);

const toLine = (r: LineRow): SaleLine => ({
  uploadId: r.upload_id,
  department: r.department,
  soldAt: r.sold_at,
  receiptNo: nz(r.receipt_no),
  memberNo: nz(r.member_no),
  productCode: nz(r.product_code),
  productName: r.product_name,
  vendor: nz(r.vendor),
  category: nz(r.category),
  qty: r.qty,
  amount: r.amount,
  discount: nz(r.discount),
  channel: nz(r.channel),
  paymentMethod: nz(r.payment_method),
  stock: nz(r.stock),
});

/** Supabase 는 한 번에 1000행씩만 돌려준다. 전부 받을 때까지 이어서 받는다 */
async function fetchAllLines(department: Department): Promise<SaleLine[]> {
  const out: SaleLine[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb()
      .from("analytics_sale_line")
      .select("*")
      .eq("department", department)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as LineRow[];
    out.push(...rows.map(toLine));
    if (rows.length < PAGE) return out;
  }
}

export const supabaseDriver: Driver = {
  async getLines(department) {
    return fetchAllLines(department);
  },

  async getUploads(department) {
    let q = sb().from("analytics_upload").select("*").order("uploaded_at", { ascending: false });
    if (department) q = q.eq("department", department);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return ((data ?? []) as UploadRow[]).map(toUpload);
  },

  async getMappings() {
    const { data, error } = await sb().from("analytics_mapping").select("*");
    if (error) throw new Error(error.message);
    return ((data ?? []) as { mapping: ColumnMapping }[]).map((r) => r.mapping);
  },

  async saveUpload(upload, lines, uploadedBy) {
    // 같은 파일을 두 번 올리면 두 벌이 된다. 같은 이름·부서·기간은 갈아끼운다
    const { data: dup } = await sb()
      .from("analytics_upload")
      .select("id")
      .eq("department", upload.department)
      .eq("file_name", upload.fileName)
      .eq("from_date", upload.fromDate)
      .eq("to_date", upload.toDate);
    for (const d of (dup ?? []) as { id: string }[]) {
      // sale_line 은 on delete cascade 라 같이 지워진다
      await sb().from("analytics_upload").delete().eq("id", d.id);
    }

    const { data: ins, error: e1 } = await sb()
      .from("analytics_upload")
      .insert({
        department: upload.department,
        file_name: upload.fileName,
        sheet_name: upload.sheetName,
        row_count: upload.rowCount,
        from_date: upload.fromDate,
        to_date: upload.toDate,
        granularity: upload.granularity,
        mapping: upload.mapping,
        skipped: upload.skipped,
        uploaded_by: uploadedBy ?? null,
      })
      .select("id")
      .single();
    if (e1) throw new Error(e1.message);
    const uploadId = (ins as { id: string }).id;

    // 줄 수가 수천이라 한 번에 넣으면 요청이 터진다. 500줄씩 끊는다
    const CHUNK = 500;
    for (let i = 0; i < lines.length; i += CHUNK) {
      const rows = lines.slice(i, i + CHUNK).map((l) => ({
        upload_id: uploadId,
        department: upload.department,
        sold_at: l.soldAt,
        receipt_no: l.receiptNo ?? null,
        member_no: l.memberNo ?? null,
        product_code: l.productCode ?? null,
        product_name: l.productName,
        vendor: l.vendor ?? null,
        category: l.category ?? null,
        qty: l.qty,
        amount: l.amount,
        discount: l.discount ?? null,
        channel: l.channel ?? null,
        payment_method: l.paymentMethod ?? null,
        stock: l.stock ?? null,
      }));
      const { error } = await sb().from("analytics_sale_line").insert(rows);
      if (error) {
        // 반쯤 들어간 채로 두면 매출이 어중간하게 늘어난다. 통째로 되돌린다
        await sb().from("analytics_upload").delete().eq("id", uploadId);
        throw new Error(error.message);
      }
    }

    await sb()
      .from("analytics_mapping")
      .upsert(
        { pos_name: upload.mapping.posName, mapping: upload.mapping, updated_at: new Date().toISOString() },
        { onConflict: "pos_name" }
      );

    return uploadId;
  },

  async deleteUpload(id) {
    const { error } = await sb().from("analytics_upload").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  async listStaff() {
    const { data, error } = await sb()
      .from("staff")
      .select("id, name, departments, role, is_active, sort")
      .eq("is_active", true)
      .order("sort");
    if (error) throw new Error(error.message);
    return (data ?? []) as {
      id: string;
      name: string;
      departments: Department[];
      role: "staff" | "owner";
    }[];
  },

  async getStaffWithHash(id) {
    const { data } = await sb()
      .from("staff")
      .select("id, name, departments, role, is_active, pin_hash")
      .eq("id", id)
      .maybeSingle();
    return (data as {
      id: string;
      name: string;
      departments: Department[];
      role: "staff" | "owner";
      is_active: boolean;
      pin_hash: string;
    } | null) ?? null;
  },

  async bumpPinAttempt(staffId) {
    // 운영앱이 만들어둔 함수를 그대로 쓴다
    const { data, error } = await sb().rpc("bump_pin_attempt", { p_staff: staffId });
    if (error) return 1; // 제한 장치가 고장나도 로그인 자체는 막지 않는다
    return Number(data ?? 1);
  },
};

import Link from "next/link";
import { revalidatePath } from "next/cache";
import { deleteUpload, getUploads } from "@/lib/store";
import { DEPT_LABEL } from "@/lib/types";
import { isSample } from "@/lib/sample";
import { fmtNum } from "@/lib/date";
import { Card, Empty, PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export default async function Page() {
  await requireUser();
  const uploads = await getUploads();

  async function remove(formData: FormData) {
    "use server";
    // 서버 액션은 주소만 알면 부를 수 있다. 여기서도 다시 막는다
    await requireUser();
    const id = String(formData.get("id"));
    await deleteUpload(id);
    revalidatePath("/uploads");
    revalidatePath("/md");
    revalidatePath("/fnb");
  }

  return (
    <>
      <PageHead
        title="업로드 이력"
        sub="리포트의 모든 숫자는 여기 있는 파일에서 나옵니다. 지우면 그 파일에서 온 줄이 함께 사라집니다."
      />

      <Card>
        {uploads.length === 0 ? (
          <Empty>
            아직 없습니다.{" "}
            <Link href="/upload" style={{ textDecoration: "underline" }}>
              업로드
            </Link>
            부터 해주세요.
          </Empty>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>파일</th>
                  <th>부서</th>
                  <th>POS</th>
                  <th>기간</th>
                  <th className="num">줄</th>
                  <th className="num">버린 줄</th>
                  <th>올린 때</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {uploads.map((u) => (
                  <tr key={u.id}>
                    <td>
                      {u.fileName}
                      {isSample(u.id) ? (
                        <div style={{ fontSize: 11, color: "var(--down)" }}>샘플 — 실적 아님</div>
                      ) : null}
                      <div style={{ fontSize: 11, color: "var(--ink-3)" }}>시트 {u.sheetName}</div>
                    </td>
                    <td>{DEPT_LABEL[u.department]}</td>
                    <td>{u.mapping.posName}</td>
                    <td>
                      {u.fromDate} ~ {u.toDate}
                    </td>
                    <td className="num">{fmtNum(u.rowCount)}</td>
                    <td className="num">
                      {u.skipped.length === 0
                        ? "-"
                        : fmtNum(u.skipped.reduce((s, x) => s + x.count, 0))}
                      {u.skipped.length > 0 ? (
                        <div style={{ fontSize: 11, color: "var(--ink-3)", textAlign: "right" }}>
                          {u.skipped.map((s) => s.reason).join(" · ")}
                        </div>
                      ) : null}
                    </td>
                    <td>{u.uploadedAt.replace("T", " ")}</td>
                    <td>
                      <form action={remove}>
                        <input type="hidden" name="id" value={u.id} />
                        <button className="btn ghost" type="submit">
                          지우기
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

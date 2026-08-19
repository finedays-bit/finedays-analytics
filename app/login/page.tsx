import { redirect } from "next/navigation";
import { listStaff, usingSupabase } from "@/lib/store";
import { getSession, segOf } from "@/lib/auth";
import LoginClient from "@/components/LoginClient";
import { Card, PageHead } from "@/components/ui";

export default async function Page() {
  const s = await getSession();
  if (s) redirect("/" + segOf(s));

  // 설정이 안 끝났을 때 500 을 던지지 않는다. 무엇이 없는지를 화면에 적는다.
  // (driver() 는 동기적으로 throw 한다 — .catch() 로는 안 잡힌다. try 로 감싸야 한다)
  if (!usingSupabase()) {
    return (
      <>
        <PageHead title="설정이 아직 안 끝났습니다" />
        <Card title="환경변수 3개가 필요합니다">
          <div className="empty">
            Vercel → 이 프로젝트 → Settings → Environment Variables 에 아래 세 개를 넣고 다시
            배포하면 열립니다. 운영앱(finedays-ops) 프로젝트에 있는 값과 같습니다.
            <ul style={{ marginTop: 10 }}>
              <li>
                <code>SUPABASE_URL</code>
              </li>
              <li>
                <code>SUPABASE_SERVICE_ROLE_KEY</code>
              </li>
              <li>
                <code>SESSION_SECRET</code>
              </li>
            </ul>
            그리고 Supabase SQL Editor 에서{" "}
            <code>supabase/migrations/0001_analytics.sql</code> 을 한 번 실행해야 표가 생깁니다.
          </div>
        </Card>
      </>
    );
  }

  let staff: Awaited<ReturnType<typeof listStaff>> = [];
  let error = "";
  try {
    // 이름과 부서만 내려보낸다. pin_hash 는 조회에서부터 빼고 있다
    staff = await listStaff();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  return (
    <>
      <PageHead title="파인데이즈 매출 분석기" sub="운영앱과 같은 이름·같은 번호로 들어옵니다." />
      {error ? (
        <div className="notice">
          <strong>직원 목록을 불러오지 못했습니다.</strong> {error}
          <div style={{ marginTop: 6 }}>
            Supabase 에 <code>0001_analytics.sql</code> 을 실행했는지, 환경변수가 맞는지 확인해
            주세요.
          </div>
        </div>
      ) : null}
      <LoginClient staff={staff} />
    </>
  );
}

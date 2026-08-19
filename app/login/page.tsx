import { redirect } from "next/navigation";
import { listStaff } from "@/lib/store";
import { getSession, segOf } from "@/lib/auth";
import LoginClient from "@/components/LoginClient";
import { PageHead } from "@/components/ui";

export default async function Page() {
  const s = await getSession();
  if (s) redirect("/" + segOf(s));

  // 이름과 부서만 내려보낸다. pin_hash 는 조회에서부터 빼고 있다
  const staff = await listStaff().catch(() => []);

  return (
    <>
      <PageHead title="파인데이즈 매출 분석기" sub="운영앱과 같은 이름·같은 번호로 들어옵니다." />
      <LoginClient staff={staff} />
    </>
  );
}

import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";
import { visibleDepts } from "@/lib/auth";

export const metadata: Metadata = {
  title: "파인데이즈 매출 분석기",
  description: "POS 매출 상세에서 주간·월간 리포트를 만든다",
  // 매출 숫자가 있는 앱이다. 검색에 걸리지 않게 한다
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  return (
    <html lang="ko">
      <body>
        <Nav name={s?.name} depts={s ? visibleDepts(s) : undefined} />
        <main className="shell">{children}</main>
      </body>
    </html>
  );
}

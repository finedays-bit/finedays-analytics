import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/Nav";

export const metadata: Metadata = {
  title: "파인데이즈 매출 분석기",
  description: "POS 매출 상세에서 주간·월간 리포트를 만든다",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <Nav />
        <main className="shell">{children}</main>
      </body>
    </html>
  );
}

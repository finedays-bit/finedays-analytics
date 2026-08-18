"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "", label: "대시보드" },
  { href: "/week", label: "주간 리포트" },
  { href: "/month", label: "월간 리포트" },
  { href: "/products", label: "상품" },
  { href: "/customers", label: "소비형태" },
];

export default function Nav() {
  const path = usePathname() ?? "/md";
  // /md/week -> md
  const seg = path.split("/")[1];
  const dept = seg === "fnb" ? "fnb" : "md";
  const rest = "/" + path.split("/").slice(2).join("/");
  const tail = rest === "/" ? "" : rest;

  return (
    <div className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          파인데이즈 <span>매출 분석기</span>
        </div>

        <div className="deptswitch">
          <Link href={"/md" + tail} data-on={dept === "md" ? "1" : "0"}>
            문구
          </Link>
          <Link href={"/fnb" + tail} data-on={dept === "fnb" ? "1" : "0"}>
            브런치
          </Link>
        </div>

        <nav className="nav">
          {TABS.map((t) => {
            const href = "/" + dept + t.href;
            const on = t.href === "" ? path === "/" + dept : path.startsWith(href);
            return (
              <Link key={t.href} href={href} data-on={on ? "1" : "0"}>
                {t.label}
              </Link>
            );
          })}
          <Link href="/upload" data-on={path.startsWith("/upload") ? "1" : "0"}>
            업로드
          </Link>
        </nav>
      </div>
    </div>
  );
}

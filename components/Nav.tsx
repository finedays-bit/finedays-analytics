"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Department } from "@/lib/types";

const TABS = [
  { href: "", label: "대시보드" },
  { href: "/week", label: "주간 리포트" },
  { href: "/month", label: "월간 리포트" },
  { href: "/products", label: "상품" },
  { href: "/customers", label: "소비형태" },
];

const SEG: Record<Department, string> = { MD: "md", FNB: "fnb" };
const LABEL: Record<Department, string> = { MD: "문구", FNB: "브런치" };

export default function Nav({
  name,
  depts,
}: {
  /** 로그인 안 했으면 없다 — 그때는 막대를 아예 그리지 않는다 */
  name?: string;
  depts?: Department[];
}) {
  const router = useRouter();
  const path = usePathname() ?? "/";

  if (!name || !depts?.length) {
    return (
      <div className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            파인데이즈 <span>매출 분석기</span>
          </div>
        </div>
      </div>
    );
  }

  const seg = path.split("/")[1];
  const cur = seg === "fnb" ? "fnb" : "md";
  const tail = "/" + path.split("/").slice(2).join("/");
  const rest = tail === "/" ? "" : tail;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          파인데이즈 <span>매출 분석기</span>
        </div>

        {/* 볼 수 있는 부서가 하나뿐이면 전환 버튼을 띄우지 않는다 */}
        {depts.length > 1 ? (
          <div className="deptswitch">
            {depts.map((d) => (
              <Link key={d} href={"/" + SEG[d] + rest} data-on={cur === SEG[d] ? "1" : "0"}>
                {LABEL[d]}
              </Link>
            ))}
          </div>
        ) : (
          <div className="chip" data-on="1">
            {LABEL[depts[0]]}
          </div>
        )}

        <nav className="nav">
          {TABS.map((t) => {
            const href = "/" + cur + t.href;
            const on = t.href === "" ? path === "/" + cur : path.startsWith(href);
            return (
              <Link key={t.href} href={href} data-on={on ? "1" : "0"}>
                {t.label}
              </Link>
            );
          })}
          <Link href="/upload" data-on={path.startsWith("/upload") ? "1" : "0"}>
            업로드
          </Link>
          <span style={{ color: "var(--ink-3)" }}>·</span>
          <button
            onClick={() => void logout()}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              color: "var(--ink-3)",
              fontSize: 13,
            }}
            title={name + " 로 로그인됨"}
          >
            {name} 나가기
          </button>
        </nav>
      </div>
    </div>
  );
}

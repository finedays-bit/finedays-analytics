"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { StaffRow } from "@/lib/store";

const DEPT_LABEL: Record<string, string> = { MD: "문구", FNB: "브런치" };

export default function LoginClient({ staff }: { staff: StaffRow[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<StaffRow | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // 이 기기가 마지막으로 로그인한 사람을 먼저 띄운다
  useEffect(() => {
    const last = document.cookie
      .split("; ")
      .find((c) => c.startsWith("fda_last_staff="))
      ?.split("=")[1];
    if (last) {
      const s = staff.find((x) => x.id === last);
      if (s) setPicked(s);
    }
  }, [staff]);

  async function submit(value: string) {
    if (!picked || value.length !== 4) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/pin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ staff_id: picked.id, pin: value }),
    });
    if (res.ok) {
      const { home } = (await res.json()) as { home: string };
      router.push(home);
      router.refresh();
    } else {
      const { error } = (await res.json().catch(() => ({ error: "다시 시도해주세요" }))) as {
        error: string;
      };
      setError(error);
      setPin("");
      setBusy(false);
    }
  }

  function press(d: string) {
    if (busy) return;
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) void submit(next);
  }

  if (!picked) {
    return (
      <section className="card">
        <h2>누구세요?</h2>
        <div className="hint">이름을 고르면 번호를 물어봅니다.</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {staff.map((s) => (
            <button
              key={s.id}
              className="btn ghost"
              onClick={() => {
                setPicked(s);
                setPin("");
                setError("");
              }}
              style={{ padding: "12px 20px" }}
            >
              {s.name}
              <span style={{ color: "var(--ink-3)", fontWeight: 400, marginLeft: 8, fontSize: 12 }}>
                {s.role === "owner" ? "전체" : s.departments.map((d) => DEPT_LABEL[d]).join("·")}
              </span>
            </button>
          ))}
        </div>
        {staff.length === 0 ? (
          <div className="empty">
            직원 목록을 불러오지 못했습니다. Supabase 연결을 확인해주세요.
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className="card" style={{ maxWidth: 340 }}>
      <h2>{picked.name}</h2>
      <div className="hint">운영앱과 같은 4자리 번호입니다.</div>

      <div style={{ display: "flex", gap: 10, margin: "6px 0 18px" }}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            style={{
              width: 14,
              height: 14,
              borderRadius: "50%",
              background: i < pin.length ? "var(--accent)" : "var(--line-strong)",
            }}
          />
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} className="btn ghost" style={{ padding: "16px 0" }} onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <button
          className="btn ghost"
          style={{ padding: "16px 0" }}
          onClick={() => {
            setPicked(null);
            setPin("");
          }}
        >
          이름
        </button>
        <button className="btn ghost" style={{ padding: "16px 0" }} onClick={() => press("0")}>
          0
        </button>
        <button
          className="btn ghost"
          style={{ padding: "16px 0" }}
          onClick={() => setPin(pin.slice(0, -1))}
        >
          ←
        </button>
      </div>

      {error ? (
        <div className="notice" style={{ marginTop: 14, marginBottom: 0 }}>
          {error}
        </div>
      ) : null}
      {busy ? <div className="hint" style={{ marginTop: 12 }}>확인 중…</div> : null}
    </section>
  );
}

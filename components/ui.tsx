import type { ReactNode } from "react";
import { fmtWon, WEEKDAY_LABEL } from "@/lib/date";
import type { Signal } from "@/lib/signals";
import type { Upload } from "@/lib/types";

export function PageHead({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <div className="pagehead">
      <h1>{title}</h1>
      {sub ? <div className="sub">{sub}</div> : null}
    </div>
  );
}

export function Card({
  title,
  hint,
  children,
}: {
  title?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card">
      {title ? <h2>{title}</h2> : null}
      {hint ? <div className="hint">{hint}</div> : null}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  na,
  delta,
}: {
  label: string;
  /** null 이면 계산하지 않았다는 뜻이다. 0 으로 바꿔 채우지 않는다 */
  value: string | null;
  /** value 가 null 일 때 대신 보여줄 이유 */
  na?: string;
  delta?: { text: string; tone: "up" | "down" | "flat" };
}) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      {value == null ? (
        <div className="value na">{na ?? "계산할 수 없음"}</div>
      ) : (
        <div className="value">{value}</div>
      )}
      {delta ? <div className={"delta " + delta.tone}>{delta.text}</div> : null}
    </div>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <div className="stats">{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

/** 리포트의 모든 숫자에 "어느 파일 · 어느 기간 · 몇 행"을 붙인다 */
export function SourceNote({ uploads, period }: { uploads: Upload[]; period?: string }) {
  if (uploads.length === 0) return null;
  const rows = uploads.reduce((s, u) => s + u.rowCount, 0);
  return (
    <div className="source">
      출처: {uploads.map((u) => u.fileName).join(", ")} · 총 {rows.toLocaleString("ko-KR")}행
      {period ? " · 기간 " + period : ""}
    </div>
  );
}

export function Signals({ signals }: { signals: Signal[] }) {
  if (signals.length === 0)
    return <Empty>규칙에 걸린 것이 없습니다. 데이터가 3주 이상 쌓이면 더 잡힙니다.</Empty>;
  return (
    <div>
      {signals.map((s, i) => (
        <div className="signal" key={i}>
          <div className="kind">{s.kind}</div>
          <div>
            <div className={"head " + s.tone}>{s.headline}</div>
            <div className="basis">{s.basis}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Heatmap({
  hours,
  cells,
  max,
}: {
  hours: number[];
  cells: { weekday: number; hour: number; perDay: number }[];
  max: number;
}) {
  const at = (w: number, h: number) => cells.find((c) => c.weekday === w && c.hour === h)?.perDay ?? 0;
  return (
    <div className="tablewrap">
      <table className="heat">
        <thead>
          <tr>
            <th />
            {WEEKDAY_LABEL.map((d) => (
              <th key={d}>{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hours.map((h) => (
            <tr key={h}>
              <th className="rowh">{h}시</th>
              {WEEKDAY_LABEL.map((_, w) => {
                const v = at(w, h);
                const t = max > 0 ? v / max : 0;
                return (
                  <td
                    key={w}
                    style={{
                      background: t === 0 ? "var(--surface-2)" : `rgba(47, 93, 80, ${0.08 + t * 0.82})`,
                      color: t > 0.55 ? "#fff" : "var(--ink-2)",
                    }}
                    title={`${WEEKDAY_LABEL[w]} ${h}시 · 하루 평균 ${fmtWon(v)}`}
                  >
                    {v > 0 ? Math.round(v / 1000) : ""}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="hint" style={{ marginTop: 8 }}>
        숫자는 천원. 하루 평균으로 환산한 값이라 기간이 길어도 요일끼리 비교됩니다.
      </div>
    </div>
  );
}

export function Bar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.max(1, (value / max) * 100) : 0;
  return (
    <div className="barbg">
      <span className="bar" style={{ width: pct + "%" }} />
    </div>
  );
}

export function delta(now: number, prev: number): { text: string; tone: "up" | "down" | "flat" } {
  const d = now - prev;
  if (prev === 0) return { text: "지난 기간 데이터 없음", tone: "flat" };
  const pct = (d / prev) * 100;
  return {
    text: `${d >= 0 ? "+" : ""}${fmtWon(d)} (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%)`,
    tone: d > 0 ? "up" : d < 0 ? "down" : "flat",
  };
}

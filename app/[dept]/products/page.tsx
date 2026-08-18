import Link from "next/link";
import { loadDept } from "@/lib/dept";
import { byProduct, slice, summarize, type Period } from "@/lib/analytics";
import { fmtNum, fmtRange, fmtWon, monthStart, shiftDays, todayKst } from "@/lib/date";
import { Bar, Card, Empty, PageHead, SourceNote, Stat, Stats } from "@/components/ui";
import SampleBanner from "@/components/SampleBanner";

const RANGES = [
  { key: "4w", label: "최근 4주" },
  { key: "12w", label: "최근 12주" },
  { key: "month", label: "이번 달" },
  { key: "all", label: "전체" },
] as const;

const SORTS = [
  { key: "amount", label: "매출순" },
  { key: "qty", label: "수량순" },
  { key: "recent", label: "최근 판매순" },
  { key: "stale", label: "오래 안 팔린 순" },
] as const;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ dept: string }>;
  searchParams: Promise<{ range?: string; sort?: string; q?: string }>;
}) {
  const { dept } = await params;
  const sp = await searchParams;
  const { seg, lines, uploads, sampleOnly, label } = await loadDept(dept);

  const range = RANGES.find((r) => r.key === sp.range)?.key ?? "4w";
  const sort = SORTS.find((s) => s.key === sp.sort)?.key ?? "amount";
  const q = (sp.q ?? "").trim();

  const today = todayKst();
  const period: Period =
    range === "all"
      ? { from: "0000-01-01", to: today }
      : range === "month"
        ? { from: monthStart(today), to: today }
        : { from: shiftDays(today, range === "4w" ? -27 : -83), to: today };

  const cur = slice(lines, period);
  let rows = byProduct(cur);
  if (q) rows = rows.filter((r) => r.name.includes(q) || (r.vendor ?? "").includes(q));

  if (sort === "qty") rows = [...rows].sort((a, b) => b.qty - a.qty);
  if (sort === "recent") rows = [...rows].sort((a, b) => b.lastSold.localeCompare(a.lastSold));
  if (sort === "stale") rows = [...rows].sort((a, b) => a.lastSold.localeCompare(b.lastSold));

  const s = summarize(cur);
  const max = rows.length ? Math.max(...rows.map((r) => r.amount)) : 0;
  const href = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ range, sort, ...(q ? { q } : {}), ...patch });
    return `/${seg}/products?` + p.toString();
  };

  return (
    <>
      <PageHead title={label + " 상품"} sub={fmtRange(period.from === "0000-01-01" ? (uploads[0]?.fromDate ?? today) : period.from, period.to)} />
      <SampleBanner show={sampleOnly} />

      <Stats>
        <Stat label="기간 매출" value={fmtWon(s.amount)} />
        <Stat label="판매 수량" value={fmtNum(s.qty) + "점"} />
        <Stat label="상품 종류" value={fmtNum(rows.length) + "종"} />
      </Stats>

      <div className="chipbar">
        {RANGES.map((r) => (
          <Link key={r.key} className="chip" data-on={range === r.key ? "1" : "0"} href={href({ range: r.key })}>
            {r.label}
          </Link>
        ))}
      </div>
      <div className="chipbar">
        {SORTS.map((x) => (
          <Link key={x.key} className="chip" data-on={sort === x.key ? "1" : "0"} href={href({ sort: x.key })}>
            {x.label}
          </Link>
        ))}
      </div>

      <Card>
        <form method="get" style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <input type="hidden" name="range" value={range} />
          <input type="hidden" name="sort" value={sort} />
          <input type="text" name="q" defaultValue={q} placeholder="상품명 · 매입처 검색" style={{ flex: 1 }} />
          <button className="btn ghost" type="submit">
            찾기
          </button>
        </form>

        {rows.length === 0 ? (
          <Empty>해당하는 상품이 없습니다.</Empty>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>상품</th>
                  <th>매입처</th>
                  <th>분류</th>
                  <th className="num">수량</th>
                  <th className="num">매출</th>
                  <th className="num">팔린 날</th>
                  <th className="num">재고</th>
                  <th className="num">마지막 판매</th>
                  <th style={{ width: 90 }} />
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 300).map((r) => (
                  <tr key={r.key}>
                    <td>{r.name}</td>
                    <td>{r.vendor ?? "-"}</td>
                    <td>{r.category ?? "-"}</td>
                    <td className="num">{fmtNum(r.qty)}</td>
                    <td className="num">{fmtWon(r.amount)}</td>
                    <td className="num">{r.days}일</td>
                    <td className="num">{r.stock != null ? fmtNum(r.stock) : "-"}</td>
                    <td className="num">{r.lastSold.slice(0, 10)}</td>
                    <td>
                      <Bar value={r.amount} max={max} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 300 ? (
              <div className="hint" style={{ marginTop: 10 }}>
                {fmtNum(rows.length)}종 중 300종만 보여주고 있습니다. 검색으로 좁혀주세요.
              </div>
            ) : null}
          </div>
        )}
        <SourceNote uploads={uploads} />
      </Card>
    </>
  );
}

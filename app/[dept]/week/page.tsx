import Link from "next/link";
import { loadDept } from "@/lib/dept";
import { buildSignals, FNB_MONTHLY_GOAL } from "@/lib/signals";
import {
  byProduct,
  byWeekday,
  hourWeekdayHeatmap,
  movers,
  slice,
  summarize,
  type Period,
} from "@/lib/analytics";
import {
  comparablePrevWeek,
  dateOf,
  fmtNum,
  fmtRange,
  fmtWon,
  shiftDays,
  todayKst,
  weekEnd,
  weekStart,
  WEEKDAY_LABEL,
} from "@/lib/date";
import { Card, Empty, Heatmap, PageHead, Signals, SourceNote, Stat, Stats, delta } from "@/components/ui";
import { SeriesBar } from "@/components/charts";
import SampleBanner from "@/components/SampleBanner";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ dept: string }>;
  searchParams: Promise<{ w?: string }>;
}) {
  const { dept } = await params;
  const { w: wParam } = await searchParams;
  const { department, seg, lines, dayLines, uploads, monthOnly, sampleOnly, label } = await loadDept(dept);

  const today = todayKst();
  const from = wParam && /^\d{4}-\d{2}-\d{2}$/.test(wParam) ? weekStart(wParam) : weekStart(today);
  const to = weekEnd(from);
  const period: Period = { from, to: to > today ? today : to };
  const partial = to > today;
  // 끝나지 않은 주는 지난주 같은 날수까지만 견준다.
  // 7일 전체와 견주면 화요일에 보는 이번 주는 언제나 폭락으로 나온다
  const prev: Period = comparablePrevWeek(period.from, period.to);

  // 월 합계표에서 온 줄은 섞지 않는다 — 그 달 1일에 몰려 주간 숫자를 망친다
  const cur = slice(dayLines, period);
  const prevLines = slice(dayLines, prev);

  if (monthOnly) {
    return (
      <>
        <PageHead title={label + " 주간 리포트"} />
        <div className="notice">
          <strong>이 부서는 주간 리포트를 만들 수 없습니다.</strong> 올라온 파일이 상품별 월 합계표라
          날짜·시각이 줄마다 없습니다. 한 달 안에서 언제 팔렸는지가 파일에 아예 담겨 있지 않아서, 주로
          쪼개면 그건 계산이 아니라 지어내기가 됩니다.
          <div style={{ marginTop: 8 }}>
            대신 <Link href={`/${seg}/month`} style={{ textDecoration: "underline" }}>월간 리포트</Link>와{" "}
            <Link href={`/${seg}/products`} style={{ textDecoration: "underline" }}>상품 표</Link>는 그대로
            나옵니다. POS에서 일자별·거래별 리포트를 뽑아 올리면 이 화면이 열립니다.
          </div>
        </div>
      </>
    );
  }

  if (lines.length === 0) {
    return (
      <>
        <PageHead title={label + " 주간 리포트"} />
        <Card>
          <Empty>
            데이터가 없습니다.{" "}
            <Link href="/upload" style={{ textDecoration: "underline" }}>
              업로드
            </Link>
            부터 해주세요.
          </Empty>
        </Card>
      </>
    );
  }

  const s = summarize(cur);
  const sPrev = summarize(prevLines);

  // 요일 비교 — 이번 주 vs 최근 4주(이번 주 제외) 하루 평균
  const base4 = slice(dayLines, { from: shiftDays(from, -28), to: shiftDays(from, -1) });
  const wdNow = byWeekday(cur);
  const wdBase = byWeekday(base4);

  const heat = hourWeekdayHeatmap(slice(dayLines, { from: shiftDays(period.to, -27), to: period.to }));

  const mv = movers(cur, prevLines);
  const risers = mv.filter((x) => x.delta > 0).slice(0, 10);
  const fallers = mv.filter((x) => x.delta < 0).slice(-10).reverse();

  // 처음 팔린 것 — 이번 주에 있고, 이번 주 이전 기록에는 없던 상품
  const before = new Set(
    dayLines.filter((l) => dateOf(l.soldAt) < from).map((l) => l.productCode || l.productName)
  );
  const firstSeen = byProduct(cur).filter((p) => !before.has(p.key));

  // 4주째 안 팔린 것 — 예전엔 팔렸는데 최근 4주 동안 0
  const recent4Keys = new Set(
    slice(dayLines, { from: shiftDays(period.to, -27), to: period.to }).map(
      (l) => l.productCode || l.productName
    )
  );
  const older = byProduct(dayLines.filter((l) => dateOf(l.soldAt) < shiftDays(period.to, -27)));
  const dormant = older.filter((p) => !recent4Keys.has(p.key)).slice(0, 10);

  const signals = buildSignals({
    all: lines,
    dayLines,
    department,
    period,
    prevPeriod: prev,
    monthlyGoal: department === "FNB" ? FNB_MONTHLY_GOAL : undefined,
  });

  const wdData = WEEKDAY_LABEL.map((d, i) => ({ label: d, value: wdNow[i].perDay }));
  const maxBase = Math.max(...wdBase.map((x) => x.perDay), 1);

  return (
    <>
      <PageHead
        title={label + " 주간 리포트"}
        sub={
          <>
            {fmtRange(period.from, period.to)} · 비교 대상 {fmtRange(prev.from, prev.to)}
            {partial ? " (아직 끝나지 않은 주라, 지난주도 같은 날수까지만 견줬습니다)" : ""}
          </>
        }
      />
      <SampleBanner show={sampleOnly} />

      <div className="chipbar">
        <Link className="chip" href={`/${seg}/week?w=${shiftDays(from, -7)}`}>
          ← 이전 주
        </Link>
        <Link className="chip" href={`/${seg}/week`} data-on={from === weekStart(today) ? "1" : "0"}>
          이번 주
        </Link>
        {shiftDays(from, 7) <= today ? (
          <Link className="chip" href={`/${seg}/week?w=${shiftDays(from, 7)}`}>
            다음 주 →
          </Link>
        ) : null}
      </div>

      <Stats>
        <Stat label="매출" value={fmtWon(s.amount)} delta={delta(s.amount, sPrev.amount)} />
        <Stat
          label="영수증"
          value={s.receiptCount != null ? fmtNum(s.receiptCount) + "건" : null}
          na="영수증번호 열 없음"
          delta={
            s.receiptCount != null && sPrev.receiptCount != null
              ? {
                  text: `지난주 ${fmtNum(sPrev.receiptCount)}건`,
                  tone: s.receiptCount >= sPrev.receiptCount ? "up" : "down",
                }
              : undefined
          }
        />
        <Stat
          label="객단가"
          value={s.avgTicket != null ? fmtWon(s.avgTicket) : null}
          na="영수증번호가 있어야 계산합니다"
          delta={
            s.avgTicket != null && sPrev.avgTicket != null ? delta(s.avgTicket, sPrev.avgTicket) : undefined
          }
        />
        <Stat label="판매 수량" value={fmtNum(s.qty) + "점"} />
        <Stat label="팔린 상품 종류" value={fmtNum(byProduct(cur).length) + "종"} />
      </Stats>

      <Card
        title="다음 주에 볼 것"
        hint="규칙으로 뽑은 신호입니다. 문장마다 근거가 붙어 있습니다 — 판단은 소정님이 합니다."
      >
        <Signals signals={signals} />
      </Card>

      <div className="grid c2">
        <Card title="요일별 (하루 평균)" hint="아래 표에 직전 4주 같은 요일의 하루 평균을 나란히 뒀습니다">
          <SeriesBar data={wdData} />
          <div className="tablewrap" style={{ marginTop: 10 }}>
            <table>
              <thead>
                <tr>
                  <th>요일</th>
                  <th className="num">이번 주</th>
                  <th className="num">직전 4주 평균</th>
                  <th style={{ width: 90 }} />
                </tr>
              </thead>
              <tbody>
                {WEEKDAY_LABEL.map((d, i) => (
                  <tr key={d}>
                    <td>{d}</td>
                    <td className="num">{wdNow[i].perDay ? fmtWon(wdNow[i].perDay) : "-"}</td>
                    <td className="num">{wdBase[i].perDay ? fmtWon(wdBase[i].perDay) : "-"}</td>
                    <td>
                      <div className="barbg">
                        <span
                          className="bar"
                          style={{ width: Math.min(100, (wdNow[i].perDay / maxBase) * 100) + "%" }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="요일 × 시간대" hint="최근 4주. 어느 칸이 비어 있는지가 요점입니다">
          <Heatmap hours={heat.hours} cells={heat.cells} max={heat.max} />
        </Card>
      </div>

      <div className="grid c2">
        <Card title="올라온 것" hint="지난주 대비 금액 증가 상위 10. 수량을 함께 봅니다">
          <MoverTable rows={risers} />
        </Card>
        <Card title="내려간 것" hint="지난주 대비 금액 감소 상위 10">
          <MoverTable rows={fallers} />
        </Card>
      </div>

      <div className="grid c2">
        <Card title="이번 주에 처음 팔린 것" hint={`${firstSeen.length}종`}>
          {firstSeen.length === 0 ? (
            <Empty>없습니다.</Empty>
          ) : (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>상품</th>
                    <th className="num">수량</th>
                    <th className="num">매출</th>
                  </tr>
                </thead>
                <tbody>
                  {firstSeen.slice(0, 12).map((p) => (
                    <tr key={p.key}>
                      <td>{p.name}</td>
                      <td className="num">{fmtNum(p.qty)}</td>
                      <td className="num">{fmtWon(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="4주째 안 팔린 것" hint="예전엔 팔렸는데 최근 4주 동안 0인 상품">
          {dormant.length === 0 ? (
            <Empty>없습니다.</Empty>
          ) : (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>상품</th>
                    <th className="num">마지막 판매</th>
                    <th className="num">재고</th>
                  </tr>
                </thead>
                <tbody>
                  {dormant.map((p) => (
                    <tr key={p.key}>
                      <td>{p.name}</td>
                      <td className="num">{p.lastSold.slice(0, 10)}</td>
                      <td className="num">{p.stock != null ? fmtNum(p.stock) : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <SourceNote uploads={uploads} period={fmtRange(period.from, period.to)} />
    </>
  );
}

function MoverTable({
  rows,
}: {
  rows: { key: string; name: string; delta: number; qty: number; prevQty: number; qtyDelta: number }[];
}) {
  if (rows.length === 0) return <Empty>없습니다.</Empty>;
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            <th>상품</th>
            <th className="num">금액 증감</th>
            <th className="num">수량</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td>{r.name}</td>
              <td className={"num " + (r.delta > 0 ? "up" : "down")}>
                {r.delta > 0 ? "+" : ""}
                {fmtWon(r.delta)}
              </td>
              <td className="num">
                {r.prevQty} → {r.qty}
                {r.qtyDelta === 0 && r.delta !== 0 ? (
                  <div style={{ fontSize: 11, color: "var(--ink-3)" }}>수량 그대로</div>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

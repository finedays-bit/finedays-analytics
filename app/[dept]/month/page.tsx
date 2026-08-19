import Link from "next/link";
import { loadDept } from "@/lib/dept";
import { buildSignals, FNB_MONTHLY_GOAL } from "@/lib/signals";
import {
  byCategory,
  byProduct,
  byVendor,
  hasStock,
  hasVendor,
  slice,
  summarize,
  type Period,
} from "@/lib/analytics";
import {
  comparablePrevMonth,
  dateOf,
  daysBetween,
  fmtNum,
  fmtRange,
  fmtWon,
  monthEnd,
  monthStart,
  shiftDays,
  shiftMonths,
  todayKst,
} from "@/lib/date";
import { Bar, Card, Empty, PageHead, Signals, SourceNote, Stat, Stats, delta } from "@/components/ui";
import { SeriesBar } from "@/components/charts";
import SampleBanner from "@/components/SampleBanner";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ dept: string }>;
  searchParams: Promise<{ m?: string }>;
}) {
  const { dept } = await params;
  const { m: mParam } = await searchParams;
  const { department, seg, lines, dayLines, uploads, sampleOnly, label, canSeeVendors } =
    await loadDept(dept);

  const today = todayKst();
  const start = mParam && /^\d{4}-\d{2}$/.test(mParam) ? mParam + "-01" : monthStart(today);
  const endFull = monthEnd(start);
  const period: Period = { from: start, to: endFull > today ? today : endFull };
  const partialMonth = endFull > today;
  // 15일까지 왔으면 지난달도 15일까지만 본다. 달 전체와 견주면 언제나 모자라 보인다
  const prev: Period = comparablePrevMonth(period.from, period.to);
  // 전년 동월도 같은 날수까지만
  const elapsed = daysBetween(period.from, period.to).length;
  const yoyStart = shiftMonths(start, -12);
  const yoyFullEnd = monthEnd(yoyStart);
  const yoyWant = shiftDays(yoyStart, elapsed - 1);
  const yoy: Period = {
    from: yoyStart,
    to: partialMonth && yoyWant < yoyFullEnd ? yoyWant : yoyFullEnd,
  };

  if (lines.length === 0) {
    return (
      <>
        <PageHead title={label + " 월간 리포트"} />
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

  const cur = slice(lines, period);
  const s = summarize(cur);
  const sPrev = summarize(slice(lines, prev));
  const sYoy = summarize(slice(lines, yoy));

  // 12개월 추이
  const months: { label: string; value: number; key: string }[] = [];
  for (let i = 11; i >= 0; i--) {
    const ms = shiftMonths(start, -i);
    const amount = summarize(slice(lines, { from: ms, to: monthEnd(ms) })).amount;
    months.push({ label: ms.slice(2, 7), value: amount, key: ms });
  }

  const products = byProduct(cur);
  // 정산으로 이어지는 숫자다. 직원 세션에서는 계산 자체를 하지 않는다
  const vendors = canSeeVendors && hasVendor(cur) ? byVendor(cur) : null;
  const cats = byCategory(cur);

  // 롱테일 — 매출 상위 20% 상품이 전체의 몇 %인가
  const topN = Math.max(1, Math.ceil(products.length * 0.2));
  const topShare = s.amount ? (products.slice(0, topN).reduce((a, p) => a + p.amount, 0) / s.amount) * 100 : 0;

  // 죽은 재고 — 8주 이상 0판매 + 재고 있음
  let dead: { name: string; stock: number; lastSold: string }[] = [];
  if (hasStock(lines)) {
    const cut = new Date(Date.parse(period.to) - 56 * 86400000).toISOString().slice(0, 10);
    const last = new Map<string, string>();
    const stocks = new Map<string, { name: string; stock: number }>();
    for (const l of lines) {
      const k = l.productCode || l.productName;
      const d = dateOf(l.soldAt);
      if (!last.has(k) || d > last.get(k)!) last.set(k, d);
      if (l.stock != null) stocks.set(k, { name: l.productName, stock: l.stock });
    }
    dead = [...stocks.entries()]
      .filter(([k, v]) => v.stock > 0 && (last.get(k) ?? "0000-00-00") < cut)
      .map(([k, v]) => ({ name: v.name, stock: v.stock, lastSold: last.get(k) ?? "-" }))
      .sort((a, b) => b.stock - a.stock)
      .slice(0, 15);
  }

  const signals = buildSignals({
    all: lines,
    dayLines,
    department,
    period,
    prevPeriod: prev,
    monthlyGoal: department === "FNB" ? FNB_MONTHLY_GOAL : undefined,
  });

  const maxVendor = vendors && vendors.length ? vendors[0].amount : 0;
  const maxCat = cats.length ? cats[0].amount : 0;

  return (
    <>
      <PageHead
        title={label + " 월간 리포트"}
        sub={
          <>
            {start.slice(0, 7)} · {fmtRange(period.from, period.to)}
            {partialMonth
              ? " (아직 " + elapsed + "일치입니다. 지난달·작년도 같은 날수까지만 견줬습니다)"
              : ""}
          </>
        }
      />
      <SampleBanner show={sampleOnly} />

      <div className="chipbar">
        <Link className="chip" href={`/${seg}/month?m=${shiftMonths(start, -1).slice(0, 7)}`}>
          ← 이전 달
        </Link>
        <Link className="chip" href={`/${seg}/month`} data-on={start === monthStart(today) ? "1" : "0"}>
          이번 달
        </Link>
        {shiftMonths(start, 1) <= monthStart(today) ? (
          <Link className="chip" href={`/${seg}/month?m=${shiftMonths(start, 1).slice(0, 7)}`}>
            다음 달 →
          </Link>
        ) : null}
      </div>

      <Stats>
        <Stat
          label={partialMonth ? "매출 (오늘까지)" : "매출"}
          value={fmtWon(s.amount)}
          delta={delta(s.amount, sPrev.amount)}
        />
        <Stat
          label="전년 동월"
          value={sYoy.amount > 0 ? fmtWon(sYoy.amount) : null}
          na="작년 같은 달 데이터가 없습니다"
          delta={sYoy.amount > 0 ? delta(s.amount, sYoy.amount) : undefined}
        />
        <Stat
          label="영수증"
          value={s.receiptCount != null ? fmtNum(s.receiptCount) + "건" : null}
          na="영수증번호 열 없음"
        />
        <Stat
          label="객단가"
          value={s.avgTicket != null ? fmtWon(s.avgTicket) : null}
          na="영수증번호가 있어야 계산합니다"
          delta={s.avgTicket != null && sPrev.avgTicket != null ? delta(s.avgTicket, sPrev.avgTicket) : undefined}
        />
        <Stat label="팔린 상품 종류" value={fmtNum(products.length) + "종"} />
      </Stats>

      <Card
        title="12개월 추이"
        hint={
          (partialMonth ? "맨 오른쪽 막대는 아직 " + elapsed + "일치입니다. " : "") +
          "빈 막대는 그 달 데이터가 올라오지 않았다는 뜻입니다"
        }
      >
        <SeriesBar data={months} highlightIndex={11} />
      </Card>

      <Card title="이 달에 눈에 띈 것">
        <Signals signals={signals} />
      </Card>

      <div className="grid c2">
        {vendors ? (
          <Card title="작가 · 매입처별" hint="정산 파일과 대조할 수 있습니다">
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>매입처</th>
                    <th className="num">매출</th>
                    <th className="num">점유율</th>
                    <th className="num">품목</th>
                    <th style={{ width: 80 }} />
                  </tr>
                </thead>
                <tbody>
                  {vendors.slice(0, 15).map((v) => (
                    <tr key={v.vendor}>
                      <td>{v.vendor}</td>
                      <td className="num">{fmtWon(v.amount)}</td>
                      <td className="num">{v.share.toFixed(1)}%</td>
                      <td className="num">{v.skus}</td>
                      <td>
                        <Bar value={v.amount} max={maxVendor} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <Card title="작가 · 매입처별">
            <Empty>
              {canSeeVendors
                ? "매입처(작가) 열이 매핑되지 않았습니다. 업로드할 때 그 열을 지정하면 이 표가 열립니다."
                : "이 표는 소정님만 볼 수 있습니다."}
            </Empty>
          </Card>
        )}

        <Card title="분류별">
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>분류</th>
                  <th className="num">매출</th>
                  <th className="num">비중</th>
                  <th style={{ width: 80 }} />
                </tr>
              </thead>
              <tbody>
                {cats.slice(0, 15).map((c) => (
                  <tr key={c.category}>
                    <td>{c.category}</td>
                    <td className="num">{fmtWon(c.amount)}</td>
                    <td className="num">{c.share.toFixed(1)}%</td>
                    <td>
                      <Bar value={c.amount} max={maxCat} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid c2">
        <Card title="롱테일" hint="매출이 몇 개 상품에 몰려 있는지">
          <p style={{ margin: "6px 0 0" }}>
            상위 {fmtNum(topN)}종(전체의 20%)이 이 달 매출의 <strong>{topShare.toFixed(1)}%</strong>를
            만들었습니다.
          </p>
          <div className="hint" style={{ marginTop: 8 }}>
            80%를 넘으면 소수 상품 의존이 큰 것이고, 50% 아래면 골고루 팔린 것입니다. 어느 쪽이 좋은지는
            매장이 무엇을 하려는지에 달려 있어서 앱이 판단하지 않습니다.
          </div>
        </Card>

        <Card title="죽은 재고" hint="8주 이상 팔리지 않았는데 재고가 남아 있는 상품">
          {!hasStock(lines) ? (
            <Empty>현재고 열이 매핑되지 않아 계산하지 않았습니다.</Empty>
          ) : dead.length === 0 ? (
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
                  {dead.map((d) => (
                    <tr key={d.name}>
                      <td>{d.name}</td>
                      <td className="num">{d.lastSold}</td>
                      <td className="num">{fmtNum(d.stock)}</td>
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

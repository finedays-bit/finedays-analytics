import Link from "next/link";
import { loadDept } from "@/lib/dept";
import { buildSignals, FNB_MONTHLY_GOAL } from "@/lib/signals";
import {
  hasReceiptNo,
  byDay,
  slice,
  summarize,
  type Period,
} from "@/lib/analytics";
import {
  comparablePrevMonth,
  comparablePrevWeek,
  fmtNum,
  fmtRange,
  fmtWon,
  monthStart,
  shiftDays,
  todayKst,
  weekStart,
} from "@/lib/date";
import { Card, PageHead, Signals, SourceNote, Stat, Stats, delta, Empty } from "@/components/ui";
import { DailyLine } from "@/components/charts";
import SampleBanner from "@/components/SampleBanner";

export default async function Page({ params }: { params: Promise<{ dept: string }> }) {
  const { dept } = await params;
  const { department, seg, lines, uploads, sampleOnly, label } = await loadDept(dept);

  if (lines.length === 0) {
    return (
      <>
        <PageHead title={label + " 대시보드"} />
        <Card>
          <Empty>
            아직 데이터가 없습니다. <Link href="/upload" style={{ textDecoration: "underline" }}>업로드</Link>{" "}
            화면에서 POS 엑셀을 올려주세요.
          </Empty>
        </Card>
      </>
    );
  }

  const today = todayKst();
  const thisWeek: Period = { from: weekStart(today), to: today };
  // 같은 길이끼리 비교한다. 이번 주가 2일치면 지난주도 2일치만 본다
  const lastWeek: Period = comparablePrevWeek(thisWeek.from, thisWeek.to);
  const thisMonth: Period = { from: monthStart(today), to: today };
  const lastMonth: Period = comparablePrevMonth(thisMonth.from, thisMonth.to);

  const w = summarize(slice(lines, thisWeek));
  const wPrev = summarize(slice(lines, lastWeek));
  const m = summarize(slice(lines, thisMonth));
  const mPrev = summarize(slice(lines, lastMonth));

  const chartFrom = shiftDays(today, -55);
  const daily = byDay(slice(lines, { from: chartFrom, to: today }));

  const signals = buildSignals({
    all: lines,
    department,
    period: thisWeek,
    prevPeriod: lastWeek,
    monthlyGoal: department === "FNB" ? FNB_MONTHLY_GOAL : undefined,
  });

  const receipts = hasReceiptNo(lines);

  return (
    <>
      <PageHead
        title={label + " 대시보드"}
        sub={`오늘 ${today} 기준 · 이번 주 ${fmtRange(thisWeek.from, thisWeek.to)} · 비교 대상은 지난주·지난달의 같은 날수(${fmtRange(lastWeek.from, lastWeek.to)})입니다`}
      />
      <SampleBanner show={sampleOnly} />

      <Stats>
        <Stat
          label="이번 주 매출 (오늘까지)"
          value={fmtWon(w.amount)}
          delta={delta(w.amount, wPrev.amount)}
        />
        <Stat
          label="이번 주 영수증"
          value={w.receiptCount != null ? fmtNum(w.receiptCount) + "건" : null}
          na="영수증번호 열이 없습니다"
        />
        <Stat
          label="객단가"
          value={w.avgTicket != null ? fmtWon(w.avgTicket) : null}
          na="영수증번호가 있어야 계산합니다"
          delta={
            w.avgTicket != null && wPrev.avgTicket != null
              ? delta(w.avgTicket, wPrev.avgTicket)
              : undefined
          }
        />
        <Stat label="이번 달 누적" value={fmtWon(m.amount)} delta={delta(m.amount, mPrev.amount)} />
      </Stats>

      <Card title="최근 8주 일별 매출" hint={fmtRange(chartFrom, today)}>
        <DailyLine data={daily} />
        <SourceNote uploads={uploads} period={fmtRange(chartFrom, today)} />
      </Card>

      <Card
        title="눈에 띈 것"
        hint="규칙으로 뽑은 신호입니다. 문장마다 어느 숫자에서 나왔는지 붙여뒀습니다 — 판단은 소정님이 합니다."
      >
        <Signals signals={signals} />
      </Card>

      {!receipts ? (
        <div className="notice">
          <strong>영수증번호 열이 없습니다.</strong> 객단가·장바구니 크기·함께 산 조합은 계산하지
          않았습니다. 심포니 프로에서 영수증(전표)번호를 포함해 다시 뽑으면 그 화면들이 열립니다.
        </div>
      ) : null}

      <div style={{ display: "flex", gap: 10 }}>
        <Link className="btn ghost" href={"/" + seg + "/week"}>
          주간 리포트 보기
        </Link>
        <Link className="btn ghost" href={"/" + seg + "/month"}>
          월간 리포트 보기
        </Link>
      </div>
    </>
  );
}

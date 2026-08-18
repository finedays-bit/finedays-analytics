import Link from "next/link";
import { loadDept } from "@/lib/dept";
import {
  associations,
  basketSize,
  byWeekday,
  hourWeekdayHeatmap,
  repeatRate,
  slice,
  summarize,
  ticketDistribution,
  type Period,
} from "@/lib/analytics";
import { fmtNum, fmtRange, fmtWon, shiftDays, todayKst, WEEKDAY_LABEL } from "@/lib/date";
import { Bar, Card, Empty, Heatmap, PageHead, SourceNote, Stat, Stats } from "@/components/ui";
import { CountBar } from "@/components/charts";
import SampleBanner from "@/components/SampleBanner";

const RANGES = [
  { key: "4w", days: 27, label: "최근 4주" },
  { key: "12w", days: 83, label: "최근 12주" },
] as const;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ dept: string }>;
  searchParams: Promise<{ range?: string }>;
}) {
  const { dept } = await params;
  const sp = await searchParams;
  const { seg, dayLines, uploads, monthOnly, sampleOnly, label } = await loadDept(dept);

  const r = RANGES.find((x) => x.key === sp.range) ?? RANGES[0];
  const today = todayKst();
  const period: Period = { from: shiftDays(today, -r.days), to: today };
  // 이 화면은 전부 시각·영수증 단위 계산이라 월 합계표 줄은 쓰지 않는다
  const cur = slice(dayLines, period);

  if (monthOnly) {
    return (
      <>
        <PageHead title={label + " 소비형태"} />
        <div className="notice">
          <strong>이 화면은 만들 수 없습니다.</strong> 올라온 파일이 상품별 월 합계표라 거래시각도
          영수증번호도 없습니다. 시간대·객단가·장바구니·함께 산 조합은 전부 거래 한 건 단위에서 나오는
          것이라, 없는 데이터로 그리면 그림만 그럴듯하고 사실이 아닙니다.
          <div style={{ marginTop: 8 }}>
            POS에서 <strong>거래별(영수증별)</strong> 리포트를 뽑아 올리면 이 화면이 통째로 열립니다.
          </div>
        </div>
      </>
    );
  }

  if (cur.length === 0) {
    return (
      <>
        <PageHead title={label + " 소비형태"} />
        <Card>
          <Empty>
            이 기간에 데이터가 없습니다.{" "}
            <Link href="/upload" style={{ textDecoration: "underline" }}>
              업로드
            </Link>
            를 확인해주세요.
          </Empty>
        </Card>
      </>
    );
  }

  const s = summarize(cur);
  const heat = hourWeekdayHeatmap(cur);
  const wd = byWeekday(cur);
  const td = ticketDistribution(cur);
  const bs = basketSize(cur);
  const pairs = associations(cur, 3, 12);
  const rep = repeatRate(cur);
  const maxWd = Math.max(...wd.map((x) => x.perDay), 1);

  return (
    <>
      <PageHead title={label + " 소비형태"} sub={fmtRange(period.from, period.to)} />
      <SampleBanner show={sampleOnly} />

      <div className="notice">
        <strong>연령·성별은 여기에 없습니다.</strong> POS 에서 나오지 않기 때문이고, 앱이 추측해서 채우지
        않습니다. 대신 POS 가 실제로 주는 것 — 언제 오는지, 얼마를 쓰는지, 몇 개를 사는지, 무엇과 함께
        사는지 — 로 손님을 봅니다.
      </div>

      <div className="chipbar">
        {RANGES.map((x) => (
          <Link key={x.key} className="chip" data-on={r.key === x.key ? "1" : "0"} href={`/${seg}/customers?range=${x.key}`}>
            {x.label}
          </Link>
        ))}
      </div>

      <Stats>
        <Stat label="매출" value={fmtWon(s.amount)} />
        <Stat
          label="영수증"
          value={s.receiptCount != null ? fmtNum(s.receiptCount) + "건" : null}
          na="영수증번호 열 없음"
        />
        <Stat label="객단가" value={s.avgTicket != null ? fmtWon(s.avgTicket) : null} na="영수증번호가 있어야 계산합니다" />
        <Stat
          label="한 영수증 평균 품목"
          value={bs ? bs.avgSkus + "종" : null}
          na="영수증번호가 있어야 계산합니다"
          delta={bs ? { text: `한 종만 산 영수증 ${bs.singleItemShare.toFixed(0)}%`, tone: "flat" } : undefined}
        />
      </Stats>

      <Card title="언제 오는가 — 요일 × 시간대" hint="하루 평균으로 환산했습니다. 숫자는 천원">
        <Heatmap hours={heat.hours} cells={heat.cells} max={heat.max} />
      </Card>

      <div className="grid c2">
        <Card title="요일별 하루 평균">
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>요일</th>
                  <th className="num">하루 평균</th>
                  <th className="num">해당 일수</th>
                  <th style={{ width: 100 }} />
                </tr>
              </thead>
              <tbody>
                {WEEKDAY_LABEL.map((d, i) => (
                  <tr key={d}>
                    <td>{d}</td>
                    <td className="num">{fmtWon(wd[i].perDay)}</td>
                    <td className="num">{wd[i].occurrences}일</td>
                    <td>
                      <Bar value={wd[i].perDay} max={maxWd} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="얼마를 쓰는가 — 객단가 분포" hint="평균 하나가 아니라 구간별 영수증 건수로 봅니다">
          {!td ? (
            <Empty>
              영수증번호 열이 없어 계산하지 않았습니다. 심포니 프로에서 전표번호를 포함해 다시 뽑으면
              열립니다.
            </Empty>
          ) : (
            <>
              <CountBar data={td.counts.map((c) => ({ label: c.label, value: c.count }))} />
              <div className="tablewrap" style={{ marginTop: 10 }}>
                <table>
                  <thead>
                    <tr>
                      <th>구간</th>
                      <th className="num">영수증</th>
                      <th className="num">비중</th>
                    </tr>
                  </thead>
                  <tbody>
                    {td.counts.map((c) => (
                      <tr key={c.label}>
                        <td>{c.label}원</td>
                        <td className="num">{fmtNum(c.count)}건</td>
                        <td className="num">{c.share.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      </div>

      <div className="grid c2">
        <Card
          title="무엇과 함께 사는가"
          hint="같은 영수증에 함께 오른 상품 쌍. 배수는 우연히 겹칠 확률 대비입니다"
        >
          {!pairs ? (
            <Empty>영수증번호 열이 없어 계산하지 않았습니다.</Empty>
          ) : pairs.length === 0 ? (
            <Empty>3번 이상 함께 오른 조합이 없습니다. 기간을 늘려보세요.</Empty>
          ) : (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>조합</th>
                    <th className="num">함께</th>
                    <th className="num">전체 대비</th>
                    <th className="num">배수</th>
                  </tr>
                </thead>
                <tbody>
                  {pairs.map((p) => (
                    <tr key={p.a + p.b}>
                      <td>
                        {p.a}
                        <div style={{ color: "var(--ink-3)", fontSize: 12 }}>+ {p.b}</div>
                      </td>
                      <td className="num">{p.count}건</td>
                      <td className="num">{p.support.toFixed(1)}%</td>
                      <td className="num">{p.lift != null ? p.lift.toFixed(1) + "배" : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="다시 오는가" hint="회원번호가 찍힌 건에 한합니다">
          {!rep ? (
            <Empty>
              회원번호 열이 없어 계산하지 않았습니다. 회원 결제에 번호가 찍힌다면 그 열을 매핑해주세요.
            </Empty>
          ) : (
            <>
              <table>
                <tbody>
                  <tr>
                    <td>회원번호가 찍힌 손님</td>
                    <td className="num">{fmtNum(rep.members)}명</td>
                  </tr>
                  <tr>
                    <td>그중 두 번 이상 온 손님</td>
                    <td className="num">
                      {fmtNum(rep.repeatMembers)}명 ({rep.repeatShare.toFixed(1)}%)
                    </td>
                  </tr>
                  <tr>
                    <td>회원번호 커버율</td>
                    <td className="num">{rep.coverage.toFixed(1)}%</td>
                  </tr>
                </tbody>
              </table>
              <div className="hint" style={{ marginTop: 10 }}>
                커버율은 전체 판매 줄 중 회원번호가 찍힌 비율입니다. 이 값이 낮으면 위의 재구매율은
                전체 손님이 아니라 회원 손님만의 이야기입니다.
              </div>
            </>
          )}
        </Card>
      </div>

      <SourceNote uploads={uploads} period={fmtRange(period.from, period.to)} />
    </>
  );
}

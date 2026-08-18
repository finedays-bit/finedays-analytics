"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import {
  parseRows,
  suggestMapping,
  toSheet,
  validateMapping,
  type Sheet,
} from "@/lib/parse";
import {
  DEPT_LABEL,
  FIELD_LABEL,
  FIELD_UNLOCKS,
  REQUIRED_FIELDS,
  type ColumnMapping,
  type Department,
  type MappingField,
} from "@/lib/types";
import { dateOf, fmtNum } from "@/lib/date";

const ORDER: MappingField[] = [
  "soldAt",
  "soldDate",
  "soldTime",
  "productName",
  "qty",
  "amount",
  "receiptNo",
  "productCode",
  "vendor",
  "category",
  "memberNo",
  "stock",
  "discount",
  "channel",
  "paymentMethod",
];

export default function UploadClient({ savedMappings }: { savedMappings: ColumnMapping[] }) {
  const router = useRouter();
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [department, setDepartment] = useState<Department>("MD");
  const [posName, setPosName] = useState("심포니 프로");
  const [mapping, setMapping] = useState<ColumnMapping>({ posName: "심포니 프로" });
  const [forcedMonth, setForcedMonth] = useState("");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const sheet = sheets[sheetIdx];

  async function readFile(file: File) {
    setError("");
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      // cellDates 를 켜면 SheetJS 가 만든 Date 를 다시 시간대 해석해야 한다.
      // 꺼두면 엑셀 시리얼 숫자로 와서 toDateTime 이 UTC 산술로 정확히 푼다
      const wb = XLSX.read(buf, { type: "array", raw: true });
      const parsed = wb.SheetNames.map((name) => {
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], {
          header: 1,
          raw: true,
          defval: null,
          blankrows: false,
        });
        return toSheet(name, matrix as unknown[][]);
      }).filter((s) => s.rows.length > 0);

      if (parsed.length === 0) {
        setError("읽을 수 있는 시트가 없습니다. 빈 파일이거나 표가 아닌 것 같습니다.");
        return;
      }
      setSheets(parsed);
      setSheetIdx(0);

      // 저장된 매핑이 있고 그 열 이름이 이 파일에도 있으면 그대로 쓴다
      const saved = savedMappings.find((m) => m.posName === posName);
      const fits =
        saved &&
        REQUIRED_FIELDS.every((f) => saved[f] && parsed[0].headers.includes(saved[f]!));
      setMapping(fits ? { ...saved } : suggestMapping(parsed[0].headers, posName));
    } catch (e) {
      setError("파일을 읽지 못했습니다: " + (e instanceof Error ? e.message : String(e)));
    }
  }

  function onSheetChange(i: number) {
    setSheetIdx(i);
    setMapping(suggestMapping(sheets[i].headers, posName));
  }

  // 날짜 열이 아예 없는 파일(상품별 월 합계표)일 때만 쓰는 값
  const noDateColumn = !mapping.soldAt && !mapping.soldDate;
  const monthMode = noDateColumn && forcedMonth.trim() !== "";

  const preview = useMemo(() => {
    if (!sheet) return null;
    const fm = noDateColumn ? forcedMonth.trim() : undefined;
    const errs = validateMapping(mapping, fm);
    if (errs.length > 0) return { errs, result: null };
    const res = parseRows(sheet.rows, mapping, department, "preview", fm || undefined);
    return { errs: [], result: res };
  }, [sheet, mapping, department, noDateColumn, forcedMonth]);

  const dates = useMemo(() => {
    const ls = preview?.result?.lines ?? [];
    if (ls.length === 0) return null;
    let min = dateOf(ls[0].soldAt);
    let max = min;
    for (const l of ls) {
      const d = dateOf(l.soldAt);
      if (d < min) min = d;
      if (d > max) max = d;
    }
    return { min, max };
  }, [preview]);

  async function submit() {
    if (!sheet || !preview?.result || !dates) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          department,
          fileName,
          sheetName: sheet.name,
          fromDate: dates.min,
          toDate: dates.max,
          mapping: { ...mapping, posName },
          skipped: preview.result.skipped,
          granularity: monthMode || preview.result.looksMonthly ? "month" : "day",
          lines: preview.result.lines,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      router.push("/" + (department === "MD" ? "md" : "fnb"));
      router.refresh();
    } catch (e) {
      setError("저장하지 못했습니다: " + (e instanceof Error ? e.message : String(e)));
      setBusy(false);
    }
  }

  // ── 파일 고르기 ─────────────────────────────────────
  if (!sheet) {
    return (
      <>
        <section className="card">
          <h2>1. POS 엑셀 고르기</h2>
          <div className="hint">
            심포니 프로에서 뽑은 매출 상세 파일(.xlsx · .xls · .csv). 거래 한 건이 한 줄인 형태여야
            합니다 — 상품별 합계표는 날짜가 없어서 추이를 만들 수 없습니다.
          </div>
          <label
            className="drop"
            data-over={over ? "1" : "0"}
            style={{ display: "block", cursor: "pointer" }}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void readFile(f);
            }}
          >
            여기로 파일을 끌어다 놓거나 눌러서 고르세요
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void readFile(f);
              }}
            />
          </label>
          {error ? <div className="notice" style={{ marginTop: 14 }}>{error}</div> : null}
        </section>

        <section className="card">
          <h2>파일은 브라우저에서 읽습니다</h2>
          <div className="hint">
            엑셀 파일 자체는 서버로 올라가지 않습니다. 브라우저에서 열어서 정리한 거래 줄만 저장합니다.
          </div>
        </section>
      </>
    );
  }

  const result = preview?.result;

  return (
    <>
      <section className="card">
        <h2>1. 파일</h2>
        <div className="hint">{fileName}</div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <label>
            시트{" "}
            <select value={sheetIdx} onChange={(e) => onSheetChange(Number(e.target.value))}>
              {sheets.map((s, i) => (
                <option key={s.name} value={i}>
                  {s.name} ({fmtNum(s.rows.length)}행)
                </option>
              ))}
            </select>
          </label>
          <label>
            부서{" "}
            <select value={department} onChange={(e) => setDepartment(e.target.value as Department)}>
              <option value="MD">{DEPT_LABEL.MD}</option>
              <option value="FNB">{DEPT_LABEL.FNB}</option>
            </select>
          </label>
          <label>
            POS 이름{" "}
            <input
              type="text"
              value={posName}
              onChange={(e) => setPosName(e.target.value)}
              style={{ width: 160 }}
            />
          </label>
          <button className="btn ghost" onClick={() => setSheets([])}>
            다른 파일
          </button>
        </div>
        <div className="hint" style={{ marginTop: 10 }}>
          POS 이름으로 매핑이 저장됩니다. 다음에 같은 이름으로 올리면 아래 선택이 자동으로 채워집니다.
        </div>
      </section>

      <section className="card">
        <h2>2. 열 맞추기</h2>
        <div className="hint">
          왼쪽이 앱이 쓰는 이름, 오른쪽이 이 파일의 열입니다. <span className="req">빨간 별</span>은
          없으면 진행이 안 되는 것입니다.
        </div>

        {noDateColumn ? (
          <div className="notice">
            <strong>날짜 열이 없습니다.</strong> 상품별로 한 달치를 합쳐놓은 표로 보입니다. 이런 파일도
            받지만, <strong>주간 리포트·요일·시간대·객단가는 만들지 않습니다</strong> — 달 안에서 언제
            팔렸는지가 파일에 없기 때문입니다. 월간 리포트·상품 표·매입처별은 그대로 나옵니다.
            <div style={{ marginTop: 10 }}>
              이 파일은 어느 달인가요?{" "}
              <input
                type="text"
                value={forcedMonth}
                onChange={(e) => setForcedMonth(e.target.value)}
                placeholder="2026-06"
                style={{ width: 110 }}
              />
            </div>
          </div>
        ) : null}

        {ORDER.map((f) => (
          <div className="maprow" key={f}>
            <div className="fl">
              {FIELD_LABEL[f]}
              {REQUIRED_FIELDS.includes(f) ? <span className="req"> *</span> : null}
              {FIELD_UNLOCKS[f] ? <em>있으면: {FIELD_UNLOCKS[f]}</em> : null}
            </div>
            <select
              value={mapping[f] ?? ""}
              onChange={(e) => setMapping({ ...mapping, [f]: e.target.value || undefined })}
            >
              <option value="">— 없음 —</option>
              {sheet.headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>3. 확인</h2>
        {preview && preview.errs.length > 0 ? (
          <div className="notice">
            <strong>아직 진행할 수 없습니다.</strong>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {preview.errs.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        ) : result ? (
          <>
            <div className="stats">
              <div className="stat">
                <div className="label">읽은 줄</div>
                <div className="value">{fmtNum(result.lines.length)}</div>
              </div>
              <div className="stat">
                <div className="label">기간</div>
                <div className="value" style={{ fontSize: 15 }}>
                  {dates ? dates.min + " ~ " + dates.max : "-"}
                </div>
              </div>
              <div className="stat">
                <div className="label">버린 줄</div>
                <div className="value">
                  {fmtNum(result.skipped.reduce((s, x) => s + x.count, 0))}
                </div>
              </div>
              <div className="stat">
                <div className="label">시각이 없는 줄</div>
                <div className="value">{fmtNum(result.noTimeCount)}</div>
              </div>
            </div>

            {result.skipped.length > 0 ? (
              <div className="notice">
                <strong>버린 줄</strong>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                  {result.skipped.map((s) => (
                    <li key={s.reason}>
                      {s.reason} — {fmtNum(s.count)}줄
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {result.suspectedTotalRow ? (
              <div className="notice">
                <strong>합계행이 살아남은 것 같습니다.</strong> &ldquo;
                {result.suspectedTotalRow.name}&rdquo; 한 줄이 {fmtNum(result.suspectedTotalRow.amount)}원인데,
                이건 나머지 줄을 전부 더한 값과 같습니다. 이대로 저장하면 매출이 두 배가 됩니다 — 그
                줄을 지우고 다시 올려주세요.
              </div>
            ) : null}

            {!monthMode && result.looksMonthly ? (
              <div className="notice">
                <strong>월 단위 파일로 저장합니다.</strong> 날짜 열은 있는데 값이 전부 그 달 1일 00:00
                입니다. 실제로 1일에 팔린 것이 아니라 한 달치를 합친 숫자로 보입니다. 그래서 주간·시간대
                화면은 이 데이터를 쓰지 않습니다.
              </div>
            ) : null}

            {monthMode ? (
              <div className="notice">
                <strong>{forcedMonth} 한 달치로 저장됩니다.</strong> 모든 줄이 {forcedMonth}-01 로
                찍히지만 실제로 그날 팔린 것이 아닙니다. 그래서 주간·시간대 화면은 이 데이터를 쓰지
                않습니다.
              </div>
            ) : null}

            {!monthMode && result.noTimeCount > 0 ? (
              <div className="notice">
                <strong>시각이 없는 줄이 {fmtNum(result.noTimeCount)}개 있습니다.</strong> 00:00 으로
                채웠습니다. 이 비율이 높으면 시간대 히트맵을 믿지 마세요 — 거래시각 열을 맞췄는지
                다시 봐주세요.
              </div>
            ) : null}

            <div className="tablewrap" style={{ marginTop: 8 }}>
              <table>
                <thead>
                  <tr>
                    <th>거래일시</th>
                    <th>영수증</th>
                    <th>상품</th>
                    <th>매입처</th>
                    <th className="num">수량</th>
                    <th className="num">금액</th>
                  </tr>
                </thead>
                <tbody>
                  {result.lines.slice(0, 8).map((l, i) => (
                    <tr key={i}>
                      <td>{l.soldAt.replace("T", " ")}</td>
                      <td>{l.receiptNo ?? "-"}</td>
                      <td>{l.productName}</td>
                      <td>{l.vendor ?? "-"}</td>
                      <td className="num">{fmtNum(l.qty)}</td>
                      <td className="num">{fmtNum(l.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="hint" style={{ marginTop: 8 }}>
              위 8줄이 제대로 읽혔는지 눈으로 확인하고 저장하세요.
            </div>

            {error ? <div className="notice">{error}</div> : null}

            <div style={{ marginTop: 16 }}>
              <button className="btn" onClick={() => void submit()} disabled={busy || result.lines.length === 0}>
                {busy ? "저장 중…" : `${fmtNum(result.lines.length)}줄 저장하기`}
              </button>
            </div>
          </>
        ) : null}
      </section>
    </>
  );
}

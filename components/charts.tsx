"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const AXIS = { fontSize: 11, fill: "#8b857c" };
const won = (n: number) => n.toLocaleString("ko-KR") + "원";
const compact = (n: number) => (n >= 10000 ? Math.round(n / 10000) + "만" : Math.round(n / 1000) + "천");

const TOOLTIP = {
  contentStyle: {
    fontSize: 12,
    borderRadius: 8,
    border: "1px solid #d3cfc7",
    boxShadow: "0 2px 10px rgba(0,0,0,.06)",
  },
};

export function DailyLine({
  data,
}: {
  data: { date: string; amount: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eeece7" vertical={false} />
        <XAxis dataKey="date" tick={AXIS} tickFormatter={(d: string) => d.slice(5)} tickLine={false} axisLine={false} />
        <YAxis tick={AXIS} tickFormatter={compact} tickLine={false} axisLine={false} width={46} />
        <Tooltip {...TOOLTIP} formatter={(v) => [won(Number(v)), "매출"]} />
        <Line type="monotone" dataKey="amount" stroke="#2f5d50" strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function SeriesBar({
  data,
  labelKey,
  highlightIndex,
}: {
  data: { label: string; value: number }[];
  labelKey?: string;
  highlightIndex?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eeece7" vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis tick={AXIS} tickFormatter={compact} tickLine={false} axisLine={false} width={46} />
        <Tooltip {...TOOLTIP} formatter={(v) => [won(Number(v)), labelKey ?? "매출"]} cursor={{ fill: "#faf9f7" }} />
        <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {data.map((_, i) => (
            <Cell key={i} fill={i === highlightIndex ? "#a33a2a" : "#2f5d50"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CountBar({ data }: { data: { label: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eeece7" vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={40} />
        <Tooltip {...TOOLTIP} formatter={(v) => [Number(v).toLocaleString("ko-KR") + "건", "영수증"]} cursor={{ fill: "#faf9f7" }} />
        <Bar dataKey="value" fill="#2f5d50" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { compact } from "@/lib/format";

export interface SeriesPoint {
  date: string;
  earnings: number;
  views: number;
  submissions?: number;
}

/** Daily earnings (area) + daily newly-eligible views (line) on twin axes. */
export function PerformanceChart({ data, showSubmissions = false }: { data: SeriesPoint[]; showSubmissions?: boolean }) {
  const fmtDate = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="earnFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(var(--brand))" stopOpacity={0.35} />
              <stop offset="100%" stopColor="rgb(var(--brand))" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="viewFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(var(--accent))" stopOpacity={0.2} />
              <stop offset="100%" stopColor="rgb(var(--accent))" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgb(var(--border))" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date" tickFormatter={fmtDate} stroke="rgb(var(--muted))" fontSize={11} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis yAxisId="usd" stroke="rgb(var(--muted))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `$${compact(v)}`} />
          <YAxis yAxisId="views" orientation="right" stroke="rgb(var(--muted))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => compact(v)} />
          <Tooltip
            contentStyle={{ background: "rgb(var(--surface))", border: "1px solid rgb(var(--border))", borderRadius: 12, fontSize: 12 }}
            labelFormatter={(d) => fmtDate(String(d))}
            formatter={(v: number, name: string) =>
              name === "earnings" ? [`$${v.toFixed(2)}`, "Earnings"] : [v.toLocaleString("en-US"), name === "views" ? "Eligible views" : "Submissions"]
            }
          />
          <Area yAxisId="views" type="monotone" dataKey="views" stroke="rgb(var(--accent))" fill="url(#viewFill)" strokeWidth={1.5} />
          <Area yAxisId="usd" type="monotone" dataKey="earnings" stroke="rgb(var(--brand))" fill="url(#earnFill)" strokeWidth={2} />
          {showSubmissions && <Area yAxisId="views" type="step" dataKey="submissions" stroke="rgb(var(--warn))" fill="none" strokeWidth={1.5} />}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

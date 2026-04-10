"use client";

import { RainChartItem } from "@nro-weather/shared";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

export function RainChart({ data }: { data: RainChartItem[] }) {
  return (
    <div className="glass-card rounded-2xl border border-white/60 p-4 shadow-card">
      <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-nro-blue">Chuva por período (mm)</h3>
      <div className="h-[250px] w-full">
        <ResponsiveContainer>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="4 4" stroke="#d3def5" />
            <XAxis dataKey="date" stroke="#295BA7" fontSize={11} />
            <YAxis stroke="#295BA7" fontSize={11} />
            <Tooltip />
            <Line
              type="monotone"
              dataKey="precipitationMm"
              stroke="#13B2AC"
              strokeWidth={3}
              dot={{ stroke: "#2F509F", strokeWidth: 2, r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

"use client";

import { DashboardKpi, OperationalRealtimePoint, RainChartItem } from "@nro-weather/shared";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { KpiCard } from "../../components/dashboard/kpi-card";
import { RainChart } from "../../components/dashboard/rain-chart";
import { AppShell } from "../../components/layout/app-shell";
import { ProtectedRoute } from "../../components/layout/protected-route";
import { CriticalPointsMap } from "../../components/map/critical-points-map";
import { apiFetch } from "../../lib/api";
import { useAuth } from "../../providers/auth-provider";

type CriticalPoint = {
  pointId: string;
  pointName: string;
  kmMarker: number;
  lat: number;
  lon: number;
  riskLevel: string;
  lastObservedAt: string;
};

type DashboardOverview = {
  kpis: DashboardKpi;
  rainSeries: RainChartItem[];
  criticalPoints: CriticalPoint[];
  operationalRealtimePoints: OperationalRealtimePoint[];
};

function riskTagClasses(riskLevel: OperationalRealtimePoint["riskLevel"]) {
  if (riskLevel === "CRITICO") {
    return "border-red-200 bg-red-100 text-red-700";
  }
  if (riskLevel === "ALTO") {
    return "border-orange-200 bg-orange-100 text-orange-700";
  }
  if (riskLevel === "MODERADO") {
    return "border-amber-200 bg-amber-100 text-amber-700";
  }
  return "border-emerald-200 bg-emerald-100 text-emerald-700";
}

function formatHighwayLabel(highwayCode: OperationalRealtimePoint["highwayCode"]) {
  if (highwayCode === "BR364") {
    return "BR-364";
  }
  if (highwayCode === "BR070") {
    return "BR-070";
  }
  return "BR-163";
}

export default function DashboardPage() {
  const { token } = useAuth();
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }

    async function loadDashboard() {
      try {
        setLoading(true);
        const response = await apiFetch<DashboardOverview>("/dashboard/overview", {}, token ?? undefined);
        setData(response);
      } catch (dashboardError) {
        setError((dashboardError as Error).message);
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, [token]);

  return (
    <ProtectedRoute>
      <AppShell>
        {loading ? (
          <div className="glass-card flex min-h-[360px] items-center justify-center rounded-2xl border border-white/70 p-6 text-nro-blue shadow-card">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> carregando dashboard...
          </div>
        ) : error ? (
          <div className="glass-card rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700 shadow-card">
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-5 w-5" />
              Falha ao carregar dashboard
            </p>
            <p className="mt-1 text-sm">{error}</p>
          </div>
        ) : data ? (
          <div className="space-y-5">
            <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                title="Total de alertas"
                value={String(data.kpis.totalAlerts)}
                subtitle="Eventos registrados no período"
                accent="blue"
              />
              <KpiCard
                title="Alertas críticos"
                value={String(data.kpis.criticalAlerts)}
                subtitle="Risco alto ou crítico"
                accent="navy"
              />
              <KpiCard
                title="Chuva média"
                value={`${data.kpis.avgRainMm.toFixed(1)} mm`}
                subtitle="Precipitação média observada"
                accent="teal"
              />
              <KpiCard
                title="Trechos de risco"
                value={String(data.kpis.riskPoints)}
                subtitle="Pontos com ocorrências severas"
                accent="lime"
              />
            </section>

            <section className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
              <RainChart data={data.rainSeries} />
              <div className="glass-card rounded-2xl border border-white/60 p-4 shadow-card">
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-nro-blue">
                  Mapa de pontos críticos
                </h3>
                <CriticalPointsMap points={data.criticalPoints} />
              </div>
            </section>

            <section className="glass-card rounded-2xl border border-white/60 p-4 shadow-card">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-nro-blue">
                Trechos com maior risco recente
              </h3>
              <div className="overflow-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-xs uppercase text-nro-blue">
                    <tr>
                      <th className="py-2">Ponto</th>
                      <th className="py-2">KM</th>
                      <th className="py-2">Risco</th>
                      <th className="py-2">Última leitura</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.criticalPoints.map((point) => (
                      <tr key={point.pointId} className="border-t border-nro-blue/10">
                        <td className="py-2 font-medium text-nro-navy">{point.pointName}</td>
                        <td className="py-2">{point.kmMarker}</td>
                        <td className="py-2">{point.riskLevel}</td>
                        <td className="py-2">
                          {new Date(point.lastObservedAt).toLocaleString("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short"
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="glass-card rounded-2xl border border-white/60 p-4 shadow-card">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-nro-blue">
                  Pontos Operacionais Nova Rota (SAU, Pedagio e PPV)
                </h3>
                <p className="text-xs text-nro-blue">
                  Clima em tempo real por ponto operacional monitorado
                </p>
              </div>

              <div className="overflow-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-xs uppercase text-nro-blue">
                    <tr>
                      <th className="py-2">Ponto</th>
                      <th className="py-2">KM</th>
                      <th className="py-2">Temp</th>
                      <th className="py-2">Chuva</th>
                      <th className="py-2">Chance</th>
                      <th className="py-2">Umidade</th>
                      <th className="py-2">Vento</th>
                      <th className="py-2">Risco</th>
                      <th className="py-2">Atualizacao</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.operationalRealtimePoints.map((point) => (
                      <tr key={point.pointId} className="border-t border-nro-blue/10">
                        <td className="py-2 font-medium text-nro-navy">{point.pointName}</td>
                        <td className="py-2">
                          {formatHighwayLabel(point.highwayCode)} KM {point.kmMarker.toFixed(1)}
                        </td>
                        <td className="py-2">{point.temperatureC.toFixed(1)}°C</td>
                        <td className="py-2">{point.precipitationMm.toFixed(1)} mm</td>
                        <td className="py-2">{point.rainProbabilityPct}%</td>
                        <td className="py-2">{point.humidity}%</td>
                        <td className="py-2">{point.windKmh.toFixed(1)} km/h</td>
                        <td className="py-2">
                          <span
                            className={`inline-flex rounded-lg border px-2 py-1 text-xs font-semibold ${riskTagClasses(point.riskLevel)}`}
                          >
                            {point.riskLevel}
                          </span>
                        </td>
                        <td className="py-2">
                          {new Date(point.observedAt).toLocaleString("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short"
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : null}
      </AppShell>
    </ProtectedRoute>
  );
}

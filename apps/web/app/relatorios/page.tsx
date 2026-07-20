"use client";

import { CalendarDays, Loader2, FileSpreadsheet, FileText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../../components/layout/app-shell";
import { ProtectedRoute } from "../../components/layout/protected-route";
import { apiDownload, apiFetch } from "../../lib/api";
import { useAuth } from "../../providers/auth-provider";

type Segment = { id: string; name: string };

type ReportRow = {
  id: number;
  observedAt: string;
  pointName: string;
  kmMarker: number;
  precipitationMm: number;
  temperatureC: number;
  windKmh: number;
  riskLevel: string;
  insight: { summary?: string };
  historicalClimate?: {
    source: string;
    temperatureC?: number;
    windKmh?: number;
    windGustKmh?: number;
    windGust10mMaxKmh?: number;
    shortwaveRadiationWm2?: number;
    shortwaveRadiationSumMjM2?: number;
    directRadiationWm2?: number;
    diffuseRadiationWm2?: number;
    directNormalIrradianceWm2?: number;
    soilTemperature0To7Cm?: number;
    soilTemperature0To7CmMean?: number;
    soilTemperature7To28Cm?: number;
    soilTemperature7To28CmMean?: number;
    soilTemperature28To100Cm?: number;
    soilTemperature28To100CmMean?: number;
    soilTemperature100To255Cm?: number;
    soilTemperature100To255CmMean?: number;
  };
};

type ReportResponse = {
  rows: ReportRow[];
  stats: {
    totalRecords: number;
    avgRain: number;
    avgWind: number;
    highRiskRecords: number;
  };
};

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "string") {
    const parsed = Number(value.trim().replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function formatNumber(value: unknown, digits = 1, suffix = ""): string {
  const numericValue = toFiniteNumber(value);
  return numericValue === null ? "-" : `${numericValue.toFixed(digits)}${suffix}`;
}

export default function RelatoriosPage() {
  const { token } = useAuth();
  const [segments, setSegments] = useState<Segment[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [eventType, setEventType] = useState("");
  const [segmentId, setSegmentId] = useState("");
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<"pdf" | "excel" | null>(null);
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  function applyPreviousMonthFilter() {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    setStartDate(start.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
  }

  useEffect(() => {
    if (!token) {
      return;
    }
    apiFetch<{ segments: Segment[] }>("/road/segments", {}, token ?? undefined)
      .then((response) => setSegments(response.segments))
      .catch((loadError) => setError((loadError as Error).message));
  }, [token]);

  const queryString = useMemo(() => {
    const query = new URLSearchParams();
    if (startDate) {
      query.append("startDate", startDate);
    }
    if (endDate) {
      query.append("endDate", endDate);
    }
    if (eventType) {
      query.append("eventType", eventType);
    }
    if (segmentId) {
      query.append("segmentId", segmentId);
    }
    return query.toString() ? `?${query.toString()}` : "";
  }, [startDate, endDate, eventType, segmentId]);

  async function loadReport() {
    if (!token) {
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await apiFetch<ReportResponse>(`/reports${queryString}`, {}, token ?? undefined);
      setReport(result);
    } catch (reportError) {
      setError((reportError as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDownload(type: "pdf" | "excel") {
    if (!token) {
      return;
    }
    setDownloading(type);
    try {
      const path = type === "pdf" ? `/reports/export/pdf${queryString}` : `/reports/export/excel${queryString}`;
      const fileName = type === "pdf" ? `relatorio-climatico-${Date.now()}.pdf` : `relatorio-climatico-${Date.now()}.xlsx`;
      await apiDownload(path, token, fileName);
    } catch (downloadError) {
      setError((downloadError as Error).message);
    } finally {
      setDownloading(null);
    }
  }

  return (
    <ProtectedRoute roles={["ADMIN", "SUPERVISOR"]}>
      <AppShell>
        <div className="space-y-4">
          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <h1 className="text-xl font-semibold text-nro-navy">Relatorios climaticos</h1>
            <p className="mt-1 text-sm text-nro-blue">
              Gere relatórios agroclimáticos por período, evento e região, com exportação em PDF e Excel.
            </p>

            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-6">
              <label className="text-sm text-nro-navy">
                Data inicial
                <input
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-nro-blue/20 bg-white px-3 py-2"
                />
              </label>
              <label className="text-sm text-nro-navy">
                Data final
                <input
                  type="date"
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-nro-blue/20 bg-white px-3 py-2"
                />
              </label>
              <label className="text-sm text-nro-navy">
                Evento
                <select
                  value={eventType}
                  onChange={(event) => setEventType(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-nro-blue/20 bg-white px-3 py-2"
                >
                  <option value="">Todos</option>
                  <option value="CHUVA_INTENSA">Chuva intensa</option>
                  <option value="ALAGAMENTO">Alagamento</option>
                  <option value="VISIBILIDADE">Visibilidade</option>
                  <option value="VENTO">Vento forte</option>
                </select>
              </label>
              <label className="text-sm text-nro-navy">
                Região produtiva
                <select
                  value={segmentId}
                  onChange={(event) => setSegmentId(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-nro-blue/20 bg-white px-3 py-2"
                >
                  <option value="">Todos</option>
                  {segments.map((segment) => (
                    <option key={segment.id} value={segment.id}>
                      {segment.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={loadReport}
                disabled={loading}
                className="mt-6 rounded-xl bg-gradient-to-r from-nro-blue to-nro-teal px-4 py-2 text-sm font-semibold text-white"
              >
                {loading ? "Consultando..." : "Gerar relatorio"}
              </button>
              <button
                type="button"
                onClick={applyPreviousMonthFilter}
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-nro-blue/20 bg-white px-4 py-2 text-sm font-semibold text-nro-navy"
              >
                <CalendarDays className="h-4 w-4" />
                Mes anterior
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleDownload("pdf")}
                disabled={!report || downloading !== null}
                className="inline-flex items-center gap-2 rounded-xl border border-nro-blue/20 bg-white px-3 py-2 text-sm font-semibold text-nro-navy disabled:opacity-50"
              >
                {downloading === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                Exportar PDF
              </button>
              <button
                type="button"
                onClick={() => handleDownload("excel")}
                disabled={!report || downloading !== null}
                className="inline-flex items-center gap-2 rounded-xl border border-nro-blue/20 bg-white px-3 py-2 text-sm font-semibold text-nro-navy disabled:opacity-50"
              >
                {downloading === "excel" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                Exportar Excel
              </button>
            </div>
          </section>

          {error && <section className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</section>}

          {report && (
            <>
              <section className="grid gap-3 md:grid-cols-4">
                <article className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
                  <p className="text-xs uppercase text-nro-blue">Registros</p>
                  <p className="text-2xl font-semibold text-nro-navy">{report.stats.totalRecords}</p>
                </article>
                <article className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
                  <p className="text-xs uppercase text-nro-blue">Chuva media</p>
                  <p className="text-2xl font-semibold text-nro-navy">{formatNumber(report.stats.avgRain, 1, " mm")}</p>
                </article>
                <article className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
                  <p className="text-xs uppercase text-nro-blue">Vento medio</p>
                  <p className="text-2xl font-semibold text-nro-navy">{formatNumber(report.stats.avgWind, 1, " km/h")}</p>
                </article>
                <article className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
                  <p className="text-xs uppercase text-nro-blue">Alto risco</p>
                  <p className="text-2xl font-semibold text-nro-navy">{report.stats.highRiskRecords}</p>
                </article>
              </section>

              <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-nro-blue">Historico</h3>
                <div className="overflow-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="text-xs uppercase text-nro-blue">
                      <tr>
                        <th className="py-2">Data/Hora</th>
                        <th className="py-2">Ponto</th>
                        <th className="py-2">Cobertura</th>
                        <th className="py-2">Temp</th>
                        <th className="py-2">Chuva</th>
                        <th className="py-2">Vento</th>
                        <th className="py-2">Rajada</th>
                        <th className="py-2">Radiacao</th>
                        <th className="py-2">Solo 0-7cm</th>
                        <th className="py-2">Risco</th>
                        <th className="py-2">Insight</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.rows.map((row) => {
                        const historical = row.historicalClimate;
                        const windValue = historical?.windKmh ?? row.windKmh;
                        const gustValue = historical?.windGustKmh ?? historical?.windGust10mMaxKmh;
                        const radiation = historical?.shortwaveRadiationWm2 ?? historical?.shortwaveRadiationSumMjM2;
                        const soil = historical?.soilTemperature0To7Cm ?? historical?.soilTemperature0To7CmMean;

                        return (
                          <tr key={row.id} className="border-t border-nro-blue/10">
                            <td className="py-2">
                              {new Date(row.observedAt).toLocaleString("pt-BR", {
                                dateStyle: "short",
                                timeStyle: "short"
                              })}
                            </td>
                            <td className="py-2 font-medium text-nro-navy">{row.pointName ?? "-"}</td>
                            <td className="py-2">Brasil</td>
                            <td className="py-2">{formatNumber(historical?.temperatureC ?? row.temperatureC, 1, "°C")}</td>
                            <td className="py-2">{formatNumber(row.precipitationMm, 1, " mm")}</td>
                            <td className="py-2">{formatNumber(windValue, 1, " km/h")}</td>
                            <td className="py-2">{formatNumber(gustValue, 1, " km/h")}</td>
                            <td className="py-2">{formatNumber(radiation)}</td>
                            <td className="py-2">{formatNumber(soil)}</td>
                            <td className="py-2">{row.riskLevel}</td>
                            <td className="py-2">{row.insight?.summary ?? "-"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

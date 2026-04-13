"use client";

import type { WeatherProvidersComparisonResponse } from "@nro-weather/shared";
import { AlertTriangle, CloudSun, Loader2, RefreshCw, TimerReset } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../../components/layout/app-shell";
import { ProtectedRoute } from "../../components/layout/protected-route";
import { apiFetch } from "../../lib/api";
import { useAuth } from "../../providers/auth-provider";

type RoadPoint = {
  id: string;
  name: string;
  kmMarker: number;
  lat: number;
  lon: number;
};

type RoadPointApi = Omit<RoadPoint, "kmMarker" | "lat" | "lon"> & {
  kmMarker: number | string;
  lat: number | string;
  lon: number | string;
};

function badgeClassName(accuracyPct: number | null) {
  if (accuracyPct === null) {
    return "border-slate-200 bg-slate-100 text-slate-600";
  }
  if (accuracyPct >= 85) {
    return "border-emerald-200 bg-emerald-100 text-emerald-700";
  }
  if (accuracyPct >= 70) {
    return "border-blue-200 bg-blue-100 text-blue-700";
  }
  if (accuracyPct >= 55) {
    return "border-amber-200 bg-amber-100 text-amber-700";
  }
  return "border-red-200 bg-red-100 text-red-700";
}

function barClassName(accuracyPct: number | null) {
  if (accuracyPct === null) {
    return "bg-slate-400";
  }
  if (accuracyPct >= 85) {
    return "bg-emerald-500";
  }
  if (accuracyPct >= 70) {
    return "bg-nro-blue";
  }
  if (accuracyPct >= 55) {
    return "bg-amber-500";
  }
  return "bg-red-500";
}

export default function ComparativoProvedoresPage() {
  const { token } = useAuth();
  const [points, setPoints] = useState<RoadPoint[]>([]);
  const [selectedPointId, setSelectedPointId] = useState("");
  const [comparing, setComparing] = useState(false);
  const [comparison, setComparison] = useState<WeatherProvidersComparisonResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedPoint = useMemo(
    () => points.find((point) => point.id === selectedPointId) ?? null,
    [points, selectedPointId]
  );

  useEffect(() => {
    if (!token) {
      return;
    }

    async function loadRoadPoints() {
      try {
        const response = await apiFetch<{ points: RoadPointApi[] }>("/road/points", {}, token);
        const normalized = response.points.map((point) => ({
          id: point.id,
          name: point.name,
          kmMarker: Number(point.kmMarker),
          lat: Number(point.lat),
          lon: Number(point.lon)
        }));
        setPoints(normalized);
        if (normalized[0]) {
          setSelectedPointId(normalized[0].id);
        }
      } catch (loadError) {
        setError((loadError as Error).message);
      }
    }

    loadRoadPoints();
  }, [token]);

  async function runComparison() {
    if (!token || !selectedPoint) {
      return;
    }

    setError(null);
    setComparing(true);
    try {
      const query = new URLSearchParams({
        lat: selectedPoint.lat.toFixed(6),
        lon: selectedPoint.lon.toFixed(6)
      });

      const response = await apiFetch<WeatherProvidersComparisonResponse>(
        `/weather/providers/comparison?${query.toString()}`,
        {},
        token
      );
      setComparison(response);
    } catch (requestError) {
      setComparison(null);
      setError((requestError as Error).message);
    } finally {
      setComparing(false);
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="space-y-4">
          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <h1 className="text-xl font-semibold text-nro-navy">Comparativo entre provedores de meteorologia</h1>
            <p className="mt-1 text-sm text-nro-blue">
              Compare fontes externas e veja o percentual de acerto com base na convergencia entre os provedores.
            </p>
            <p className="mt-1 text-xs text-nro-blue">
              Consulta realizada pelo agente em tempo real usando somente dados da internet.
            </p>
          </section>

          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <div className="grid gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-sm font-medium text-nro-navy">
                Ponto da rodovia
                <select
                  value={selectedPointId}
                  onChange={(event) => setSelectedPointId(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-nro-blue/20 bg-white px-3 py-2"
                >
                  {points.map((point) => (
                    <option key={point.id} value={point.id}>
                      {point.name} | KM {point.kmMarker.toFixed(1)}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={runComparison}
                disabled={comparing || !selectedPoint}
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-nro-blue to-nro-teal px-4 py-2 text-sm font-semibold text-white disabled:opacity-70"
              >
                {comparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                {comparing ? "Comparando..." : "Atualizar comparacao"}
              </button>
            </div>
          </section>

          {error ? (
            <section className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" />
                {error}
              </p>
            </section>
          ) : null}

          {comparison ? (
            <>
              <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-nro-blue">
                      Referencia de consenso multi-fonte
                    </h2>
                    <p className="text-sm text-nro-navy">
                      {comparison.location.roadPointName ?? selectedPoint?.name ?? "Ponto selecionado"} | KM{" "}
                      {comparison.location.kmMarker?.toFixed(1) ?? selectedPoint?.kmMarker.toFixed(1) ?? "-"}
                    </p>
                    <p className="text-xs text-nro-blue">
                      Agente: {comparison.agent.name} | modo: {comparison.agent.mode}
                    </p>
                  </div>
                  <p className="text-xs text-nro-blue">
                    <span className="inline-flex items-center gap-1">
                      <TimerReset className="h-3.5 w-3.5" />
                      {new Date(comparison.generatedAt).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short"
                      })}
                    </span>
                  </p>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <div className="rounded-xl border border-nro-blue/15 bg-white/90 p-3">
                    <p className="text-xs uppercase text-nro-blue">Temperatura</p>
                    <p className="text-base font-semibold text-nro-navy">{comparison.consensus.temperatureC.toFixed(1)} C</p>
                  </div>
                  <div className="rounded-xl border border-nro-blue/15 bg-white/90 p-3">
                    <p className="text-xs uppercase text-nro-blue">Umidade</p>
                    <p className="text-base font-semibold text-nro-navy">{comparison.consensus.humidity}%</p>
                  </div>
                  <div className="rounded-xl border border-nro-blue/15 bg-white/90 p-3">
                    <p className="text-xs uppercase text-nro-blue">Precipitacao</p>
                    <p className="text-base font-semibold text-nro-navy">
                      {comparison.consensus.precipitationMm.toFixed(1)} mm
                    </p>
                  </div>
                  <div className="rounded-xl border border-nro-blue/15 bg-white/90 p-3">
                    <p className="text-xs uppercase text-nro-blue">Vento</p>
                    <p className="text-base font-semibold text-nro-navy">{comparison.consensus.windKmh.toFixed(1)} km/h</p>
                  </div>
                  <div className="rounded-xl border border-nro-blue/15 bg-white/90 p-3">
                    <p className="text-xs uppercase text-nro-blue">Chance de chuva</p>
                    <p className="text-base font-semibold text-nro-navy">
                      {comparison.consensus.rainProbabilityPct.toFixed(1)}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-nro-blue/15 bg-white/90 p-3">
                    <p className="text-xs uppercase text-nro-blue">Visibilidade</p>
                    <p className="text-base font-semibold text-nro-navy">{comparison.consensus.visibilityKm.toFixed(1)} km</p>
                  </div>
                </div>
              </section>

              <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-nro-blue">
                  Ranking de acerto por provedor
                </h2>
                <div className="space-y-3">
                  {comparison.providers.map((provider) => (
                    <article key={provider.provider} className="rounded-2xl border border-nro-blue/10 bg-white/80 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="flex items-center gap-2 text-base font-semibold text-nro-navy">
                            <CloudSun className="h-4 w-4 text-nro-teal" />
                            {provider.provider}
                          </p>
                          <p className="text-xs text-nro-blue">Latencia: {provider.latencyMs} ms</p>
                        </div>
                        <span
                          className={`inline-flex rounded-lg border px-2 py-1 text-xs font-semibold ${badgeClassName(provider.accuracyPct)}`}
                        >
                          {provider.accuracyPct === null ? "Sem resposta" : `${provider.accuracyPct}% de acerto`}
                        </span>
                      </div>

                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-nro-blue/15">
                        <div
                          className={`h-full rounded-full ${barClassName(provider.accuracyPct)}`}
                          style={{ width: `${provider.accuracyPct ?? 0}%` }}
                        />
                      </div>

                      {provider.status === "error" ? (
                        <p className="mt-2 text-xs text-red-600">{provider.error}</p>
                      ) : provider.current && provider.diffFromConsensus ? (
                        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2 xl:grid-cols-3">
                          <div className="rounded-lg border border-nro-blue/10 bg-white p-2">
                            <p className="font-semibold text-nro-blue">Temp</p>
                            <p className="text-nro-navy">
                              {provider.current.temperatureC.toFixed(1)} C | desvio {provider.diffFromConsensus.temperatureC.toFixed(1)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-nro-blue/10 bg-white p-2">
                            <p className="font-semibold text-nro-blue">Umidade</p>
                            <p className="text-nro-navy">
                              {provider.current.humidity}% | desvio {provider.diffFromConsensus.humidity.toFixed(1)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-nro-blue/10 bg-white p-2">
                            <p className="font-semibold text-nro-blue">Chuva</p>
                            <p className="text-nro-navy">
                              {provider.current.precipitationMm.toFixed(1)} mm | desvio{" "}
                              {provider.diffFromConsensus.precipitationMm.toFixed(1)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-nro-blue/10 bg-white p-2">
                            <p className="font-semibold text-nro-blue">Vento</p>
                            <p className="text-nro-navy">
                              {provider.current.windKmh.toFixed(1)} km/h | desvio {provider.diffFromConsensus.windKmh.toFixed(1)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-nro-blue/10 bg-white p-2">
                            <p className="font-semibold text-nro-blue">Chance chuva</p>
                            <p className="text-nro-navy">
                              {provider.current.rainProbabilityPct}% | desvio{" "}
                              {provider.diffFromConsensus.rainProbabilityPct.toFixed(1)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-nro-blue/10 bg-white p-2">
                            <p className="font-semibold text-nro-blue">Visibilidade</p>
                            <p className="text-nro-navy">
                              {provider.current.visibilityKm.toFixed(1)} km | desvio{" "}
                              {provider.diffFromConsensus.visibilityKm.toFixed(1)}
                            </p>
                          </div>
                        </div>
                      ) : null}
                    </article>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <section className="glass-card rounded-2xl border border-white/70 p-4 text-sm text-nro-blue shadow-card">
              Selecione um ponto e clique em Atualizar comparacao para gerar o ranking.
            </section>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

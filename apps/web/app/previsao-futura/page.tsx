"use client";

import type { FutureForecastResponse } from "@nro-weather/shared";
import { AlertTriangle, CalendarClock, ChevronDown, ChevronRight, Loader2, MapPinned } from "lucide-react";
import { Fragment, useEffect, useMemo, useState } from "react";
import Map, { Marker, NavigationControl, type MapLayerMouseEvent } from "react-map-gl/maplibre";
import { AppShell } from "../../components/layout/app-shell";
import { ProtectedRoute } from "../../components/layout/protected-route";
import { apiFetch } from "../../lib/api";
import { openStreetMapRasterStyle } from "../../lib/map-style";
import { useAuth } from "../../providers/auth-provider";

type SearchMode = "municipality" | "point" | "map";

type RoadPoint = {
  id: string;
  name: string;
  kmMarker: number;
  isCritical: boolean;
  lat: number;
  lon: number;
};

type RoadPointApi = Omit<RoadPoint, "kmMarker" | "lat" | "lon"> & {
  kmMarker: number | string;
  lat: number | string;
  lon: number | string;
};

const initialViewState = {
  latitude: -13.8,
  longitude: -55.7,
  zoom: 5.8
};

function riskClassName(risk: string) {
  if (risk === "CRITICO") {
    return "bg-red-100 text-red-700 border-red-200";
  }
  if (risk === "ALTO") {
    return "bg-orange-100 text-orange-700 border-orange-200";
  }
  if (risk === "MODERADO") {
    return "bg-amber-100 text-amber-700 border-amber-200";
  }
  return "bg-emerald-100 text-emerald-700 border-emerald-200";
}

function formatMonth(month: string) {
  return new Date(`${month}-01T00:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric"
  });
}

function formatDay(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

export default function PrevisaoFuturaPage() {
  const { token } = useAuth();
  const [points, setPoints] = useState<RoadPoint[]>([]);
  const [mode, setMode] = useState<SearchMode>("municipality");
  const [months, setMonths] = useState(6);
  const [selectedMunicipality, setSelectedMunicipality] = useState("");
  const [selectedPointId, setSelectedPointId] = useState("");
  const [customPoint, setCustomPoint] = useState<{ lat: number; lon: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FutureForecastResponse | null>(null);
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }

    async function loadRoadData() {
      try {
        const pointsResponse = await apiFetch<{ points: RoadPointApi[] }>("/road/points", {}, token ?? undefined);

        const normalizedPoints: RoadPoint[] = pointsResponse.points.map((point) => ({
          ...point,
          kmMarker: Number(point.kmMarker),
          lat: Number(point.lat),
          lon: Number(point.lon)
        }));

        setPoints(normalizedPoints);

        const firstPoint = normalizedPoints[0];
        if (firstPoint) {
          setSelectedMunicipality((current) => current || firstPoint.name);
          setSelectedPointId((current) => current || firstPoint.id);
        }
      } catch (loadError) {
        setError((loadError as Error).message);
      }
    }

    loadRoadData();
  }, [token]);

  const municipalities = useMemo(() => {
    const uniques = new Set<string>();
    for (const point of points) {
      uniques.add(point.name);
    }
    return [...uniques.values()];
  }, [points]);

  const selectedPoint = useMemo(
    () => points.find((point) => point.id === selectedPointId) ?? null,
    [points, selectedPointId]
  );

  async function runSearch() {
    if (!token) {
      return;
    }

    const params = new URLSearchParams();
    params.set("months", String(months));

    if (mode === "municipality") {
      if (!selectedMunicipality) {
        setError("Selecione um municipio para gerar a previsao.");
        return;
      }
      params.set("municipality", selectedMunicipality);
    } else if (mode === "point") {
      if (!selectedPointId) {
        setError("Selecione um ponto da BR-163 para gerar a previsao.");
        return;
      }
      params.set("pointId", selectedPointId);
    } else {
      if (!customPoint) {
        setError("Clique no mapa para selecionar as coordenadas da consulta.");
        return;
      }
      params.set("lat", customPoint.lat.toFixed(6));
      params.set("lon", customPoint.lon.toFixed(6));
    }

    setError(null);
    setExpandedMonth(null);
    setLoading(true);
    try {
      const response = await apiFetch<FutureForecastResponse>(
        `/forecast/monthly?${params.toString()}`,
        {},
        token ?? undefined
      );
      const normalizedResult: FutureForecastResponse = {
        ...response,
        location: {
          ...response.location,
          kmMarker:
            typeof response.location.kmMarker === "number"
              ? response.location.kmMarker
              : response.location.kmMarker
                ? Number(response.location.kmMarker)
                : undefined
        }
      };

      setResult(normalizedResult);
      setExpandedMonth(normalizedResult.forecast[0]?.month ?? null);
    } catch (requestError) {
      setError((requestError as Error).message);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="space-y-4">
          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <h1 className="text-xl font-semibold text-nro-navy">Pesquisa de previsao (mes atual + ate 10 meses)</h1>
            <p className="mt-1 text-sm text-nro-blue">
              Consulte por pontos, ponto da BR-163 ou clique no mapa para analisar o mês atual e os próximos meses com risco
              operacional.
            </p>
          </section>

          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <label className="text-sm font-medium text-nro-navy">
                Tipo de pesquisa
                <select
                  value={mode}
                  onChange={(event) => setMode(event.target.value as SearchMode)}
                  className="mt-1 w-full rounded-xl border border-nro-blue/20 bg-white px-3 py-2"
                >
                  <option value="municipality">Pontos</option>
                  <option value="point">Ponto BR-163 (KM)</option>
                  <option value="map">Ponto no mapa (coordenada)</option>
                </select>
              </label>

              <label className="text-sm font-medium text-nro-navy">
                Meses futuros (alem do atual)
                <select
                  value={months}
                  onChange={(event) => setMonths(Number(event.target.value))}
                  className="mt-1 w-full rounded-xl border border-nro-blue/20 bg-white px-3 py-2"
                >
                  {Array.from({ length: 10 }).map((_, index) => (
                    <option key={index + 1} value={index + 1}>
                      {index + 1} mes{index > 0 ? "es" : ""}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-medium text-nro-navy">
                Pontos
                <select
                  value={selectedMunicipality}
                  onChange={(event) => {
                    setMode("municipality");
                    setSelectedMunicipality(event.target.value);
                  }}
                  disabled={mode !== "municipality"}
                  className="mt-1 w-full rounded-xl border border-nro-blue/20 bg-white px-3 py-2 disabled:opacity-60"
                >
                  {municipalities.map((municipality) => (
                    <option key={municipality} value={municipality}>
                      {municipality}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-medium text-nro-navy">
                Ponto da rodovia
                <select
                  value={selectedPointId}
                  onChange={(event) => {
                    setMode("point");
                    setSelectedPointId(event.target.value);
                  }}
                  disabled={mode !== "point"}
                  className="mt-1 w-full rounded-xl border border-nro-blue/20 bg-white px-3 py-2 disabled:opacity-60"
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
                onClick={runSearch}
                disabled={loading}
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-nro-blue to-nro-teal px-4 py-2 text-sm font-semibold text-white disabled:opacity-70"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />}
                {loading ? "Consultando..." : "Pesquisar"}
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

          <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
            <div className="h-[480px] overflow-hidden rounded-2xl border border-white/70 shadow-card">
              <Map
                initialViewState={initialViewState}
                mapStyle={openStreetMapRasterStyle}
                onClick={(event: MapLayerMouseEvent) => {
                  setMode("map");
                  setCustomPoint({ lat: event.lngLat.lat, lon: event.lngLat.lng });
                }}
              >
                <div className="absolute left-3 top-3 z-10 rounded-md bg-white/90 px-2 py-1 text-xs font-medium text-nro-blue shadow">
                  Clique no mapa para pesquisar por coordenada
                </div>
                <NavigationControl position="top-right" />

                {points.map((point) => (
                  <Marker key={point.id} longitude={point.lon} latitude={point.lat} anchor="bottom">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setMode("point");
                        setSelectedPointId(point.id);
                      }}
                      aria-label={`Selecionar ${point.name} KM ${point.kmMarker.toFixed(1)}`}
                      title={`${point.name} - KM ${point.kmMarker.toFixed(1)}`}
                      className={`h-3 w-3 rounded-full ring-2 ring-white ${
                        point.isCritical ? "bg-red-500" : "bg-nro-teal"
                      }`}
                    />
                  </Marker>
                ))}

                {customPoint ? (
                  <Marker longitude={customPoint.lon} latitude={customPoint.lat} anchor="bottom">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-nro-navy text-white shadow">
                      <MapPinned className="h-4 w-4" />
                    </div>
                  </Marker>
                ) : null}
              </Map>
            </div>

            <aside className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-nro-blue">Selecao atual</h3>
              <div className="mt-3 space-y-2 text-sm text-nro-navy">
                <p>
                  <span className="font-semibold">Modo:</span>{" "}
                  {mode === "municipality" ? "Pontos" : mode === "point" ? "Ponto BR-163" : "Ponto no mapa"}
                </p>

                {mode === "municipality" ? (
                  <p>
                    <span className="font-semibold">Pontos:</span> {selectedMunicipality || "-"}
                  </p>
                ) : null}

                {mode === "point" ? (
                  <p>
                    <span className="font-semibold">Ponto:</span>{" "}
                    {selectedPoint ? `${selectedPoint.name} | KM ${selectedPoint.kmMarker.toFixed(1)}` : "-"}
                  </p>
                ) : null}

                {mode === "map" ? (
                  <p>
                    <span className="font-semibold">Coordenadas:</span>{" "}
                    {customPoint ? `${customPoint.lat.toFixed(5)}, ${customPoint.lon.toFixed(5)}` : "nao selecionadas"}
                  </p>
                ) : null}

                <p>
                  <span className="font-semibold">Horizonte:</span> mes atual + {months} mes{months > 1 ? "es" : ""}
                </p>
              </div>

              <div className="mt-4 rounded-xl border border-nro-blue/10 bg-white/80 p-3 text-xs text-nro-blue">
                Dica: clique em um marcador para selecionar um KM da BR-163 ou clique em qualquer ponto do mapa para
                uma consulta livre.
              </div>
            </aside>
          </section>

          {result ? (
            <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-nro-blue">Previsao mensal futura</h3>
                  <p className="text-sm text-nro-navy">
                    {result.location.pointName} | KM {result.location.kmMarker?.toFixed(1) ?? "-"} |{" "}
                    {result.location.municipality}
                  </p>
                </div>
                <p className="text-[11px] text-nro-blue">
                  Fonte: {result.source} ({result.model}) | atualizado em{" "}
                  {new Date(result.generatedAt).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short"
                  })}
                </p>
              </div>

              {result.airQuality ? (
                <div className="mt-4 grid gap-3 rounded-xl border border-nro-blue/10 bg-white/80 p-3 text-xs text-nro-navy md:grid-cols-2 xl:grid-cols-5">
                  <div>
                    <p className="uppercase text-nro-blue">Qualidade do ar</p>
                    <p className="font-semibold">{result.airQuality.outlook}</p>
                  </div>
                  <div>
                    <p className="uppercase text-nro-blue">US AQI medio / max</p>
                    <p className="font-semibold">
                      {result.airQuality.usAqiMean.toFixed(1)} / {result.airQuality.usAqiMax.toFixed(1)}
                    </p>
                  </div>
                  <div>
                    <p className="uppercase text-nro-blue">EU AQI medio / max</p>
                    <p className="font-semibold">
                      {result.airQuality.europeanAqiMean.toFixed(1)} / {result.airQuality.europeanAqiMax.toFixed(1)}
                    </p>
                  </div>
                  <div>
                    <p className="uppercase text-nro-blue">PM2.5 medio</p>
                    <p className="font-semibold">{result.airQuality.pm2_5MeanUgM3.toFixed(1)} ug/m3</p>
                  </div>
                  <div>
                    <p className="uppercase text-nro-blue">PM10 medio</p>
                    <p className="font-semibold">{result.airQuality.pm10MeanUgM3.toFixed(1)} ug/m3</p>
                  </div>
                  <p className="md:col-span-2 xl:col-span-5 text-[11px] text-nro-blue">
                    Fonte: {result.airQuality.source} | janela: {result.airQuality.hours} horas
                  </p>
                </div>
              ) : null}

              <div className="mt-4 overflow-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="text-[11px] uppercase text-nro-blue">
                    <tr>
                      <th className="px-2 py-2">Mes</th>
                      <th className="px-2 py-2">Temp media</th>
                      <th className="px-2 py-2">Chuva acumulada</th>
                      <th className="px-2 py-2">Vento medio</th>
                      <th className="px-2 py-2">Umidade media</th>
                      <th className="px-2 py-2">Risco</th>
                      <th className="px-2 py-2">Resumo operacional</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.forecast.map((item) => {
                      const isExpanded = expandedMonth === item.month;
                      return (
                        <Fragment key={item.month}>
                          <tr className="border-t border-nro-blue/10 align-top">
                            <td className="px-2 py-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedMonth((current) => (current === item.month ? null : item.month))
                                }
                                className="inline-flex items-center gap-1 font-semibold capitalize text-nro-navy transition hover:text-nro-blue"
                              >
                                {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                {formatMonth(item.month)}
                              </button>
                            </td>
                            <td className="px-2 py-2">{item.temperatureMeanC.toFixed(1)} C</td>
                            <td className="px-2 py-2">{item.precipitationSumMm.toFixed(1)} mm</td>
                            <td className="px-2 py-2">{item.windMeanKmh.toFixed(1)} km/h</td>
                            <td className="px-2 py-2">{item.humidityMean}%</td>
                            <td className="px-2 py-2">
                              <span
                                className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${riskClassName(item.riskLevel)}`}
                              >
                                {item.riskLevel}
                              </span>
                            </td>
                            <td className="px-2 py-2 text-[11px] text-nro-navy">{item.summary}</td>
                          </tr>

                          {isExpanded ? (
                            <tr className="border-t border-nro-blue/10 bg-white/70">
                              <td colSpan={7} className="px-2 py-2">
                                <div className="rounded-xl border border-nro-blue/10 bg-slate-50/70 p-2.5">
                                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-nro-blue">
                                    Detalhamento diario de {formatMonth(item.month)} ({item.days.length} dias)
                                  </p>

                                  <div className="overflow-auto rounded-lg border border-nro-blue/10 bg-white">
                                    <table className="min-w-full text-left text-[11px]">
                                      <thead className="bg-nro-blue/5 text-[10px] uppercase text-nro-blue">
                                        <tr>
                                          <th className="px-2 py-1.5">Dia</th>
                                          <th className="px-2 py-1.5">Temp</th>
                                          <th className="px-2 py-1.5">Chuva</th>
                                          <th className="px-2 py-1.5">Vento</th>
                                          <th className="px-2 py-1.5">Umidade</th>
                                          <th className="px-2 py-1.5">Risco</th>
                                          <th className="px-2 py-1.5">Resumo</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {item.days.map((day) => (
                                          <tr key={day.date} className="border-t border-nro-blue/10 align-top">
                                            <td className="px-2 py-1.5 font-medium text-nro-navy">{formatDay(day.date)}</td>
                                            <td className="px-2 py-1.5">{day.temperatureMeanC.toFixed(1)} C</td>
                                            <td className="px-2 py-1.5">{day.precipitationSumMm.toFixed(1)} mm</td>
                                            <td className="px-2 py-1.5">{day.windMeanKmh.toFixed(1)} km/h</td>
                                            <td className="px-2 py-1.5">{day.humidityMean}%</td>
                                            <td className="px-2 py-1.5">
                                              <span
                                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${riskClassName(day.riskLevel)}`}
                                              >
                                                {day.riskLevel}
                                              </span>
                                            </td>
                                            <td className="px-2 py-1.5 text-nro-navy">{day.summary}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

"use client";

import type { FireRiskCorridorMapResponse, FireRiskCorridorSegment } from "@nro-weather/shared";
import type { FeatureCollection, LineString, MultiLineString, MultiPolygon, Polygon } from "geojson";
import { AlertTriangle, FileText, Flame, Loader2, RefreshCw, Route } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import Map, { Layer, NavigationControl, Source, type LayerProps, type MapLayerMouseEvent } from "react-map-gl/maplibre";
import { AppShell } from "../../components/layout/app-shell";
import { ProtectedRoute } from "../../components/layout/protected-route";
import { apiDownload, apiFetch } from "../../lib/api";
import { openStreetMapRasterStyle } from "../../lib/map-style";
import { useAuth } from "../../providers/auth-provider";

type CorridorFeatureProps = {
  segmentId: string;
  fillColor: string;
  riskLevel: string;
  fireRiskIndex: number;
};

type AxisFeatureProps = {
  segmentId: string;
  strokeColor: string;
};

const initialViewState = {
  latitude: -13.8,
  longitude: -55.7,
  zoom: 5.8
};
const FIRE_RISK_AUTO_REFRESH_MS = 5 * 60 * 1000;
const DEFAULT_BUFFER_KM = 0.2;

function formatHighwayLabel(highwayCode: FireRiskCorridorSegment["highwayCode"]) {
  if (highwayCode === "BR364") {
    return "BR-364";
  }
  if (highwayCode === "BR070") {
    return "BR-070";
  }
  return "BR-163";
}

function riskTagClasses(riskLevel: FireRiskCorridorSegment["riskLevel"]) {
  if (riskLevel === "EXTREMO") {
    return "border-red-200 bg-red-100 text-red-700";
  }
  if (riskLevel === "ALTO") {
    return "border-orange-200 bg-orange-100 text-orange-700";
  }
  if (riskLevel === "MODERADO") {
    return "border-yellow-200 bg-yellow-100 text-yellow-800";
  }
  return "border-emerald-200 bg-emerald-100 text-emerald-700";
}

function formatBufferDistance(bufferKm: number) {
  if (bufferKm < 1) {
    return `${Math.round(bufferKm * 1000)} m`;
  }

  return `${bufferKm.toFixed(1)} km`;
}

export default function MapaRiscoQueimadasPage() {
  const { token } = useAuth();
  const [data, setData] = useState<FireRiskCorridorMapResponse | null>(null);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSegment = useMemo(
    () => data?.segments.find((segment) => segment.id === selectedSegmentId) ?? data?.segments[0] ?? null,
    [data, selectedSegmentId]
  );

  const corridorGeoJson = useMemo<FeatureCollection<Polygon | MultiPolygon, CorridorFeatureProps>>(
    () => ({
      type: "FeatureCollection",
      features: (data?.segments ?? []).map((segment) => ({
        type: "Feature",
        geometry: segment.corridorGeometry as Polygon | MultiPolygon,
        properties: {
          segmentId: segment.id,
          fillColor: segment.fillColor,
          riskLevel: segment.riskLevel,
          fireRiskIndex: segment.fireRiskIndex
        }
      }))
    }),
    [data]
  );

  const axisGeoJson = useMemo<FeatureCollection<LineString | MultiLineString, AxisFeatureProps>>(
    () => ({
      type: "FeatureCollection",
      features: (data?.segments ?? []).map((segment) => ({
        type: "Feature",
        geometry: segment.axisGeometry as LineString | MultiLineString,
        properties: {
          segmentId: segment.id,
          strokeColor: segment.strokeColor
        }
      }))
    }),
    [data]
  );

  const corridorLayer = useMemo<LayerProps>(
    () => ({
      id: "fire-risk-corridors",
      type: "fill",
      paint: {
        "fill-color": ["get", "fillColor"] as any,
        "fill-opacity": [
          "case",
          ["==", ["get", "segmentId"], selectedSegmentId ?? "__none__"],
          0.62,
          0.38
        ] as any
      }
    }),
    [selectedSegmentId]
  );

  const corridorOutlineLayer = useMemo<LayerProps>(
    () => ({
      id: "fire-risk-corridor-outlines",
      type: "line",
      paint: {
        "line-color": ["get", "fillColor"] as any,
        "line-width": [
          "case",
          ["==", ["get", "segmentId"], selectedSegmentId ?? "__none__"],
          3,
          1.5
        ] as any,
        "line-opacity": 0.95
      }
    }),
    [selectedSegmentId]
  );

  const axisLayer = useMemo<LayerProps>(
    () => ({
      id: "fire-risk-axis",
      type: "line",
      paint: {
        "line-color": "#172554",
        "line-width": [
          "case",
          ["==", ["get", "segmentId"], selectedSegmentId ?? "__none__"],
          4,
          2
        ] as any,
        "line-opacity": 0.82
      }
    }),
    [selectedSegmentId]
  );

  const loadFireRiskMap = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!token) {
        return;
      }

      const silent = options?.silent ?? false;
      if (!silent) {
        setLoading(true);
        setError(null);
      }

      try {
        const response = await apiFetch<FireRiskCorridorMapResponse>(
          `/weather/fire-risk-corridor?bufferKm=${DEFAULT_BUFFER_KM}&lookbackDays=30`,
          {},
          token
        );
        setData(response);
        setSelectedSegmentId((current) => current ?? response.segments[0]?.id ?? null);
      } catch (loadError) {
        setError((loadError as Error).message);
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [token]
  );

  useEffect(() => {
    void loadFireRiskMap();
  }, [loadFireRiskMap]);

  useEffect(() => {
    if (!token) {
      return;
    }

    const intervalId = window.setInterval(() => {
      void loadFireRiskMap({ silent: true });
    }, FIRE_RISK_AUTO_REFRESH_MS);

    return () => window.clearInterval(intervalId);
  }, [token, loadFireRiskMap]);

  function handleMapClick(event: MapLayerMouseEvent) {
    const feature = event.features?.[0];
    const segmentId =
      feature && feature.properties && typeof feature.properties.segmentId === "string"
        ? feature.properties.segmentId
        : null;

    if (segmentId) {
      setSelectedSegmentId(segmentId);
    }
  }

  async function handleExportPdf() {
    if (!token || !selectedSegment || loading || exportingPdf) {
      return;
    }

    setError(null);
    setExportingPdf(true);
    try {
      const query = new URLSearchParams({
        bufferKm: String(DEFAULT_BUFFER_KM),
        lookbackDays: "30",
        segmentId: selectedSegment.id
      });

      await apiDownload(
        `/weather/fire-risk-corridor/export/pdf?${query.toString()}`,
        token,
        `boletim-risco-queimadas-${Date.now()}.pdf`
      );
    } catch (downloadError) {
      setError((downloadError as Error).message);
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="space-y-4">
          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="flex items-center gap-2 text-xl font-semibold text-nro-navy">
                  <Flame className="h-5 w-5 text-orange-600" />
                  Mapa de risco de queimadas
                </h1>
                <p className="mt-1 text-sm text-nro-blue">
                  Faixa operacional de {formatBufferDistance(DEFAULT_BUFFER_KM)} em ambos os lados do eixo da rodovia,
                  colorida por risco de queimadas.
                </p>
                <p className="mt-1 text-xs text-nro-blue">
                  Atualizacao automatica a cada {Math.round(FIRE_RISK_AUTO_REFRESH_MS / 60000)} minutos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void loadFireRiskMap();
                }}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-white px-3 py-2 text-xs font-semibold text-orange-700 transition hover:border-orange-300 disabled:opacity-70"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                {loading ? "Atualizando..." : "Atualizar mapa"}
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

          <section className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
            <div className="h-[650px] overflow-hidden rounded-2xl border border-white/70 shadow-card">
              <Map
                initialViewState={initialViewState}
                mapStyle={openStreetMapRasterStyle}
                interactiveLayerIds={["fire-risk-corridors"]}
                onClick={handleMapClick}
              >
                <div className="absolute left-3 top-3 z-10 rounded-md bg-white/90 px-2 py-1 text-xs font-medium text-orange-700 shadow">
                  Clique na faixa colorida para ver o trecho
                </div>
                <NavigationControl position="top-right" />

                <Source id="fire-risk-corridor-source" type="geojson" data={corridorGeoJson}>
                  <Layer {...corridorLayer} />
                  <Layer {...corridorOutlineLayer} />
                </Source>

                <Source id="fire-risk-axis-source" type="geojson" data={axisGeoJson}>
                  <Layer {...axisLayer} />
                </Source>
              </Map>
            </div>

            <aside className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-orange-700">Legenda</h2>
              <div className="mt-3 space-y-2">
                {(data?.legend ?? []).map((legend) => (
                  <div key={legend.riskLevel} className="flex items-center gap-2 text-xs text-nro-navy">
                    <span className="h-3 w-6 rounded-full" style={{ backgroundColor: legend.color }} />
                    <span className="font-semibold">{legend.riskLevel}</span>
                    <span className="text-nro-blue">{legend.label}</span>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-xl border border-orange-100 bg-white/85 p-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-orange-700">Trecho selecionado</h3>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    disabled={!selectedSegment || loading || exportingPdf}
                    className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-orange-700 transition hover:border-orange-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {exportingPdf ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileText className="h-3.5 w-3.5" />
                    )}
                    {exportingPdf ? "Gerando..." : "Emitir PDF"}
                  </button>
                </div>
                {selectedSegment ? (
                  <div className="mt-2 space-y-2 text-sm text-nro-navy">
                    <p className="flex items-center gap-1 font-semibold">
                      <Route className="h-4 w-4 text-orange-600" />
                      {selectedSegment.name}
                    </p>
                    <p>
                      {formatHighwayLabel(selectedSegment.highwayCode)} | KM {selectedSegment.kmStart.toFixed(1)} ao KM{" "}
                      {selectedSegment.kmEnd.toFixed(1)}
                    </p>
                    <p>
                      Faixa exibida:{" "}
                      <span className="font-semibold">{formatBufferDistance(selectedSegment.bufferKm)}</span> em ambos
                      os lados do eixo
                    </p>
                    <p>
                      <span
                        className={`inline-flex rounded-lg border px-2 py-1 text-xs font-semibold ${riskTagClasses(
                          selectedSegment.riskLevel
                        )}`}
                      >
                        {selectedSegment.riskLevel} | indice {selectedSegment.fireRiskIndex.toFixed(0)}
                      </span>
                    </p>
                    <p>Indice de seca: {selectedSegment.droughtIndex.toFixed(0)}</p>

                    {selectedSegment.dominantPoint ? (
                      <div className="rounded-lg border border-orange-100 bg-orange-50/70 p-2 text-xs">
                        <p className="font-semibold text-orange-800">
                          Ponto dominante: {selectedSegment.dominantPoint.pointName}
                        </p>
                        <p>KM {selectedSegment.dominantPoint.kmMarker.toFixed(1)}</p>
                        <p>{selectedSegment.dominantPoint.daysWithoutRain} dia(s) sem chuva relevante</p>
                        <p>
                          Umidade do solo:{" "}
                          {selectedSegment.dominantPoint.soilMoisturePct === null
                            ? "-"
                            : `${selectedSegment.dominantPoint.soilMoisturePct.toFixed(1)}%`}
                        </p>
                        <p className="mt-1 text-nro-blue">{selectedSegment.dominantPoint.summary}</p>
                        <p className="mt-1 text-nro-blue">
                          Atualizado em{" "}
                          {new Date(selectedSegment.dominantPoint.observedAt).toLocaleString("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short"
                          })}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-nro-blue">Sem ponto meteorologico associado ao trecho.</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-nro-blue">Nenhum trecho disponivel.</p>
                )}
              </div>

              <div className="mt-4 rounded-xl border border-orange-100 bg-white/85 p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-orange-700">Fontes e metodo</h3>
                <p className="mt-1 text-xs text-nro-navy">{data?.source ?? "Carregando fonte..."}</p>
                <p className="mt-2 text-xs text-nro-blue">
                  Segmentos: <span className="font-semibold">{data?.segments.length ?? 0}</span> | Janela:{" "}
                  <span className="font-semibold">{data?.lookbackDays ?? 30} dias</span>
                </p>
                <div className="mt-2 space-y-1">
                  {(data?.references ?? []).map((reference) => (
                    <a
                      key={reference.url}
                      href={reference.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-xs font-semibold text-orange-700 underline-offset-2 hover:underline"
                    >
                      {reference.name}
                    </a>
                  ))}
                </div>
              </div>
            </aside>
          </section>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

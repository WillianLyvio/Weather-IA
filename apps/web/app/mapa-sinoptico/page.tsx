"use client";

import type { RoadSynopticResponse } from "@nro-weather/shared";
import type { FeatureCollection, LineString } from "geojson";
import { AlertTriangle, Loader2, RefreshCw, Sprout, ThermometerSun } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import Map, { Layer, NavigationControl, Source, type LayerProps, type MapLayerMouseEvent } from "react-map-gl/maplibre";
import { AppShell } from "../../components/layout/app-shell";
import { ProtectedRoute } from "../../components/layout/protected-route";
import { apiFetch } from "../../lib/api";
import { openStreetMapRasterStyle } from "../../lib/map-style";
import { useAuth } from "../../providers/auth-provider";

type SegmentFeatureProps = {
  segmentId: string;
  strokeColor: string;
};

const initialViewState = {
  latitude: -15.5,
  longitude: -52.5,
  zoom: 3.2
};
const SYNOPTIC_AUTO_REFRESH_MS = 2 * 60 * 1000;

export default function MapaSinopticoPage() {
  const { token } = useAuth();
  const [data, setData] = useState<RoadSynopticResponse | null>(null);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSegment = useMemo(
    () => data?.segments.find((segment) => segment.id === selectedSegmentId) ?? data?.segments[0] ?? null,
    [data, selectedSegmentId]
  );

  const segmentGeoJson = useMemo<FeatureCollection<LineString, SegmentFeatureProps>>(
    () => ({
      type: "FeatureCollection",
      features: (data?.segments ?? []).map((segment) => ({
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: segment.geometry.coordinates
        },
        properties: {
          segmentId: segment.id,
          strokeColor: segment.strokeColor
        }
      }))
    }),
    [data]
  );

  const lineLayer = useMemo<LayerProps>(
    () => ({
      id: "synoptic-lines",
      type: "line",
      paint: {
        "line-color": ["get", "strokeColor"] as any,
        "line-width": [
          "case",
          ["==", ["get", "segmentId"], selectedSegmentId ?? "__none__"],
          8,
          5
        ] as any,
        "line-opacity": 0.92
      }
    }),
    [selectedSegmentId]
  );

  const loadSynopticMap = useCallback(async (options?: { silent?: boolean }) => {
    if (!token) {
      return;
    }

    const silent = options?.silent ?? false;

    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const response = await apiFetch<RoadSynopticResponse>("/weather/road/synoptic?maxDistanceKm=150", {}, token);
      setData(response);
      if (response.segments[0]) {
        setSelectedSegmentId((current) => current ?? response.segments[0].id);
      }
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [token]);

  useEffect(() => {
    loadSynopticMap();
  }, [loadSynopticMap]);

  useEffect(() => {
    if (!token) {
      return;
    }

    const intervalId = window.setInterval(() => {
      void loadSynopticMap({ silent: true });
    }, SYNOPTIC_AUTO_REFRESH_MS);

    return () => window.clearInterval(intervalId);
  }, [token, loadSynopticMap]);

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

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="space-y-4">
          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-semibold text-nro-navy">Mapa sinótico do agro brasileiro</h1>
                <p className="mt-1 text-sm text-nro-blue">
                  Compare as condições meteorológicas nas zonas produtivas das cinco regiões do país.
                </p>
                <p className="mt-1 text-xs text-nro-blue">
                  Atualizacao automatica a cada {Math.round(SYNOPTIC_AUTO_REFRESH_MS / 60000)} minutos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void loadSynopticMap();
                }}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl border border-nro-blue/20 bg-white px-3 py-2 text-xs font-semibold text-nro-navy transition hover:border-nro-blue/40 disabled:opacity-70"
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

          <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
            <div className="h-[600px] overflow-hidden rounded-2xl border border-white/70 shadow-card">
              <Map
                initialViewState={initialViewState}
                mapStyle={openStreetMapRasterStyle}
                interactiveLayerIds={["synoptic-lines"]}
                onClick={handleMapClick}
              >
                <div className="absolute left-3 top-3 z-10 rounded-md bg-white/90 px-2 py-1 text-xs font-medium text-nro-blue shadow">
                  Clique em uma zona colorida para ver os detalhes
                </div>
                <NavigationControl position="top-right" />

                <Source id="synoptic-segments" type="geojson" data={segmentGeoJson}>
                  <Layer {...lineLayer} />
                </Source>
              </Map>
            </div>

            <aside className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-nro-blue">Legenda de risco</h2>
              <div className="mt-3 space-y-2">
                {(data?.legend ?? []).map((legend) => (
                  <div key={legend.riskLevel} className="flex items-center gap-2 text-xs text-nro-navy">
                    <span className="h-3 w-6 rounded-full" style={{ backgroundColor: legend.color }} />
                    <span className="font-semibold">{legend.riskLevel}</span>
                    <span className="text-nro-blue">{legend.label}</span>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-xl border border-nro-blue/10 bg-white/80 p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-nro-blue">Região selecionada</h3>
                {selectedSegment ? (
                  <div className="mt-2 space-y-2 text-sm text-nro-navy">
                    <p className="flex items-center gap-1 font-semibold">
                      <Sprout className="h-4 w-4 text-nro-teal" />
                      {selectedSegment.name}
                    </p>
                    <p>
                      {selectedSegment.highwayCode === "CENTRO_OESTE"
                        ? "Centro-Oeste"
                        : selectedSegment.highwayCode.charAt(0) + selectedSegment.highwayCode.slice(1).toLowerCase()}
                    </p>
                    <p>
                      <span className="font-semibold">Risco:</span> {selectedSegment.riskLevel}
                    </p>

                    {selectedSegment.weather ? (
                      <>
                        <p className="flex items-center gap-1">
                          <ThermometerSun className="h-4 w-4 text-nro-blue" />
                          {selectedSegment.weather.temperatureC.toFixed(1)} C | {selectedSegment.weather.condition}
                        </p>
                        <p>
                          Chuva: {selectedSegment.weather.precipitationMm.toFixed(1)} mm | Umidade:{" "}
                          {selectedSegment.weather.humidity}%
                        </p>
                        <p>Vento: {selectedSegment.weather.windKmh.toFixed(1)} km/h</p>
                        <p className="text-xs text-nro-blue">
                          Fonte {selectedSegment.weather.source} | distância até a zona monitorada{" "}
                          {selectedSegment.weather.distanceToSegmentKm.toFixed(2)} km
                        </p>
                        <p className="text-xs text-nro-blue">
                          Atualizado em{" "}
                          {new Date(selectedSegment.weather.observedAt).toLocaleString("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short"
                          })}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-nro-blue">Sem observação recente para esta região.</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-nro-blue">Nenhuma região disponível.</p>
                )}
              </div>

              <div className="mt-4 rounded-xl border border-nro-blue/10 bg-white/80 p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-nro-blue">Cobertura</h3>
                <p className="mt-1 text-xs text-nro-navy">
                  Regiões carregadas: <span className="font-semibold">{data?.segments.length ?? 0}</span>
                </p>
                <p className="text-xs text-nro-navy">
                  Ultima atualizacao:{" "}
                  <span className="font-semibold">
                    {data
                      ? new Date(data.generatedAt).toLocaleString("pt-BR", {
                          dateStyle: "short",
                          timeStyle: "short"
                        })
                      : "-"}
                  </span>
                </p>
              </div>
            </aside>
          </section>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

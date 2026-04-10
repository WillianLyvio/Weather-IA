"use client";

import type { WeatherPointResponse } from "@nro-weather/shared";
import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "../../components/layout/app-shell";
import { ProtectedRoute } from "../../components/layout/protected-route";
import { WeatherMap } from "../../components/map/weather-map";
import { apiDownload, apiFetch } from "../../lib/api";
import { useAuth } from "../../providers/auth-provider";

type RoadPoint = {
  id: string;
  name: string;
  kmMarker: number;
  isCritical: boolean;
  lat: number;
  lon: number;
};

export default function MapaPage() {
  const { token } = useAuth();
  const [points, setPoints] = useState<RoadPoint[]>([]);
  const [weatherData, setWeatherData] = useState<WeatherPointResponse | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }

    async function loadRoadData() {
      try {
        const pointsResponse = await apiFetch<{ points: RoadPoint[] }>("/road/points", {}, token ?? undefined);
        setPoints(pointsResponse.points);
      } catch (loadError) {
        setError((loadError as Error).message);
      }
    }

    loadRoadData();
  }, [token]);

  async function handleMapClick(lat: number, lon: number) {
    if (!token) {
      return;
    }
    setError(null);
    setLoadingWeather(true);
    try {
      const result = await apiFetch<WeatherPointResponse>(
        `/weather/agent/realtime?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`,
        {},
        token ?? undefined
      );
      setWeatherData(result);
    } catch (clickError) {
      setError((clickError as Error).message);
    } finally {
      setLoadingWeather(false);
    }
  }

  async function handleExportPdf() {
    if (!token || !weatherData || loadingWeather) {
      return;
    }

    setError(null);
    setExportingPdf(true);
    try {
      const query = new URLSearchParams({
        lat: weatherData.lat.toFixed(6),
        lon: weatherData.lon.toFixed(6)
      });

      await apiDownload(
        `/weather/agent/realtime/export/pdf?${query.toString()}`,
        token,
        `boletim-meteorologico-${Date.now()}.pdf`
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
          <div className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <h1 className="text-xl font-semibold text-nro-navy">Mapa climático interativo da BR-163</h1>
            <p className="mt-1 text-sm text-nro-blue">
              Clique em qualquer trecho para consultar clima em tempo real, previsão por hora e insights
              operacionais.
            </p>
          </div>

          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" />
                {error}
              </p>
            </div>
          )}

          <WeatherMap
            points={points}
            weatherData={weatherData}
            loading={loadingWeather}
            exportingPdf={exportingPdf}
            onMapClick={handleMapClick}
            onExportPdf={handleExportPdf}
          />
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

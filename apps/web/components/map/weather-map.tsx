"use client";

import type { WeatherPointResponse } from "@nro-weather/shared";
import { FileText, Loader2, MapPin, Snowflake, Wind } from "lucide-react";
import Map, { Marker, NavigationControl, type MapLayerMouseEvent } from "react-map-gl/maplibre";
import { openStreetMapRasterStyle } from "../../lib/map-style";

type PointItem = {
  id: string;
  name: string;
  kmMarker: number;
  isCritical: boolean;
  lat: number;
  lon: number;
};

type WeatherMapProps = {
  points: PointItem[];
  weatherData: WeatherPointResponse | null;
  loading: boolean;
  exportingPdf: boolean;
  onMapClick: (lat: number, lon: number) => void;
  onExportPdf: () => void;
};

const initialViewState = {
  latitude: -15.5,
  longitude: -52.5,
  zoom: 3.2
};

const mapStyle = openStreetMapRasterStyle;

export function WeatherMap({
  points,
  weatherData,
  loading,
  exportingPdf,
  onMapClick,
  onExportPdf
}: WeatherMapProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr] xl:grid-cols-[1.1fr_minmax(460px,0.9fr)]">
      <div className="h-[560px] overflow-hidden rounded-2xl border border-white/70 shadow-card">
        <Map
          initialViewState={initialViewState}
          mapStyle={mapStyle}
          onClick={(event: MapLayerMouseEvent) => onMapClick(event.lngLat.lat, event.lngLat.lng)}
        >
          <div className="absolute left-3 top-3 z-10 rounded-md bg-white/90 px-2 py-1 text-xs font-medium text-nro-blue shadow">
            Mapa aberto (OSM)
          </div>
          <NavigationControl position="top-right" />

          {points.map((point) => (
            <Marker key={point.id} latitude={point.lat} longitude={point.lon} anchor="bottom">
              <div
                className={`h-3 w-3 rounded-full ring-2 ring-white ${
                  point.isCritical ? "bg-red-500" : "bg-nro-teal"
                }`}
                title={point.name}
              />
            </Marker>
          ))}

          {weatherData ? (
            <Marker
              latitude={weatherData.roadReference?.snappedLat ?? weatherData.lat}
              longitude={weatherData.roadReference?.snappedLon ?? weatherData.lon}
              anchor="bottom"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-nro-navy text-white shadow">
                <MapPin className="h-4 w-4" />
              </div>
            </Marker>
          ) : null}
        </Map>
      </div>

      <aside className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-nro-blue">Clima do ponto selecionado</h3>
          <button
            type="button"
            onClick={onExportPdf}
            disabled={!weatherData || loading || exportingPdf}
            className="inline-flex items-center gap-1 rounded-lg border border-nro-blue/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-nro-navy transition hover:border-nro-blue/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exportingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            {exportingPdf ? "Gerando..." : "Emitir PDF"}
          </button>
        </div>

        {loading ? (
          <div className="flex h-[460px] items-center justify-center text-nro-blue">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> consultando clima...
          </div>
        ) : weatherData ? (
          <div className="space-y-4 text-sm text-nro-navy">
            {weatherData.roadReference ? (
              <div className="rounded-xl border border-nro-blue/20 bg-white/85 p-3">
                <p className="text-xs uppercase text-nro-blue">Região agroclimática mais próxima</p>
                <p className="mt-1 text-base font-semibold text-nro-navy">
                  {weatherData.roadReference.highwayCode === "CENTRO_OESTE"
                    ? "Centro-Oeste"
                    : weatherData.roadReference.highwayCode.charAt(0) +
                      weatherData.roadReference.highwayCode.slice(1).toLowerCase()}
                </p>
                <p className="text-xs text-nro-blue">
                  {weatherData.roadReference.segmentName} | distância da zona de referência: {" "}
                  {(weatherData.roadReference.distanceToAxisM / 1000).toFixed(1)} km
                </p>
              </div>
            ) : null}

            {weatherData.agent ? (
              <div className="rounded-xl border border-nro-teal/30 bg-nro-teal/10 p-3">
                <p className="text-xs uppercase text-nro-blue">Agente em tempo real</p>
                <p className="mt-1 font-semibold">
                  {weatherData.agent.name} | fonte: {weatherData.agent.selectedProvider}
                </p>
                <p className="text-xs">checado em {new Date(weatherData.agent.checkedAt).toLocaleTimeString("pt-BR")}</p>
              </div>
            ) : null}

            <div className="rounded-xl bg-white/80 p-3">
              <p className="text-xs uppercase text-nro-blue">Condicao atual</p>
              <p className="text-lg font-semibold">
                {weatherData.current.temperatureC.toFixed(1)}°C | {weatherData.current.condition}
              </p>
              <p>
                Umidade: {weatherData.current.humidity}% | Chuva: {weatherData.current.precipitationMm.toFixed(1)} mm
              </p>
              <p>Chance de chuva: {weatherData.current.rainProbabilityPct}%</p>
              <p className="flex items-center gap-1">
                <Wind className="h-4 w-4 text-nro-teal" />
                Vento: {weatherData.current.windKmh.toFixed(1)} km/h | Visibilidade: {" "}
                {weatherData.current.visibilityKm.toFixed(1)} km
              </p>
              {typeof weatherData.current.windGustKmh === "number" ? (
                <p>Rajada de vento: {weatherData.current.windGustKmh.toFixed(1)} km/h</p>
              ) : null}
              {typeof weatherData.current.shortwaveRadiationWm2 === "number" ? (
                <p>
                  Radiacao solar: {weatherData.current.shortwaveRadiationWm2.toFixed(1)} W/m2 | DNI: {" "}
                  {(weatherData.current.directNormalIrradianceWm2 ?? 0).toFixed(1)} W/m2
                </p>
              ) : null}
              {typeof weatherData.current.soilTemperature0Cm === "number" ? (
                <p>
                  Solo (0/6/18/54 cm): {weatherData.current.soilTemperature0Cm.toFixed(1)} / {" "}
                  {(weatherData.current.soilTemperature6Cm ?? 0).toFixed(1)} / {" "}
                  {(weatherData.current.soilTemperature18Cm ?? 0).toFixed(1)} / {" "}
                  {(weatherData.current.soilTemperature54Cm ?? 0).toFixed(1)} C
                </p>
              ) : null}
              {typeof weatherData.current.vapourPressureDeficitKpa === "number" ? (
                <p>
                  Seca/incendio: VPD {weatherData.current.vapourPressureDeficitKpa.toFixed(2)} kPa | umidade do solo{" "}
                  {typeof weatherData.current.soilMoisture0To1Cm === "number"
                    ? `${(weatherData.current.soilMoisture0To1Cm * 100).toFixed(1)}%`
                    : "-"}
                </p>
              ) : null}
              {weatherData.current.airQuality ? (
                <p>
                  Qualidade do ar: US AQI {weatherData.current.airQuality.usAqi ?? "-"} | EU AQI {" "}
                  {weatherData.current.airQuality.europeanAqi ?? "-"} | PM2.5 {" "}
                  {weatherData.current.airQuality.pm2_5UgM3 ?? "-"} ug/m3
                </p>
              ) : null}
            </div>

            <div className="rounded-xl bg-nro-blue/10 p-3">
              <p className="text-xs uppercase text-nro-blue">Insight inteligente</p>
              <p className="mt-1 font-semibold">Risco geral: {weatherData.insight.riskLevel}</p>
              <p className="mt-2">{weatherData.insight.summary}</p>
              <p className="mt-2">Condição para atividade a campo: {weatherData.insight.trackCondition}</p>
              <p>{weatherData.insight.trafficWindowSuggestion}</p>
            </div>

            {weatherData.hourlyForecast.some((hour) => hour.temperatureC < 18) ? (
              <div className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-sky-950" role="alert">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-sky-700">
                  <Snowflake className="h-4 w-4" /> Alerta de frio
                </p>
                <p className="mt-1 font-semibold">{weatherData.insight.coldRisk}</p>
              </div>
            ) : null}

            <div className="rounded-xl bg-white/80 p-3">
              <p className="mb-2 text-xs uppercase text-nro-blue">Proximas horas</p>
              <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                {weatherData.hourlyForecast.slice(0, 8).map((hour) => (
                  <div key={hour.timestamp} className="rounded-lg border border-nro-blue/10 p-2 text-xs">
                    <p className="font-semibold text-nro-navy">
                      {new Date(hour.timestamp).toLocaleString("pt-BR", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </p>
                    <p>Temp: {hour.temperatureC.toFixed(1)}°C | Chuva: {hour.precipitationMm.toFixed(1)} mm</p>
                    {hour.temperatureC < 18 ? (
                      <p className="mt-1 font-semibold text-sky-700">
                        {hour.temperatureC < 10 ? "Frio intenso" : hour.temperatureC < 15 ? "Alerta de frio" : "Temperatura baixa"}
                      </p>
                    ) : null}
                    <p>
                      Chance: {hour.rainProbabilityPct}% | Umidade: {hour.humidity}% | Vento: {" "}
                      {hour.windKmh.toFixed(1)} km/h
                    </p>
                    {typeof hour.windGustKmh === "number" ? (
                      <p>
                        Rajada: {hour.windGustKmh.toFixed(1)} km/h | Radiacao: {" "}
                        {(hour.shortwaveRadiationWm2 ?? 0).toFixed(1)} W/m2
                      </p>
                    ) : null}
                    {hour.airQuality ? (
                      <p>
                        AQI US: {hour.airQuality.usAqi ?? "-"} | PM10: {hour.airQuality.pm10UgM3 ?? "-"} ug/m3
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-nro-blue">Clique em qualquer ponto do mapa para buscar clima em tempo real e previsao.</p>
        )}
      </aside>
    </div>
  );
}

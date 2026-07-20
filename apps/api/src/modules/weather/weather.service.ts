import type { WeatherCurrent, WeatherForecastHour, WeatherPointResponse } from "@nro-weather/shared";
import { pool } from "../../db/pool";
import { buildRoadInsight } from "../insights/insight.service";
import { estimateRainProbabilityPct, normalizeRainProbabilityPct } from "./rain-probability";
import { fetchWeatherWithRealtimeAgent } from "./weather-agent.service";
import {
  fetchOpenMeteoAirQualitySupplement,
  fetchOpenMeteoWeatherSupplement,
  mergeHourlySupplements,
  toForecastHourKey
} from "./openmeteo-enrichment.service";
import { calculateDroughtFireRisk } from "./drought-fire-risk-calculator";
import type { ProviderWeatherData } from "./weather.types";

export interface ObservationHistoryRow {
  id: number;
  observedAt: string;
  temperatureC: number;
  humidity: number;
  precipitationMm: number;
  windKmh: number;
  visibilityKm: number;
  condition: string;
  riskLevel: string;
  insight: {
    summary?: string;
    [key: string]: unknown;
  };
  pointName: string | null;
  kmMarker: number | null;
  lat: number;
  lon: number;
}

function coerceNumber(value: unknown, fallback = 0): number {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : typeof value === "bigint"
          ? Number(value)
          : Number.NaN;

  return Number.isFinite(parsed) ? parsed : fallback;
}

function coerceOptionalNumber(value: unknown): number | undefined {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : typeof value === "bigint"
          ? Number(value)
          : Number.NaN;

  return Number.isFinite(parsed) ? Number(parsed) : undefined;
}

function normalizeForecastRows(
  rows: unknown,
  currentFallback: Pick<WeatherCurrent, "humidity" | "precipitationMm" | "condition">
): WeatherForecastHour[] {
  if (!Array.isArray(rows)) {
    return [];
  }

  const normalizedRows: WeatherForecastHour[] = [];

  for (const raw of rows) {
    if (!raw || typeof raw !== "object") {
      continue;
    }

    const item = raw as Record<string, unknown>;
    const timestamp = typeof item.timestamp === "string" ? item.timestamp : new Date().toISOString();
    const temperatureC = coerceNumber(item.temperatureC, 0);
    const precipitationMm = coerceNumber(item.precipitationMm, currentFallback.precipitationMm);
    const windKmh = coerceNumber(item.windKmh, 0);
    const humidity = coerceNumber(item.humidity, currentFallback.humidity);
    const windGustKmh = coerceOptionalNumber(item.windGustKmh);
    const shortwaveRadiationWm2 = coerceOptionalNumber(item.shortwaveRadiationWm2);
    const directRadiationWm2 = coerceOptionalNumber(item.directRadiationWm2);
    const diffuseRadiationWm2 = coerceOptionalNumber(item.diffuseRadiationWm2);
    const directNormalIrradianceWm2 = coerceOptionalNumber(item.directNormalIrradianceWm2);
    const vapourPressureDeficitKpa = coerceOptionalNumber(item.vapourPressureDeficitKpa);
    const evapotranspirationMm = coerceOptionalNumber(item.evapotranspirationMm);
    const et0FaoEvapotranspirationMm = coerceOptionalNumber(item.et0FaoEvapotranspirationMm);
    const soilTemperature0Cm = coerceOptionalNumber(item.soilTemperature0Cm);
    const soilTemperature6Cm = coerceOptionalNumber(item.soilTemperature6Cm);
    const soilTemperature18Cm = coerceOptionalNumber(item.soilTemperature18Cm);
    const soilTemperature54Cm = coerceOptionalNumber(item.soilTemperature54Cm);
    const soilMoisture0To1Cm = coerceOptionalNumber(item.soilMoisture0To1Cm);
    const soilMoisture1To3Cm = coerceOptionalNumber(item.soilMoisture1To3Cm);
    const soilMoisture3To9Cm = coerceOptionalNumber(item.soilMoisture3To9Cm);
    const soilMoisture9To27Cm = coerceOptionalNumber(item.soilMoisture9To27Cm);
    const soilMoisture27To81Cm = coerceOptionalNumber(item.soilMoisture27To81Cm);
    const soilMoisture0To7Cm = coerceOptionalNumber(item.soilMoisture0To7Cm);
    const soilMoisture7To28Cm = coerceOptionalNumber(item.soilMoisture7To28Cm);
    const soilMoisture28To100Cm = coerceOptionalNumber(item.soilMoisture28To100Cm);
    const soilMoisture100To255Cm = coerceOptionalNumber(item.soilMoisture100To255Cm);

    let airQuality: WeatherForecastHour["airQuality"] | undefined;
    if (item.airQuality && typeof item.airQuality === "object") {
      const normalized = item.airQuality as Record<string, unknown>;
      airQuality = {
        usAqi: coerceOptionalNumber(normalized.usAqi),
        europeanAqi: coerceOptionalNumber(normalized.europeanAqi),
        pm2_5UgM3: coerceOptionalNumber(normalized.pm2_5UgM3),
        pm10UgM3: coerceOptionalNumber(normalized.pm10UgM3),
        ozoneUgM3: coerceOptionalNumber(normalized.ozoneUgM3),
        nitrogenDioxideUgM3: coerceOptionalNumber(normalized.nitrogenDioxideUgM3),
        sulphurDioxideUgM3: coerceOptionalNumber(normalized.sulphurDioxideUgM3),
        carbonMonoxideUgM3: coerceOptionalNumber(normalized.carbonMonoxideUgM3),
        uvIndex: coerceOptionalNumber(normalized.uvIndex)
      };
    }

    const explicitProbability = item.rainProbabilityPct;
    const rainProbabilityPct = normalizeRainProbabilityPct(
      typeof explicitProbability === "number" || typeof explicitProbability === "string"
        ? Number(explicitProbability)
        : estimateRainProbabilityPct(precipitationMm, humidity, currentFallback.condition)
    );

    normalizedRows.push({
      timestamp,
      temperatureC,
      precipitationMm,
      rainProbabilityPct,
      windKmh,
      humidity,
      windGustKmh,
      shortwaveRadiationWm2,
      directRadiationWm2,
      diffuseRadiationWm2,
      directNormalIrradianceWm2,
      vapourPressureDeficitKpa,
      evapotranspirationMm,
      et0FaoEvapotranspirationMm,
      soilTemperature0Cm,
      soilTemperature6Cm,
      soilTemperature18Cm,
      soilTemperature54Cm,
      soilMoisture0To1Cm,
      soilMoisture1To3Cm,
      soilMoisture3To9Cm,
      soilMoisture9To27Cm,
      soilMoisture27To81Cm,
      soilMoisture0To7Cm,
      soilMoisture7To28Cm,
      soilMoisture28To100Cm,
      soilMoisture100To255Cm,
      airQuality
    });
  }

  return normalizedRows.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

function mergeNumberPreferringExisting(
  currentValue: number | undefined,
  fallbackValue: number | undefined
): number | undefined {
  if (typeof currentValue === "number" && Number.isFinite(currentValue)) {
    return currentValue;
  }
  if (typeof fallbackValue === "number" && Number.isFinite(fallbackValue)) {
    return fallbackValue;
  }
  return undefined;
}

async function enrichWithOpenMeteoSupplements(
  lat: number,
  lon: number,
  weather: ProviderWeatherData
): Promise<ProviderWeatherData> {
  const forecastHours = Math.max(12, weather.forecast.length);

  try {
    const [weatherSupplement, airQualityByHour] = await Promise.all([
      fetchOpenMeteoWeatherSupplement(lat, lon, forecastHours),
      fetchOpenMeteoAirQualitySupplement(lat, lon, forecastHours)
    ]);

    const currentHourKey = toForecastHourKey(weather.current.observedAt);
    const currentHourlySupplement =
      weatherSupplement.byHour.get(currentHourKey) ??
      weatherSupplement.byHour.get(toForecastHourKey(weather.forecast[0]?.timestamp ?? weather.current.observedAt)) ??
      weatherSupplement.current;
    const currentAirQuality = airQualityByHour.get(currentHourKey);

    const enrichedForecast = weather.forecast.map((hour) => {
      const hourKey = toForecastHourKey(hour.timestamp);
      const supplement = mergeHourlySupplements(hourKey, weatherSupplement.byHour, airQualityByHour);
      const weatherSupplementSnapshot = supplement.weather;

      return {
        ...hour,
        windGustKmh: mergeNumberPreferringExisting(hour.windGustKmh, weatherSupplementSnapshot?.windGustKmh),
        shortwaveRadiationWm2: mergeNumberPreferringExisting(
          hour.shortwaveRadiationWm2,
          weatherSupplementSnapshot?.shortwaveRadiationWm2
        ),
        directRadiationWm2: mergeNumberPreferringExisting(
          hour.directRadiationWm2,
          weatherSupplementSnapshot?.directRadiationWm2
        ),
        diffuseRadiationWm2: mergeNumberPreferringExisting(
          hour.diffuseRadiationWm2,
          weatherSupplementSnapshot?.diffuseRadiationWm2
        ),
        directNormalIrradianceWm2: mergeNumberPreferringExisting(
          hour.directNormalIrradianceWm2,
          weatherSupplementSnapshot?.directNormalIrradianceWm2
        ),
        vapourPressureDeficitKpa: mergeNumberPreferringExisting(
          hour.vapourPressureDeficitKpa,
          weatherSupplementSnapshot?.vapourPressureDeficitKpa
        ),
        evapotranspirationMm: mergeNumberPreferringExisting(
          hour.evapotranspirationMm,
          weatherSupplementSnapshot?.evapotranspirationMm
        ),
        et0FaoEvapotranspirationMm: mergeNumberPreferringExisting(
          hour.et0FaoEvapotranspirationMm,
          weatherSupplementSnapshot?.et0FaoEvapotranspirationMm
        ),
        soilTemperature0Cm: mergeNumberPreferringExisting(
          hour.soilTemperature0Cm,
          weatherSupplementSnapshot?.soilTemperature0Cm
        ),
        soilTemperature6Cm: mergeNumberPreferringExisting(
          hour.soilTemperature6Cm,
          weatherSupplementSnapshot?.soilTemperature6Cm
        ),
        soilTemperature18Cm: mergeNumberPreferringExisting(
          hour.soilTemperature18Cm,
          weatherSupplementSnapshot?.soilTemperature18Cm
        ),
        soilTemperature54Cm: mergeNumberPreferringExisting(
          hour.soilTemperature54Cm,
          weatherSupplementSnapshot?.soilTemperature54Cm
        ),
        soilMoisture0To1Cm: mergeNumberPreferringExisting(
          hour.soilMoisture0To1Cm,
          weatherSupplementSnapshot?.soilMoisture0To1Cm
        ),
        soilMoisture1To3Cm: mergeNumberPreferringExisting(
          hour.soilMoisture1To3Cm,
          weatherSupplementSnapshot?.soilMoisture1To3Cm
        ),
        soilMoisture3To9Cm: mergeNumberPreferringExisting(
          hour.soilMoisture3To9Cm,
          weatherSupplementSnapshot?.soilMoisture3To9Cm
        ),
        soilMoisture9To27Cm: mergeNumberPreferringExisting(
          hour.soilMoisture9To27Cm,
          weatherSupplementSnapshot?.soilMoisture9To27Cm
        ),
        soilMoisture27To81Cm: mergeNumberPreferringExisting(
          hour.soilMoisture27To81Cm,
          weatherSupplementSnapshot?.soilMoisture27To81Cm
        ),
        airQuality: hour.airQuality ?? supplement.airQuality
      };
    });

    return {
      ...weather,
      current: {
        ...weather.current,
        windGustKmh: mergeNumberPreferringExisting(weather.current.windGustKmh, currentHourlySupplement?.windGustKmh),
        shortwaveRadiationWm2: mergeNumberPreferringExisting(
          weather.current.shortwaveRadiationWm2,
          currentHourlySupplement?.shortwaveRadiationWm2
        ),
        directRadiationWm2: mergeNumberPreferringExisting(
          weather.current.directRadiationWm2,
          currentHourlySupplement?.directRadiationWm2
        ),
        diffuseRadiationWm2: mergeNumberPreferringExisting(
          weather.current.diffuseRadiationWm2,
          currentHourlySupplement?.diffuseRadiationWm2
        ),
        directNormalIrradianceWm2: mergeNumberPreferringExisting(
          weather.current.directNormalIrradianceWm2,
          currentHourlySupplement?.directNormalIrradianceWm2
        ),
        vapourPressureDeficitKpa: mergeNumberPreferringExisting(
          weather.current.vapourPressureDeficitKpa,
          currentHourlySupplement?.vapourPressureDeficitKpa
        ),
        evapotranspirationMm: mergeNumberPreferringExisting(
          weather.current.evapotranspirationMm,
          currentHourlySupplement?.evapotranspirationMm
        ),
        et0FaoEvapotranspirationMm: mergeNumberPreferringExisting(
          weather.current.et0FaoEvapotranspirationMm,
          currentHourlySupplement?.et0FaoEvapotranspirationMm
        ),
        soilTemperature0Cm: mergeNumberPreferringExisting(
          weather.current.soilTemperature0Cm,
          currentHourlySupplement?.soilTemperature0Cm
        ),
        soilTemperature6Cm: mergeNumberPreferringExisting(
          weather.current.soilTemperature6Cm,
          currentHourlySupplement?.soilTemperature6Cm
        ),
        soilTemperature18Cm: mergeNumberPreferringExisting(
          weather.current.soilTemperature18Cm,
          currentHourlySupplement?.soilTemperature18Cm
        ),
        soilTemperature54Cm: mergeNumberPreferringExisting(
          weather.current.soilTemperature54Cm,
          currentHourlySupplement?.soilTemperature54Cm
        ),
        soilMoisture0To1Cm: mergeNumberPreferringExisting(
          weather.current.soilMoisture0To1Cm,
          currentHourlySupplement?.soilMoisture0To1Cm
        ),
        soilMoisture1To3Cm: mergeNumberPreferringExisting(
          weather.current.soilMoisture1To3Cm,
          currentHourlySupplement?.soilMoisture1To3Cm
        ),
        soilMoisture3To9Cm: mergeNumberPreferringExisting(
          weather.current.soilMoisture3To9Cm,
          currentHourlySupplement?.soilMoisture3To9Cm
        ),
        soilMoisture9To27Cm: mergeNumberPreferringExisting(
          weather.current.soilMoisture9To27Cm,
          currentHourlySupplement?.soilMoisture9To27Cm
        ),
        soilMoisture27To81Cm: mergeNumberPreferringExisting(
          weather.current.soilMoisture27To81Cm,
          currentHourlySupplement?.soilMoisture27To81Cm
        ),
        airQuality: weather.current.airQuality ?? currentAirQuality
      },
      forecast: enrichedForecast
    };
  } catch {
    return weather;
  }
}

export async function findNearestRoadPoint(lat: number, lon: number) {
  const result = await pool.query<{
    id: string;
    name: string;
    kmMarker: number;
    distanceMeters: number;
  }>(
    `SELECT
       id,
       name,
       km_marker AS "kmMarker",
       ST_Distance(
         location::geography,
         ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
       ) AS "distanceMeters"
     FROM road_points
     ORDER BY location <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)
     LIMIT 1`,
    [lon, lat]
  );

  return result.rows[0] ?? null;
}

async function getRoadPointById(roadPointId: string) {
  const result = await pool.query<{
    id: string;
    name: string;
    kmMarker: number;
  }>(
    `SELECT
      id,
      name,
      km_marker::double precision AS "kmMarker"
    FROM road_points
    WHERE id = $1
    LIMIT 1`,
    [roadPointId]
  );

  return result.rows[0] ?? null;
}

export async function getCachedWeatherByLocation(lat: number, lon: number): Promise<WeatherPointResponse | null> {
  const result = await pool.query<{
    source: string;
    observedAt: string;
    temperatureC: number;
    humidity: number;
    precipitationMm: number;
    rainProbabilityPct: number | null;
    windKmh: number;
    visibilityKm: number;
    condition: string;
    hourlyForecast: unknown;
    insight: unknown;
  }>(
    `SELECT
      source,
      observed_at AS "observedAt",
      temperature_c AS "temperatureC",
      humidity,
      precipitation_mm AS "precipitationMm",
      rain_probability_pct AS "rainProbabilityPct",
      wind_kmh AS "windKmh",
      visibility_km AS "visibilityKm",
      condition,
      hourly_forecast AS "hourlyForecast",
      insight
    FROM weather_observations
    WHERE ST_DWithin(
      location::geography,
      ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
      50000
    )
    ORDER BY observed_at DESC
    LIMIT 1`,
    [lon, lat]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const currentHumidity = Number(row.humidity);
  const currentPrecipitationMm = Number(row.precipitationMm);
  const normalizedHourlyForecast = normalizeForecastRows(row.hourlyForecast, {
    humidity: currentHumidity,
    precipitationMm: currentPrecipitationMm,
    condition: row.condition
  });
  const fallbackCurrentRainProbabilityPct = estimateRainProbabilityPct(
    currentPrecipitationMm,
    currentHumidity,
    row.condition
  );
  const storedRainProbability = coerceOptionalNumber(row.rainProbabilityPct);
  const currentRainProbabilityPct =
    (typeof storedRainProbability === "number" ? normalizeRainProbabilityPct(storedRainProbability) : null) ??
    normalizedHourlyForecast[0]?.rainProbabilityPct ??
    normalizeRainProbabilityPct(fallbackCurrentRainProbabilityPct);
  const currentFromForecast = normalizedHourlyForecast[0];

  return {
    lat,
    lon,
    source: `${row.source} (cache)`,
    current: {
      temperatureC: Number(row.temperatureC),
      humidity: currentHumidity,
      precipitationMm: currentPrecipitationMm,
      rainProbabilityPct: currentRainProbabilityPct,
      windKmh: Number(row.windKmh),
      windGustKmh: currentFromForecast?.windGustKmh,
      visibilityKm: Number(row.visibilityKm),
      shortwaveRadiationWm2: currentFromForecast?.shortwaveRadiationWm2,
      directRadiationWm2: currentFromForecast?.directRadiationWm2,
      diffuseRadiationWm2: currentFromForecast?.diffuseRadiationWm2,
      directNormalIrradianceWm2: currentFromForecast?.directNormalIrradianceWm2,
      vapourPressureDeficitKpa: currentFromForecast?.vapourPressureDeficitKpa,
      evapotranspirationMm: currentFromForecast?.evapotranspirationMm,
      et0FaoEvapotranspirationMm: currentFromForecast?.et0FaoEvapotranspirationMm,
      soilTemperature0Cm: currentFromForecast?.soilTemperature0Cm,
      soilTemperature6Cm: currentFromForecast?.soilTemperature6Cm,
      soilTemperature18Cm: currentFromForecast?.soilTemperature18Cm,
      soilTemperature54Cm: currentFromForecast?.soilTemperature54Cm,
      soilMoisture0To1Cm: currentFromForecast?.soilMoisture0To1Cm,
      soilMoisture1To3Cm: currentFromForecast?.soilMoisture1To3Cm,
      soilMoisture3To9Cm: currentFromForecast?.soilMoisture3To9Cm,
      soilMoisture9To27Cm: currentFromForecast?.soilMoisture9To27Cm,
      soilMoisture27To81Cm: currentFromForecast?.soilMoisture27To81Cm,
      soilMoisture0To7Cm: currentFromForecast?.soilMoisture0To7Cm,
      soilMoisture7To28Cm: currentFromForecast?.soilMoisture7To28Cm,
      soilMoisture28To100Cm: currentFromForecast?.soilMoisture28To100Cm,
      soilMoisture100To255Cm: currentFromForecast?.soilMoisture100To255Cm,
      airQuality: currentFromForecast?.airQuality,
      condition: row.condition,
      observedAt: row.observedAt
    },
    hourlyForecast: normalizedHourlyForecast,
    insight: row.insight as WeatherPointResponse["insight"]
  };
}

async function createWeatherSnapshotInternal(
  lat: number,
  lon: number,
  forcedRoadPointId?: string
): Promise<WeatherPointResponse> {
  const agentResult = await fetchWeatherWithRealtimeAgent(lat, lon);
  let weather = agentResult.weather;

  const normalizedForecast = normalizeForecastRows(weather.forecast, {
    humidity: weather.current.humidity,
    precipitationMm: weather.current.precipitationMm,
    condition: weather.current.condition
  });

  const normalizedCurrentRainProbabilityPct = normalizeRainProbabilityPct(
    weather.current.rainProbabilityPct ??
      normalizedForecast[0]?.rainProbabilityPct ??
      estimateRainProbabilityPct(weather.current.precipitationMm, weather.current.humidity, weather.current.condition)
  );

  weather = {
    ...weather,
    current: {
      ...weather.current,
      rainProbabilityPct: normalizedCurrentRainProbabilityPct
    },
    forecast: normalizedForecast
  };

  if (!weather.forecast.length) {
    weather = {
      ...weather,
      forecast: [
        {
          timestamp: new Date().toISOString(),
          temperatureC: weather.current.temperatureC,
          precipitationMm: weather.current.precipitationMm,
          rainProbabilityPct: weather.current.rainProbabilityPct,
          windKmh: weather.current.windKmh,
          humidity: weather.current.humidity,
          windGustKmh: weather.current.windGustKmh,
          shortwaveRadiationWm2: weather.current.shortwaveRadiationWm2,
          directRadiationWm2: weather.current.directRadiationWm2,
          diffuseRadiationWm2: weather.current.diffuseRadiationWm2,
          directNormalIrradianceWm2: weather.current.directNormalIrradianceWm2,
          vapourPressureDeficitKpa: weather.current.vapourPressureDeficitKpa,
          evapotranspirationMm: weather.current.evapotranspirationMm,
          et0FaoEvapotranspirationMm: weather.current.et0FaoEvapotranspirationMm,
          soilTemperature0Cm: weather.current.soilTemperature0Cm,
          soilTemperature6Cm: weather.current.soilTemperature6Cm,
          soilTemperature18Cm: weather.current.soilTemperature18Cm,
          soilTemperature54Cm: weather.current.soilTemperature54Cm,
          soilMoisture0To1Cm: weather.current.soilMoisture0To1Cm,
          soilMoisture1To3Cm: weather.current.soilMoisture1To3Cm,
          soilMoisture3To9Cm: weather.current.soilMoisture3To9Cm,
          soilMoisture9To27Cm: weather.current.soilMoisture9To27Cm,
          soilMoisture27To81Cm: weather.current.soilMoisture27To81Cm,
          soilMoisture0To7Cm: weather.current.soilMoisture0To7Cm,
          soilMoisture7To28Cm: weather.current.soilMoisture7To28Cm,
          soilMoisture28To100Cm: weather.current.soilMoisture28To100Cm,
          soilMoisture100To255Cm: weather.current.soilMoisture100To255Cm,
          airQuality: weather.current.airQuality
        }
      ]
    };
  }

  weather = await enrichWithOpenMeteoSupplements(lat, lon, weather);

  const { insight, alerts } = await buildRoadInsight(weather.current, weather.forecast);
  const environmentalRisk = calculateDroughtFireRisk({
    ...weather.current,
    precipitationLast7DaysMm: weather.current.precipitationMm,
    daysWithoutRain: weather.current.precipitationMm >= 0.5 ? 0 : 1
  });
  const nearestPoint = forcedRoadPointId
    ? await getRoadPointById(forcedRoadPointId)
    : await findNearestRoadPoint(lat, lon);

  const saveResult = await pool.query<{ id: number }>(
    `INSERT INTO weather_observations (
      road_point_id,
      location,
      source,
      observed_at,
      temperature_c,
      humidity,
      precipitation_mm,
      rain_probability_pct,
      drought_index,
      fire_risk_index,
      wind_kmh,
      visibility_km,
      condition,
      hourly_forecast,
      environmental_risk,
      insight,
      risk_level
    ) VALUES (
      $1,
      ST_SetSRID(ST_MakePoint($2, $3), 4326),
      $4,
      $5,
      $6,
      $7,
      $8,
      $9,
      $10,
      $11,
      $12,
      $13,
      $14,
      $15::jsonb,
      $16::jsonb,
      $17::jsonb,
      $18
    )
    RETURNING id`,
    [
      nearestPoint?.id ?? null,
      lon,
      lat,
      weather.source,
      weather.current.observedAt,
      weather.current.temperatureC,
      weather.current.humidity,
      weather.current.precipitationMm,
      weather.current.rainProbabilityPct,
      environmentalRisk.droughtIndex,
      environmentalRisk.fireRiskIndex,
      weather.current.windKmh,
      weather.current.visibilityKm,
      weather.current.condition,
      JSON.stringify(weather.forecast),
      JSON.stringify(environmentalRisk),
      JSON.stringify(insight),
      insight.riskLevel
    ]
  );

  if (alerts.length > 0) {
    const observationId = saveResult.rows[0].id;
    const values: unknown[] = [];
    const placeholders = alerts
      .map((alert, index) => {
        const baseIndex = index * 5;
        values.push(observationId, nearestPoint?.id ?? null, alert.type, alert.level, alert.message);
        return `($${baseIndex + 1}, $${baseIndex + 2}, $${baseIndex + 3}, $${baseIndex + 4}, $${baseIndex + 5})`;
      })
      .join(", ");

    await pool.query(
      `INSERT INTO weather_alerts (observation_id, road_point_id, alert_type, risk_level, message)
       VALUES ${placeholders}`,
      values
    );
  }

  return {
    lat,
    lon,
    source: weather.source,
    current: weather.current,
    hourlyForecast: weather.forecast,
    insight,
    agent: {
      name: "AgroClima Brasil Realtime Agent",
      mode: "REALTIME_MULTI_SOURCE",
      checkedAt: new Date().toISOString(),
      selectedProvider: weather.source,
      attempts: agentResult.attempts
    }
  };
}

export async function createWeatherSnapshot(lat: number, lon: number): Promise<WeatherPointResponse> {
  return createWeatherSnapshotInternal(lat, lon);
}

export async function createWeatherSnapshotForRoadPoint(
  roadPointId: string,
  lat: number,
  lon: number
): Promise<WeatherPointResponse> {
  return createWeatherSnapshotInternal(lat, lon, roadPointId);
}

export async function getObservationHistory(params: {
  startDate?: string;
  endDate?: string;
  eventType?: string;
  segmentId?: string;
}): Promise<ObservationHistoryRow[]> {
  const values: unknown[] = [];
  const conditions: string[] = [];

  if (params.startDate) {
    values.push(params.startDate);
    conditions.push(`w.observed_at >= $${values.length}::date`);
  }

  if (params.endDate) {
    values.push(params.endDate);
    conditions.push(`w.observed_at < ($${values.length}::date + INTERVAL '1 day')`);
  }

  if (params.segmentId) {
    values.push(params.segmentId);
    conditions.push(`rp.segment_id = $${values.length}`);
  }

  if (params.eventType) {
    values.push(params.eventType.toUpperCase());
    conditions.push(`EXISTS (
      SELECT 1
      FROM weather_alerts wa
      WHERE wa.observation_id = w.id
      AND wa.alert_type = $${values.length}
    )`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const result = await pool.query<ObservationHistoryRow>(
    `SELECT
      w.id,
      w.observed_at AS "observedAt",
      w.temperature_c::double precision AS "temperatureC",
      w.humidity,
      w.precipitation_mm::double precision AS "precipitationMm",
      w.wind_kmh::double precision AS "windKmh",
      w.visibility_km::double precision AS "visibilityKm",
      w.condition,
      w.risk_level AS "riskLevel",
      w.insight,
      rp.name AS "pointName",
      rp.km_marker::double precision AS "kmMarker",
      ST_Y(w.location) AS lat,
      ST_X(w.location) AS lon
    FROM weather_observations w
    LEFT JOIN road_points rp ON rp.id = w.road_point_id
    ${whereClause}
    ORDER BY w.observed_at DESC
    LIMIT 1000`,
    values
  );

  return result.rows;
}

export async function syncWeatherForAllRoadPoints() {
  const pointsResult = await pool.query<{ id: string; lat: number; lon: number }>(
    `SELECT id, ST_Y(location) AS lat, ST_X(location) AS lon FROM road_points`
  );

  let success = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const point of pointsResult.rows) {
    try {
      await createWeatherSnapshotForRoadPoint(point.id, point.lat, point.lon);
      success += 1;
    } catch (error) {
      failed += 1;
      errors.push(`point:${point.id} => ${(error as Error).message}`);
    }
  }

  return {
    total: pointsResult.rows.length,
    success,
    failed,
    errors
  };
}

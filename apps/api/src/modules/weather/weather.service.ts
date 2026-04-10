import type { WeatherCurrent, WeatherForecastHour, WeatherPointResponse } from "@nro-weather/shared";
import { pool } from "../../db/pool";
import { buildRoadInsight } from "../insights/insight.service";
import { estimateRainProbabilityPct, normalizeRainProbabilityPct } from "./rain-probability";
import { fetchWeatherWithRealtimeAgent } from "./weather-agent.service";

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

function normalizeForecastRows(
  rows: unknown,
  currentFallback: Pick<WeatherCurrent, "humidity" | "precipitationMm" | "condition">
): WeatherForecastHour[] {
  if (!Array.isArray(rows)) {
    return [];
  }

  return rows
    .map((raw, index) => {
      if (!raw || typeof raw !== "object") {
        return null;
      }

      const item = raw as Record<string, unknown>;
      const timestamp = typeof item.timestamp === "string" ? item.timestamp : new Date().toISOString();
      const temperatureC = coerceNumber(item.temperatureC, 0);
      const precipitationMm = coerceNumber(item.precipitationMm, currentFallback.precipitationMm);
      const windKmh = coerceNumber(item.windKmh, 0);
      const humidity = coerceNumber(item.humidity, currentFallback.humidity);

      const explicitProbability = item.rainProbabilityPct;
      const rainProbabilityPct = normalizeRainProbabilityPct(
        typeof explicitProbability === "number" || typeof explicitProbability === "string"
          ? Number(explicitProbability)
          : estimateRainProbabilityPct(precipitationMm, humidity, currentFallback.condition)
      );

      return {
        timestamp,
        temperatureC,
        precipitationMm,
        rainProbabilityPct,
        windKmh,
        humidity
      };
    })
    .filter((item): item is WeatherForecastHour => Boolean(item))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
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
  const currentRainProbabilityPct =
    normalizedHourlyForecast[0]?.rainProbabilityPct ?? normalizeRainProbabilityPct(fallbackCurrentRainProbabilityPct);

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
      visibilityKm: Number(row.visibilityKm),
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
          humidity: weather.current.humidity
        }
      ]
    };
  }

  const { insight, alerts } = await buildRoadInsight(weather.current, weather.forecast);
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
      wind_kmh,
      visibility_km,
      condition,
      hourly_forecast,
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
      $12::jsonb,
      $13::jsonb,
      $14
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
      weather.current.windKmh,
      weather.current.visibilityKm,
      weather.current.condition,
      JSON.stringify(weather.forecast),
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
      name: "NRO Realtime Weather Agent",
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
    conditions.push(`w.observed_at >= $${values.length}`);
  }

  if (params.endDate) {
    values.push(params.endDate);
    conditions.push(`w.observed_at <= $${values.length}`);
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
      w.temperature_c AS "temperatureC",
      w.humidity,
      w.precipitation_mm AS "precipitationMm",
      w.wind_kmh AS "windKmh",
      w.visibility_km AS "visibilityKm",
      w.condition,
      w.risk_level AS "riskLevel",
      w.insight,
      rp.name AS "pointName",
      rp.km_marker AS "kmMarker",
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

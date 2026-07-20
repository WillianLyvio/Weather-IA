import {
  CriticalPoint,
  DashboardKpi,
  DroughtFireRiskLocation,
  HighwayCode,
  OperationalRealtimePoint,
  RainChartItem,
  RoadPointType
} from "@nro-weather/shared";
import { pool } from "../../db/pool";
import { estimateRainProbabilityPct, normalizeRainProbabilityPct } from "../weather/rain-probability";
import { getDroughtFireRiskLocations } from "../weather/drought-fire-risk.service";
import { createWeatherSnapshotForRoadPoint } from "../weather/weather.service";

type OperationalPointMeta = {
  pointId: string;
  pointName: string;
  pointType: RoadPointType;
  highwayCode: HighwayCode;
  kmMarker: number;
  lat: number;
  lon: number;
};

type OperationalObservationRow = OperationalPointMeta & {
  source: string | null;
  observedAt: string | null;
  temperatureC: number | null;
  humidity: number | null;
  precipitationMm: number | null;
  windKmh: number | null;
  condition: string | null;
  riskLevel: string | null;
  hourlyForecast: unknown;
};

const OPERATIONAL_TYPES: RoadPointType[] = ["POLO_AGRO", "COOPERATIVA", "ARMAZEM", "TERMINAL"];

function pointTypeOrder(pointType: RoadPointType): number {
  if (pointType === "POLO_AGRO") {
    return 1;
  }
  if (pointType === "COOPERATIVA") {
    return 2;
  }
  if (pointType === "ARMAZEM") {
    return 3;
  }
  return 4;
}

function normalizePointType(value: string): RoadPointType {
  if (value === "POLO_AGRO" || value === "COOPERATIVA" || value === "ARMAZEM" || value === "TERMINAL") {
    return value;
  }
  return "POLO_AGRO";
}

function normalizeHighwayCode(value: string): HighwayCode {
  if (value === "NORTE") {
    return "NORTE";
  }
  if (value === "NORDESTE" || value === "SUDESTE" || value === "SUL") {
    return value;
  }
  return "CENTRO_OESTE";
}

function firstHourlyRainProbability(hourlyForecast: unknown): number | null {
  if (!Array.isArray(hourlyForecast) || !hourlyForecast.length) {
    return null;
  }

  const first = hourlyForecast[0];
  if (!first || typeof first !== "object") {
    return null;
  }

  const raw = (first as Record<string, unknown>).rainProbabilityPct;
  if (typeof raw === "number") {
    return raw;
  }
  if (typeof raw === "string") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

async function listOperationalPointMetadata(): Promise<OperationalPointMeta[]> {
  const result = await pool.query<{
    pointId: string;
    pointName: string;
    pointType: string;
    highwayCode: string;
    kmMarker: number;
    lat: number;
    lon: number;
  }>(
    `SELECT
      id AS "pointId",
      name AS "pointName",
      point_type AS "pointType",
      highway_code AS "highwayCode",
      km_marker::double precision AS "kmMarker",
      ST_Y(location) AS lat,
      ST_X(location) AS lon
    FROM road_points
    WHERE point_type = ANY($1::text[])
    ORDER BY km_marker ASC`,
    [OPERATIONAL_TYPES]
  );

  return result.rows.map((row) => ({
    pointId: row.pointId,
    pointName: row.pointName,
    pointType: normalizePointType(row.pointType),
    highwayCode: normalizeHighwayCode(row.highwayCode),
    kmMarker: row.kmMarker,
    lat: row.lat,
    lon: row.lon
  }));
}

async function listLatestOperationalObservations(pointIds: string[]): Promise<OperationalObservationRow[]> {
  if (!pointIds.length) {
    return [];
  }

  const result = await pool.query<OperationalObservationRow>(
    `SELECT DISTINCT ON (rp.id)
      rp.id AS "pointId",
      rp.name AS "pointName",
      rp.point_type AS "pointType",
      rp.highway_code AS "highwayCode",
      rp.km_marker::double precision AS "kmMarker",
      ST_Y(rp.location) AS lat,
      ST_X(rp.location) AS lon,
      w.source,
      w.observed_at AS "observedAt",
      w.temperature_c::double precision AS "temperatureC",
      w.humidity::integer AS humidity,
      w.precipitation_mm::double precision AS "precipitationMm",
      w.wind_kmh::double precision AS "windKmh",
      w.condition,
      w.risk_level AS "riskLevel",
      w.hourly_forecast AS "hourlyForecast"
    FROM road_points rp
    LEFT JOIN weather_observations w ON w.road_point_id = rp.id
    WHERE rp.id = ANY($1::uuid[])
    ORDER BY rp.id, w.observed_at DESC`,
    [pointIds]
  );

  return result.rows.map((row) => ({
    ...row,
    pointType: normalizePointType(row.pointType),
    highwayCode: normalizeHighwayCode(row.highwayCode)
  }));
}

async function getOperationalRealtimePoints(): Promise<OperationalRealtimePoint[]> {
  const pointMetadata = await listOperationalPointMetadata();
  if (!pointMetadata.length) {
    return [];
  }

  const pointIds = pointMetadata.map((point) => point.pointId);
  let latestRows = await listLatestOperationalObservations(pointIds);

  const withoutWeather = latestRows.filter((row) => !row.observedAt);
  if (withoutWeather.length > 0) {
    await Promise.all(
      withoutWeather.map(async (point) => {
        try {
          await createWeatherSnapshotForRoadPoint(point.pointId, point.lat, point.lon);
        } catch {
          // Mantem resiliencia: se falhar para um ponto, seguimos com os demais.
        }
      })
    );

    latestRows = await listLatestOperationalObservations(pointIds);
  }

  return latestRows
    .filter((row) => Boolean(row.observedAt))
    .map((row) => {
      const temperatureC = Number(row.temperatureC ?? 0);
      const humidity = Number(row.humidity ?? 0);
      const precipitationMm = Number(row.precipitationMm ?? 0);
      const rainProbabilityRaw = firstHourlyRainProbability(row.hourlyForecast);
      const rainProbabilityPct = normalizeRainProbabilityPct(
        rainProbabilityRaw ?? estimateRainProbabilityPct(precipitationMm, humidity, row.condition ?? undefined)
      );

      return {
        pointId: row.pointId,
        pointName: row.pointName,
        pointType: row.pointType,
        highwayCode: row.highwayCode,
        kmMarker: Number(row.kmMarker ?? 0),
        lat: Number(row.lat ?? 0),
        lon: Number(row.lon ?? 0),
        source: row.source ?? "Sem fonte",
        observedAt: row.observedAt ?? new Date().toISOString(),
        temperatureC,
        humidity,
        precipitationMm,
        rainProbabilityPct,
        windKmh: Number(row.windKmh ?? 0),
        condition: row.condition ?? "Sem condicao",
        riskLevel: (row.riskLevel as OperationalRealtimePoint["riskLevel"]) ?? "BAIXO"
      };
    })
    .sort((a, b) => {
      const typeDiff = pointTypeOrder(a.pointType) - pointTypeOrder(b.pointType);
      if (typeDiff !== 0) {
        return typeDiff;
      }
      return a.kmMarker - b.kmMarker;
    });
}

export async function getDashboardOverview(startDate?: string, endDate?: string): Promise<{
  kpis: DashboardKpi;
  rainSeries: RainChartItem[];
  criticalPoints: CriticalPoint[];
  operationalRealtimePoints: OperationalRealtimePoint[];
  droughtFireRisks: DroughtFireRiskLocation[];
}> {
  const values: unknown[] = [];
  const whereParts: string[] = [];

  if (startDate) {
    values.push(startDate);
    whereParts.push(`w.observed_at >= $${values.length}::date`);
  }

  if (endDate) {
    values.push(endDate);
    whereParts.push(`w.observed_at < ($${values.length}::date + INTERVAL '1 day')`);
  }

  const whereClause = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

  const [kpiResult, rainResult, criticalPointsResult, operationalRealtimePoints, droughtFireRiskResponse] =
    await Promise.all([
    pool.query<{
      totalAlerts: string;
      criticalAlerts: string;
      avgRainMm: string;
      riskPoints: string;
    }>(
      `SELECT
        COUNT(a.id)::text AS "totalAlerts",
        COUNT(a.id) FILTER (WHERE a.risk_level IN ('ALTO', 'CRITICO'))::text AS "criticalAlerts",
        COALESCE(AVG(w.precipitation_mm), 0)::text AS "avgRainMm",
        COUNT(DISTINCT w.road_point_id) FILTER (WHERE w.risk_level IN ('ALTO', 'CRITICO'))::text AS "riskPoints"
      FROM weather_observations w
      LEFT JOIN weather_alerts a ON a.observation_id = w.id
      ${whereClause}`,
      values
    ),
    pool.query<RainChartItem>(
      `SELECT
        TO_CHAR(DATE_TRUNC('day', w.observed_at), 'YYYY-MM-DD') AS date,
        ROUND(COALESCE(SUM(w.precipitation_mm), 0)::numeric, 2) AS "precipitationMm"
      FROM weather_observations w
      ${whereClause}
      GROUP BY DATE_TRUNC('day', w.observed_at)
      ORDER BY DATE_TRUNC('day', w.observed_at)`,
      values
    ),
    pool.query<CriticalPoint>(
      `WITH latest_by_point AS (
        SELECT DISTINCT ON (rp.id)
          rp.id AS "pointId",
          rp.name AS "pointName",
          rp.km_marker::double precision AS "kmMarker",
          ST_Y(rp.location) AS lat,
          ST_X(rp.location) AS lon,
          w.risk_level AS "riskLevel",
          w.observed_at AS "lastObservedAt",
          CASE
            WHEN w.risk_level = 'CRITICO' THEN 4
            WHEN w.risk_level = 'ALTO' THEN 3
            WHEN w.risk_level = 'MODERADO' THEN 2
            ELSE 1
          END AS "riskScore"
        FROM road_points rp
        JOIN weather_observations w ON w.road_point_id = rp.id
        ${whereClause}
        ORDER BY rp.id, w.observed_at DESC
      )
      SELECT
        "pointId",
        "pointName",
        "kmMarker",
        lat,
        lon,
        "riskLevel",
        "lastObservedAt"
      FROM latest_by_point
      ORDER BY "riskScore" DESC, "lastObservedAt" DESC, "kmMarker" ASC
      LIMIT 20`,
      values
    ),
    getOperationalRealtimePoints(),
    getDroughtFireRiskLocations(30, 10)
  ]);

  const kpiRow = kpiResult.rows[0];

  return {
    kpis: {
      totalAlerts: Number(kpiRow?.totalAlerts ?? 0),
      criticalAlerts: Number(kpiRow?.criticalAlerts ?? 0),
      avgRainMm: Number(Number(kpiRow?.avgRainMm ?? 0).toFixed(2)),
      riskPoints: Number(kpiRow?.riskPoints ?? 0)
    },
    rainSeries: rainResult.rows,
    criticalPoints: criticalPointsResult.rows,
    operationalRealtimePoints,
    droughtFireRisks: droughtFireRiskResponse.locations
  };
}

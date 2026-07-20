import type {
  DroughtFireRiskLocation,
  DroughtFireRisksResponse,
  FireRiskCorridorMapResponse,
  FireRiskCorridorSegment,
  FireRiskMapLevel
} from "@nro-weather/shared";
import { pool } from "../../db/pool";
import { calculateDroughtFireRisk } from "./drought-fire-risk-calculator";

type RiskObservationRow = {
  pointId: string;
  pointName: string;
  highwayCode: "NORTE" | "NORDESTE" | "CENTRO_OESTE" | "SUDESTE" | "SUL";
  kmMarker: number;
  lat: number;
  lon: number;
  source: string;
  observedAt: string;
  temperatureC: number;
  humidity: number;
  precipitationMm: number;
  rainProbabilityPct: number;
  windKmh: number;
  shortwaveRadiationWm2: number | null;
  vapourPressureDeficitKpa: number | null;
  evapotranspirationMm: number | null;
  et0FaoEvapotranspirationMm: number | null;
  soilMoisture0To1Cm: number | null;
  soilMoisture1To3Cm: number | null;
  soilMoisture3To9Cm: number | null;
  soilMoisture9To27Cm: number | null;
  soilMoisture27To81Cm: number | null;
  soilMoisture0To7Cm: number | null;
  soilMoisture7To28Cm: number | null;
  soilMoisture28To100Cm: number | null;
  soilMoisture100To255Cm: number | null;
  precipitationLast7DaysMm: number;
  lastRainAt: string | null;
};

type CorridorSegmentRow = {
  id: string;
  name: string;
  highwayCode: "NORTE" | "NORDESTE" | "CENTRO_OESTE" | "SUDESTE" | "SUL";
  kmStart: number;
  kmEnd: number;
  corridorGeometry: FireRiskCorridorSegment["corridorGeometry"];
  axisGeometry: FireRiskCorridorSegment["axisGeometry"];
};

type RoadPointSegmentRow = {
  pointId: string;
  segmentId: string | null;
};

const fireRiskLegend: Record<FireRiskMapLevel, { color: string; label: string }> = {
  BAIXO: { color: "#16A34A", label: "Verde - baixo risco" },
  MODERADO: { color: "#EAB308", label: "Amarelo - risco moderado" },
  ALTO: { color: "#F97316", label: "Laranja - alto risco" },
  EXTREMO: { color: "#DC2626", label: "Vermelho - risco extremo" }
};

function toNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

function daysBetween(from: string | null, to: string, fallback: number): number {
  if (!from) {
    return fallback;
  }

  const fromMs = new Date(from).getTime();
  const toMs = new Date(to).getTime();
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs < fromMs) {
    return fallback;
  }

  return Math.floor((toMs - fromMs) / (24 * 60 * 60 * 1000));
}

function isHighFireRisk(location: DroughtFireRiskLocation): boolean {
  return location.metrics.fireRiskLevel === "ALTO" || location.metrics.fireRiskLevel === "CRITICO";
}

function toFireRiskMapLevel(level: DroughtFireRiskLocation["metrics"]["fireRiskLevel"]): FireRiskMapLevel {
  if (level === "CRITICO") {
    return "EXTREMO";
  }
  return level;
}

function emptyRiskSegment(row: CorridorSegmentRow, bufferKm: number): FireRiskCorridorSegment {
  const riskLevel: FireRiskMapLevel = "BAIXO";
  const legend = fireRiskLegend[riskLevel];
  return {
    id: row.id,
    name: row.name,
    highwayCode: row.highwayCode,
    kmStart: roundNumber(row.kmStart, 3),
    kmEnd: roundNumber(row.kmEnd, 3),
    bufferKm,
    riskLevel,
    fireRiskIndex: 0,
    droughtIndex: 0,
    fillColor: legend.color,
    strokeColor: legend.color,
    corridorGeometry: row.corridorGeometry,
    axisGeometry: row.axisGeometry
  };
}

function roundNumber(value: number, digits = 2): number {
  return Number(value.toFixed(digits));
}

export async function getDroughtFireRiskLocations(
  lookbackDays = 30,
  limit = 30
): Promise<DroughtFireRisksResponse> {
  const safeLookbackDays = Math.max(1, Math.min(180, Math.trunc(lookbackDays)));
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));

  const result = await pool.query<RiskObservationRow>(
    `WITH latest AS (
      SELECT DISTINCT ON (rp.id)
        rp.id AS point_id,
        rp.name AS point_name,
        rp.highway_code,
        rp.km_marker,
        ST_Y(rp.location) AS lat,
        ST_X(rp.location) AS lon,
        w.id AS observation_id,
        w.source,
        w.observed_at,
        w.temperature_c,
        w.humidity,
        w.precipitation_mm,
        w.rain_probability_pct,
        w.wind_kmh,
        w.hourly_forecast
      FROM road_points rp
      INNER JOIN weather_observations w ON w.road_point_id = rp.id
      WHERE w.observed_at >= NOW() - ($1::integer * INTERVAL '1 day')
      ORDER BY rp.id, w.observed_at DESC
    )
    SELECT
      latest.point_id AS "pointId",
      latest.point_name AS "pointName",
      latest.highway_code AS "highwayCode",
      latest.km_marker::double precision AS "kmMarker",
      latest.lat::double precision AS lat,
      latest.lon::double precision AS lon,
      latest.source,
      latest.observed_at AS "observedAt",
      latest.temperature_c::double precision AS "temperatureC",
      latest.humidity::double precision AS humidity,
      latest.precipitation_mm::double precision AS "precipitationMm",
      COALESCE(
        latest.rain_probability_pct,
        NULLIF(latest.hourly_forecast->0->>'rainProbabilityPct', '')::numeric,
        0
      )::double precision AS "rainProbabilityPct",
      latest.wind_kmh::double precision AS "windKmh",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'shortwaveRadiationWm2', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'shortwaveRadiationWm2', '')::double precision
      ) AS "shortwaveRadiationWm2",
      NULLIF(latest.hourly_forecast->0->>'vapourPressureDeficitKpa', '')::double precision AS "vapourPressureDeficitKpa",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'evapotranspirationMm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'evapotranspirationMm', '')::double precision
      ) AS "evapotranspirationMm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'et0FaoEvapotranspirationMm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'et0FaoEvapotranspirationMm', '')::double precision
      ) AS "et0FaoEvapotranspirationMm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'soilMoisture0To1Cm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'soilMoisture0To1Cm', '')::double precision
      ) AS "soilMoisture0To1Cm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'soilMoisture1To3Cm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'soilMoisture1To3Cm', '')::double precision
      ) AS "soilMoisture1To3Cm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'soilMoisture3To9Cm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'soilMoisture3To9Cm', '')::double precision
      ) AS "soilMoisture3To9Cm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'soilMoisture9To27Cm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'soilMoisture9To27Cm', '')::double precision
      ) AS "soilMoisture9To27Cm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'soilMoisture27To81Cm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'soilMoisture27To81Cm', '')::double precision
      ) AS "soilMoisture27To81Cm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'soilMoisture0To7Cm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'soilMoisture0To7Cm', '')::double precision
      ) AS "soilMoisture0To7Cm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'soilMoisture7To28Cm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'soilMoisture7To28Cm', '')::double precision
      ) AS "soilMoisture7To28Cm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'soilMoisture28To100Cm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'soilMoisture28To100Cm', '')::double precision
      ) AS "soilMoisture28To100Cm",
      COALESCE(
        NULLIF(latest.hourly_forecast->0->>'soilMoisture100To255Cm', '')::double precision,
        NULLIF(environmental_context.hourly_forecast->0->>'soilMoisture100To255Cm', '')::double precision
      ) AS "soilMoisture100To255Cm",
      recent_rain.precipitation_last_7_days_mm AS "precipitationLast7DaysMm",
      last_rain.last_rain_at AS "lastRainAt"
    FROM latest
    LEFT JOIN LATERAL (
      SELECT w4.hourly_forecast
      FROM weather_observations w4
      WHERE w4.road_point_id = latest.point_id
        AND w4.observed_at <= latest.observed_at
        AND (
          (w4.hourly_forecast->0) ? 'soilMoisture0To1Cm'
          OR (w4.hourly_forecast->0) ? 'soilMoisture0To7Cm'
          OR (w4.hourly_forecast->0) ? 'vapourPressureDeficitKpa'
        )
      ORDER BY w4.observed_at DESC
      LIMIT 1
    ) environmental_context ON TRUE
    LEFT JOIN LATERAL (
      SELECT COALESCE(SUM(w2.precipitation_mm), 0)::double precision AS precipitation_last_7_days_mm
      FROM weather_observations w2
      WHERE w2.road_point_id = latest.point_id
        AND w2.observed_at > latest.observed_at - INTERVAL '7 days'
        AND w2.observed_at <= latest.observed_at
    ) recent_rain ON TRUE
    LEFT JOIN LATERAL (
      SELECT MAX(w3.observed_at)::text AS last_rain_at
      FROM weather_observations w3
      WHERE w3.road_point_id = latest.point_id
        AND w3.observed_at <= latest.observed_at
        AND w3.precipitation_mm >= 0.5
    ) last_rain ON TRUE`,
    [safeLookbackDays]
  );

  const allLocations = result.rows
    .map((row): DroughtFireRiskLocation => {
      const metrics = calculateDroughtFireRisk({
        temperatureC: toNumber(row.temperatureC),
        humidity: toNumber(row.humidity),
        precipitationMm: toNumber(row.precipitationMm),
        rainProbabilityPct: toNumber(row.rainProbabilityPct),
        windKmh: toNumber(row.windKmh),
        observedAt: row.observedAt,
        shortwaveRadiationWm2: row.shortwaveRadiationWm2,
        vapourPressureDeficitKpa: row.vapourPressureDeficitKpa,
        evapotranspirationMm: row.evapotranspirationMm,
        et0FaoEvapotranspirationMm: row.et0FaoEvapotranspirationMm,
        soilMoisture0To1Cm: row.soilMoisture0To1Cm,
        soilMoisture1To3Cm: row.soilMoisture1To3Cm,
        soilMoisture3To9Cm: row.soilMoisture3To9Cm,
        soilMoisture9To27Cm: row.soilMoisture9To27Cm,
        soilMoisture27To81Cm: row.soilMoisture27To81Cm,
        soilMoisture0To7Cm: row.soilMoisture0To7Cm,
        soilMoisture7To28Cm: row.soilMoisture7To28Cm,
        soilMoisture28To100Cm: row.soilMoisture28To100Cm,
        soilMoisture100To255Cm: row.soilMoisture100To255Cm,
        precipitationLast7DaysMm: toNumber(row.precipitationLast7DaysMm),
        daysWithoutRain: daysBetween(row.lastRainAt, row.observedAt, safeLookbackDays)
      });

      return {
        pointId: row.pointId,
        pointName: row.pointName,
        highwayCode: row.highwayCode,
        kmMarker: toNumber(row.kmMarker),
        lat: toNumber(row.lat),
        lon: toNumber(row.lon),
        source: row.source,
        metrics
      };
    })
    .sort((a, b) => {
      if (b.metrics.fireRiskIndex !== a.metrics.fireRiskIndex) {
        return b.metrics.fireRiskIndex - a.metrics.fireRiskIndex;
      }
      if (b.metrics.droughtIndex !== a.metrics.droughtIndex) {
        return b.metrics.droughtIndex - a.metrics.droughtIndex;
      }
      return a.kmMarker - b.kmMarker;
    });

  return {
    generatedAt: new Date().toISOString(),
    lookbackDays: safeLookbackDays,
    totalPoints: allLocations.length,
    highRiskPoints: allLocations.filter(isHighFireRisk).length,
    criticalRiskPoints: allLocations.filter((location) => location.metrics.fireRiskLevel === "CRITICO").length,
    locations: allLocations.slice(0, safeLimit)
  };
}

export async function getFireRiskCorridorMap(
  bufferKm = 120,
  lookbackDays = 30
): Promise<FireRiskCorridorMapResponse> {
  const safeBufferKm = Math.max(25, Math.min(300, bufferKm));
  const safeLookbackDays = Math.max(1, Math.min(180, Math.trunc(lookbackDays)));
  const bufferMeters = Math.round(safeBufferKm * 1000);

  const [segmentsResult, pointSegmentsResult, riskLocations] = await Promise.all([
    pool.query<CorridorSegmentRow>(
      `SELECT
        id,
        name,
        highway_code AS "highwayCode",
        km_start::double precision AS "kmStart",
        km_end::double precision AS "kmEnd",
        ST_AsGeoJSON(ST_Buffer(geom::geography, $1)::geometry)::jsonb AS "corridorGeometry",
        ST_AsGeoJSON(geom)::jsonb AS "axisGeometry"
      FROM road_segments
      ORDER BY highway_code ASC, km_start ASC, created_at ASC`,
      [bufferMeters]
    ),
    pool.query<RoadPointSegmentRow>(
      `SELECT
        id AS "pointId",
        segment_id AS "segmentId"
      FROM road_points`
    ),
    getDroughtFireRiskLocations(safeLookbackDays, 100)
  ]);

  const segmentByPoint = new Map(pointSegmentsResult.rows.map((row) => [row.pointId, row.segmentId]));
  const risksBySegment = new Map<string, DroughtFireRiskLocation[]>();

  for (const location of riskLocations.locations) {
    const segmentId = segmentByPoint.get(location.pointId);
    if (!segmentId) {
      continue;
    }

    const segmentRisks = risksBySegment.get(segmentId) ?? [];
    segmentRisks.push(location);
    risksBySegment.set(segmentId, segmentRisks);
  }

  const segments = segmentsResult.rows.map((row): FireRiskCorridorSegment => {
    const segmentRisks = risksBySegment.get(row.id) ?? [];
    if (!segmentRisks.length) {
      return emptyRiskSegment(row, safeBufferKm);
    }

    const dominantPoint = [...segmentRisks].sort((a, b) => {
      if (b.metrics.fireRiskIndex !== a.metrics.fireRiskIndex) {
        return b.metrics.fireRiskIndex - a.metrics.fireRiskIndex;
      }
      return b.metrics.droughtIndex - a.metrics.droughtIndex;
    })[0];
    const riskLevel = toFireRiskMapLevel(dominantPoint.metrics.fireRiskLevel);
    const legend = fireRiskLegend[riskLevel];

    return {
      id: row.id,
      name: row.name,
      highwayCode: row.highwayCode,
      kmStart: roundNumber(row.kmStart, 3),
      kmEnd: roundNumber(row.kmEnd, 3),
      bufferKm: safeBufferKm,
      riskLevel,
      fireRiskIndex: dominantPoint.metrics.fireRiskIndex,
      droughtIndex: dominantPoint.metrics.droughtIndex,
      fillColor: legend.color,
      strokeColor: legend.color,
      corridorGeometry: row.corridorGeometry,
      axisGeometry: row.axisGeometry,
      dominantPoint: {
        pointId: dominantPoint.pointId,
        pointName: dominantPoint.pointName,
        kmMarker: dominantPoint.kmMarker,
        fireRiskIndex: dominantPoint.metrics.fireRiskIndex,
        droughtIndex: dominantPoint.metrics.droughtIndex,
        daysWithoutRain: dominantPoint.metrics.daysWithoutRain,
        soilMoisturePct: dominantPoint.metrics.soilMoisturePct,
        observedAt: dominantPoint.metrics.observedAt,
        summary: dominantPoint.metrics.summary
      }
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    lookbackDays: safeLookbackDays,
    bufferKm: safeBufferKm,
    source: "Índice agroclimático com insumos Open-Meteo e referências públicas do INPE, Ibama e Cemaden.",
    segments,
    legend: (Object.keys(fireRiskLegend) as FireRiskMapLevel[]).map((riskLevel) => ({
      riskLevel,
      color: fireRiskLegend[riskLevel].color,
      label: fireRiskLegend[riskLevel].label
    })),
    references: [
      {
        name: "INPE - Programa Queimadas Dados Abertos",
        url: "https://data.inpe.br/queimadas/dados-abertos/",
        usage: "Referencia oficial para focos, eventos, area queimada e produtos de risco de fogo."
      },
      {
        name: "Ibama - Incendios florestais",
        url: "https://www.gov.br/ibama/pt-br/servicos/consultas/incendios-florestais",
        usage: "Referencia institucional para boletins e monitoramento de focos de queimadas."
      },
      {
        name: "Cemaden - MAP-Fire",
        url: "http://terrama.cemaden.gov.br/griif/mapfire/monitor/",
        usage: "Referencia de apoio para gestao de risco e impactos de queimadas e incendios florestais."
      }
    ]
  };
}

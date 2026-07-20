import type {
  ProviderComparisonDiff,
  ProviderConsensusMetrics,
  RoadSynopticResponse,
  SynopticRiskLevel,
  WeatherCurrent,
  WeatherProvidersComparisonResponse
} from "@nro-weather/shared";
import { pool } from "../../db/pool";
import { fetchWeatherComparisonFromInternetAgent } from "./weather-agent.service";

type ProviderSuccess = {
  provider: string;
  status: "ok";
  latencyMs: number;
  current: WeatherCurrent;
};

type NearestPointRow = {
  id: string;
  name: string;
  kmMarker: number;
  distanceMeters: number;
};

type SynopticSegmentRow = {
  id: string;
  name: string;
  highwayCode: "NORTE" | "NORDESTE" | "CENTRO_OESTE" | "SUDESTE" | "SUL";
  kmStart: number;
  kmEnd: number;
  geometry: unknown;
  source: string | null;
  observedAt: string | null;
  temperatureC: number | null;
  humidity: number | null;
  precipitationMm: number | null;
  windKmh: number | null;
  condition: string | null;
  riskLevel: string | null;
  distanceMeters: number | null;
};

const metricConfig = {
  temperatureC: { tolerance: 8, weight: 0.25 },
  humidity: { tolerance: 35, weight: 0.2 },
  precipitationMm: { tolerance: 15, weight: 0.2 },
  windKmh: { tolerance: 35, weight: 0.15 },
  rainProbabilityPct: { tolerance: 60, weight: 0.15 },
  visibilityKm: { tolerance: 8, weight: 0.05 }
} as const;

const synopticLegend: Record<SynopticRiskLevel, { color: string; label: string }> = {
  SEM_DADO: { color: "#94A3B8", label: "Sem dado recente no trecho" },
  BAIXO: { color: "#16A34A", label: "Baixo risco no trecho" },
  MODERADO: { color: "#EAB308", label: "Risco moderado no trecho" },
  ALTO: { color: "#F97316", label: "Alto risco no trecho" },
  CRITICO: { color: "#DC2626", label: "Risco critico no trecho" }
};

function round(value: number, digits = 2): number {
  return Number(value.toFixed(digits));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }

  return sorted[middle];
}

function buildConsensus(currents: WeatherCurrent[]): ProviderConsensusMetrics {
  return {
    temperatureC: round(median(currents.map((item) => item.temperatureC))),
    humidity: round(median(currents.map((item) => item.humidity))),
    precipitationMm: round(median(currents.map((item) => item.precipitationMm))),
    windKmh: round(median(currents.map((item) => item.windKmh))),
    rainProbabilityPct: round(median(currents.map((item) => item.rainProbabilityPct))),
    visibilityKm: round(median(currents.map((item) => item.visibilityKm)))
  };
}

function buildDiff(current: WeatherCurrent, consensus: ProviderConsensusMetrics): ProviderComparisonDiff {
  return {
    temperatureC: round(Math.abs(current.temperatureC - consensus.temperatureC)),
    humidity: round(Math.abs(current.humidity - consensus.humidity)),
    precipitationMm: round(Math.abs(current.precipitationMm - consensus.precipitationMm)),
    windKmh: round(Math.abs(current.windKmh - consensus.windKmh)),
    rainProbabilityPct: round(Math.abs(current.rainProbabilityPct - consensus.rainProbabilityPct)),
    visibilityKm: round(Math.abs(current.visibilityKm - consensus.visibilityKm))
  };
}

function calculateAccuracyPct(current: WeatherCurrent, consensus: ProviderConsensusMetrics): number {
  let weightedScore = 0;
  let totalWeight = 0;

  for (const [metric, config] of Object.entries(metricConfig) as Array<
    [keyof ProviderConsensusMetrics, { tolerance: number; weight: number }]
  >) {
    const diff = Math.abs(current[metric] - consensus[metric]);
    const metricScore = clamp(1 - diff / config.tolerance, 0, 1);
    weightedScore += metricScore * config.weight;
    totalWeight += config.weight;
  }

  if (!totalWeight) {
    return 0;
  }

  return Math.round((weightedScore / totalWeight) * 100);
}

async function getNearestRoadPoint(lat: number, lon: number): Promise<NearestPointRow | null> {
  const result = await pool.query<NearestPointRow>(
    `SELECT
      id,
      name,
      km_marker::double precision AS "kmMarker",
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

function normalizeCoordinatesList(value: unknown): number[][] {
  if (!Array.isArray(value)) {
    return [];
  }

  const coordinates: number[][] = [];
  for (const item of value) {
    if (!Array.isArray(item) || item.length < 2) {
      continue;
    }
    const lon = Number(item[0]);
    const lat = Number(item[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      continue;
    }
    coordinates.push([lon, lat]);
  }

  return coordinates;
}

function normalizeLineStringGeometry(value: unknown): { type: "LineString"; coordinates: number[][] } | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const geometry = value as { type?: unknown; coordinates?: unknown };
  if (geometry.type === "LineString") {
    const coordinates = normalizeCoordinatesList(geometry.coordinates);
    if (coordinates.length >= 2) {
      return { type: "LineString", coordinates };
    }
    return null;
  }

  if (geometry.type === "MultiLineString" && Array.isArray(geometry.coordinates)) {
    const mergedCoordinates: number[][] = [];
    for (const line of geometry.coordinates) {
      mergedCoordinates.push(...normalizeCoordinatesList(line));
    }
    if (mergedCoordinates.length >= 2) {
      return { type: "LineString", coordinates: mergedCoordinates };
    }
  }

  return null;
}

function riskFromPrecipitation(value: number): SynopticRiskLevel {
  if (value >= 20) {
    return "CRITICO";
  }
  if (value >= 12) {
    return "ALTO";
  }
  if (value >= 5) {
    return "MODERADO";
  }
  return "BAIXO";
}

function normalizeSynopticRisk(rawRiskLevel: string | null, precipitationMm: number | null): SynopticRiskLevel {
  if (rawRiskLevel === "BAIXO" || rawRiskLevel === "MODERADO" || rawRiskLevel === "ALTO" || rawRiskLevel === "CRITICO") {
    return rawRiskLevel;
  }

  if (typeof precipitationMm === "number" && Number.isFinite(precipitationMm)) {
    return riskFromPrecipitation(precipitationMm);
  }

  return "SEM_DADO";
}

export async function compareWeatherProvidersAtLocation(
  lat: number,
  lon: number
): Promise<WeatherProvidersComparisonResponse> {
  const agentResult = await fetchWeatherComparisonFromInternetAgent(lat, lon);

  const successful = agentResult.attempts.filter(
    (attempt): attempt is ProviderSuccess =>
      attempt.status === "ok" && Boolean(attempt.current)
  );
  if (!successful.length) {
    throw new Error("Nao foi possivel consultar os provedores de meteorologia no momento.");
  }

  const consensus = buildConsensus(successful.map((attempt) => attempt.current));
  const nearestRoadPoint = await getNearestRoadPoint(lat, lon);
  const includeNearestRoadPoint = nearestRoadPoint && nearestRoadPoint.distanceMeters <= 50000;

  const providersCompared = agentResult.attempts
    .map((attempt) => {
      if (attempt.status === "error" || !attempt.current) {
        return {
          provider: attempt.provider,
          status: "error" as const,
          latencyMs: attempt.latencyMs,
          accuracyPct: null,
          error: attempt.error ?? "Sem retorno da fonte na internet."
        };
      }

      return {
        provider: attempt.provider,
        status: attempt.status,
        latencyMs: attempt.latencyMs,
        accuracyPct: calculateAccuracyPct(attempt.current, consensus),
        current: attempt.current,
        diffFromConsensus: buildDiff(attempt.current, consensus)
      };
    })
    .sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "ok" ? -1 : 1;
      }

      const aScore = a.accuracyPct ?? -1;
      const bScore = b.accuracyPct ?? -1;
      if (aScore !== bScore) {
        return bScore - aScore;
      }

      return a.latencyMs - b.latencyMs;
    });

  return {
    generatedAt: new Date().toISOString(),
    agent: {
      name: "AgroClima Brasil Realtime Agent",
      mode: "REALTIME_MULTI_SOURCE",
      checkedAt: agentResult.checkedAt,
      internetDataOnly: true
    },
    location: {
      lat,
      lon,
      roadPointId: includeNearestRoadPoint ? nearestRoadPoint.id : undefined,
      roadPointName: includeNearestRoadPoint ? nearestRoadPoint.name : undefined,
      kmMarker: includeNearestRoadPoint ? nearestRoadPoint.kmMarker : undefined
    },
    consensus,
    providers: providersCompared
  };
}

export async function getRoadSynopticOverview(maxDistanceKm = 35): Promise<RoadSynopticResponse> {
  const safeDistanceMeters = clamp(maxDistanceKm, 5, 150) * 1000;

  const result = await pool.query<SynopticSegmentRow>(
    `SELECT
      rs.id,
      rs.name,
      rs.highway_code AS "highwayCode",
      rs.km_start::double precision AS "kmStart",
      rs.km_end::double precision AS "kmEnd",
      ST_AsGeoJSON(rs.geom)::jsonb AS geometry,
      obs.source,
      obs.observed_at AS "observedAt",
      obs.temperature_c::double precision AS "temperatureC",
      obs.humidity::integer AS humidity,
      obs.precipitation_mm::double precision AS "precipitationMm",
      obs.wind_kmh::double precision AS "windKmh",
      obs.condition,
      obs.risk_level AS "riskLevel",
      obs.distance_m AS "distanceMeters"
    FROM road_segments rs
    LEFT JOIN LATERAL (
      SELECT
        w.source,
        w.observed_at,
        w.temperature_c,
        w.humidity,
        w.precipitation_mm,
        w.wind_kmh,
        w.condition,
        w.risk_level,
        ST_Distance(w.location::geography, rs.geom::geography) AS distance_m
      FROM weather_observations w
      WHERE
        ST_DWithin(w.location::geography, rs.geom::geography, $1)
        AND w.observed_at >= NOW() - INTERVAL '12 hours'
      ORDER BY w.observed_at DESC, distance_m ASC
      LIMIT 1
    ) obs ON TRUE
    ORDER BY rs.highway_code ASC, rs.km_start ASC, rs.created_at ASC`,
    [safeDistanceMeters]
  );

  const segments = result.rows
    .map((row) => {
      const geometry = normalizeLineStringGeometry(row.geometry);
      if (!geometry) {
        return null;
      }

      const riskLevel = normalizeSynopticRisk(row.riskLevel, row.precipitationMm);
      const legendEntry = synopticLegend[riskLevel];

      return {
        id: row.id,
        name: row.name,
        highwayCode: row.highwayCode,
        kmStart: round(row.kmStart, 3),
        kmEnd: round(row.kmEnd, 3),
        strokeColor: legendEntry.color,
        riskLevel,
        geometry,
        weather:
          row.observedAt && row.source
            ? {
                source: row.source,
                observedAt: row.observedAt,
                temperatureC: round(Number(row.temperatureC ?? 0)),
                humidity: round(Number(row.humidity ?? 0)),
                precipitationMm: round(Number(row.precipitationMm ?? 0)),
                windKmh: round(Number(row.windKmh ?? 0)),
                condition: row.condition ?? "Sem condicao",
                distanceToSegmentKm: round(Number(row.distanceMeters ?? 0) / 1000)
              }
            : undefined
      };
    })
    .filter((segment): segment is NonNullable<typeof segment> => Boolean(segment));

  return {
    generatedAt: new Date().toISOString(),
    segments,
    legend: (Object.keys(synopticLegend) as SynopticRiskLevel[]).map((riskLevel) => ({
      riskLevel,
      color: synopticLegend[riskLevel].color,
      label: synopticLegend[riskLevel].label
    }))
  };
}

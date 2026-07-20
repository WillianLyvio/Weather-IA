import axios from "axios";
import dayjs from "dayjs";
import type {
  HistoricalWeatherImportSummary,
  PreviousMonthHistoricalSummary,
  RainProbabilityAlertsResponse,
  RainProbabilityIncreaseAlert,
  RoadInsight
} from "@nro-weather/shared";
import { pool } from "../../db/pool";
import { estimateRainProbabilityPct } from "./rain-probability";
import { calculateDroughtFireRisk } from "./drought-fire-risk-calculator";

const SOURCE = "Open-Meteo Historical Weather API" as const;
const TIMEZONE = "GMT";
const BATCH_SIZE = 200;
const MAX_PARALLEL_POINTS = 3;

type OpenMeteoArchiveResponse = {
  hourly?: {
    time?: string[];
    temperature_2m?: Array<number | null>;
    relative_humidity_2m?: Array<number | null>;
    precipitation?: Array<number | null>;
    wind_speed_10m?: Array<number | null>;
    wind_gusts_10m?: Array<number | null>;
    weather_code?: Array<number | null>;
    shortwave_radiation?: Array<number | null>;
    direct_radiation?: Array<number | null>;
    diffuse_radiation?: Array<number | null>;
    direct_normal_irradiance?: Array<number | null>;
    vapour_pressure_deficit?: Array<number | null>;
    et0_fao_evapotranspiration?: Array<number | null>;
    soil_temperature_0_to_7cm?: Array<number | null>;
    soil_temperature_7_to_28cm?: Array<number | null>;
    soil_temperature_28_to_100cm?: Array<number | null>;
    soil_temperature_100_to_255cm?: Array<number | null>;
    soil_moisture_0_to_7cm?: Array<number | null>;
    soil_moisture_7_to_28cm?: Array<number | null>;
    soil_moisture_28_to_100cm?: Array<number | null>;
    soil_moisture_100_to_255cm?: Array<number | null>;
  };
};

type RoadPointRow = {
  id: string;
  name: string;
  highwayCode: "NORTE" | "NORDESTE" | "CENTRO_OESTE" | "SUDESTE" | "SUL";
  kmMarker: number;
  lat: number;
  lon: number;
};

type HistoricalObservationInput = {
  roadPointId: string;
  lon: number;
  lat: number;
  observedAt: string;
  temperatureC: number;
  humidity: number;
  precipitationMm: number;
  rainProbabilityPct: number;
  droughtIndex: number;
  fireRiskIndex: number;
  windKmh: number;
  visibilityKm: number;
  condition: string;
  hourlyForecast: string;
  environmentalRisk: string;
  insight: string;
  riskLevel: RoadInsight["riskLevel"];
};

const weatherCodeMap: Record<number, string> = {
  0: "ceu limpo",
  1: "predominantemente limpo",
  2: "parcialmente nublado",
  3: "nublado",
  45: "nevoeiro",
  48: "nevoeiro com geada",
  51: "garoa leve",
  53: "garoa moderada",
  55: "garoa intensa",
  61: "chuva fraca",
  63: "chuva moderada",
  65: "chuva forte",
  80: "pancadas de chuva fracas",
  81: "pancadas de chuva moderadas",
  82: "pancadas de chuva fortes",
  95: "trovoada",
  96: "trovoada com granizo leve",
  99: "trovoada com granizo forte"
};

function getConditionFromCode(code: number | null | undefined): string {
  return typeof code === "number" ? weatherCodeMap[code] ?? `codigo ${code}` : "sem descricao";
}

function optionalNumber(value: number | null | undefined, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Number(value.toFixed(2)) : fallback;
}

function toUtcIso(timestamp: string): string {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(timestamp)) {
    return `${timestamp}:00.000Z`;
  }
  return new Date(timestamp).toISOString();
}

function calculateHistoricalRainStats(
  times: string[],
  precipitation: Array<number | null> | undefined,
  currentIndex: number,
  observedAt: string
): { precipitationLast7DaysMm: number; daysWithoutRain: number } {
  const currentMs = new Date(observedAt).getTime();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  let precipitationLast7DaysMm = 0;
  let lastRainAtMs: number | null = null;

  for (let index = currentIndex; index >= 0; index -= 1) {
    const timestamp = times[index];
    if (!timestamp) {
      continue;
    }

    const timestampMs = new Date(toUtcIso(timestamp)).getTime();
    const precipitationMm = optionalNumber(precipitation?.[index]);

    if (currentMs - timestampMs <= sevenDaysMs) {
      precipitationLast7DaysMm += precipitationMm;
    }

    if (lastRainAtMs === null && precipitationMm >= 0.5) {
      lastRainAtMs = timestampMs;
    }

    if (currentMs - timestampMs > sevenDaysMs && lastRainAtMs !== null) {
      break;
    }
  }

  return {
    precipitationLast7DaysMm: Number(precipitationLast7DaysMm.toFixed(2)),
    daysWithoutRain:
      lastRainAtMs === null ? 30 : Math.max(0, Math.floor((currentMs - lastRainAtMs) / (24 * 60 * 60 * 1000)))
  };
}

export function getPreviousMonthRange(referenceDate = new Date()) {
  const start = dayjs(referenceDate).subtract(1, "month").startOf("month");
  const end = start.endOf("month");

  return {
    startDate: start.format("YYYY-MM-DD"),
    endDate: end.format("YYYY-MM-DD"),
    month: start.format("YYYY-MM")
  };
}

function classifyHistoricalRisk(rainProbabilityPct: number, precipitationMm: number): RoadInsight["riskLevel"] {
  if (rainProbabilityPct >= 85 || precipitationMm >= 20) {
    return "CRITICO";
  }
  if (rainProbabilityPct >= 65 || precipitationMm >= 10) {
    return "ALTO";
  }
  if (rainProbabilityPct >= 40 || precipitationMm >= 3) {
    return "MODERADO";
  }
  return "BAIXO";
}

function buildHistoricalInsight(
  condition: string,
  rainProbabilityPct: number,
  precipitationMm: number,
  windKmh: number
): RoadInsight {
  const riskLevel = classifyHistoricalRisk(rainProbabilityPct, precipitationMm);
  const trackCondition: RoadInsight["trackCondition"] =
    precipitationMm >= 10 ? "PERIGOSA" : precipitationMm >= 1 ? "MOLHADA" : "SECA";

  return {
    riskLevel,
    rainRisk: `Probabilidade estimada de chuva historica: ${rainProbabilityPct}%.`,
    coldRisk: "Alerta de frio não aplicável a registros históricos.",
    floodRisk:
      precipitationMm >= 10
        ? "Historico com chuva relevante para avaliacao de drenagem."
        : "Sem indicio historico relevante de alagamento.",
    trackCondition,
    visibilityRisk: "Visibilidade historica nao disponivel na API de arquivo.",
    trafficWindowSuggestion: "Registro historico importado para analise e relatorio.",
    summary: `Historico Open-Meteo: ${condition}, ${precipitationMm.toFixed(
      1
    )} mm, vento ${windKmh.toFixed(1)} km/h e chuva estimada em ${rainProbabilityPct}%.`
  };
}

async function listRoadPoints(): Promise<RoadPointRow[]> {
  const result = await pool.query<RoadPointRow>(
    `SELECT
      id,
      name,
      highway_code AS "highwayCode",
      km_marker::double precision AS "kmMarker",
      ST_Y(location) AS lat,
      ST_X(location) AS lon
    FROM road_points
    ORDER BY highway_code ASC, km_marker ASC`
  );

  return result.rows;
}

async function fetchHistoricalRowsForPoint(
  point: RoadPointRow,
  startDate: string,
  endDate: string
): Promise<HistoricalObservationInput[]> {
  const response = await axios.get<OpenMeteoArchiveResponse>("https://archive-api.open-meteo.com/v1/archive", {
    params: {
      latitude: point.lat,
      longitude: point.lon,
      timezone: TIMEZONE,
      start_date: startDate,
      end_date: endDate,
      hourly:
        "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m,weather_code,shortwave_radiation,direct_radiation,diffuse_radiation,direct_normal_irradiance,vapour_pressure_deficit,et0_fao_evapotranspiration,soil_temperature_0_to_7cm,soil_temperature_7_to_28cm,soil_temperature_28_to_100cm,soil_temperature_100_to_255cm,soil_moisture_0_to_7cm,soil_moisture_7_to_28cm,soil_moisture_28_to_100cm,soil_moisture_100_to_255cm"
    }
  });

  const hourly = response.data.hourly;
  const times = hourly?.time ?? [];
  const rows: HistoricalObservationInput[] = [];

  for (let index = 0; index < times.length; index += 1) {
    const timestamp = times[index];
    if (!timestamp) {
      continue;
    }

    const temperatureC = optionalNumber(hourly?.temperature_2m?.[index]);
    const humidity = Math.round(optionalNumber(hourly?.relative_humidity_2m?.[index]));
    const precipitationMm = optionalNumber(hourly?.precipitation?.[index]);
    const windKmh = optionalNumber(hourly?.wind_speed_10m?.[index]);
    const windGustKmh = optionalNumber(hourly?.wind_gusts_10m?.[index]);
    const condition = getConditionFromCode(hourly?.weather_code?.[index]);
    const rainProbabilityPct = estimateRainProbabilityPct(precipitationMm, humidity, condition);
    const insight = buildHistoricalInsight(condition, rainProbabilityPct, precipitationMm, windKmh);
    const observedAt = toUtcIso(timestamp);
    const rainStats = calculateHistoricalRainStats(times, hourly?.precipitation, index, observedAt);
    const forecastHour = {
      timestamp: observedAt,
      temperatureC,
      precipitationMm,
      rainProbabilityPct,
      windKmh,
      windGustKmh,
      humidity,
      shortwaveRadiationWm2: optionalNumber(hourly?.shortwave_radiation?.[index]),
      directRadiationWm2: optionalNumber(hourly?.direct_radiation?.[index]),
      diffuseRadiationWm2: optionalNumber(hourly?.diffuse_radiation?.[index]),
      directNormalIrradianceWm2: optionalNumber(hourly?.direct_normal_irradiance?.[index]),
      vapourPressureDeficitKpa: optionalNumber(hourly?.vapour_pressure_deficit?.[index]),
      et0FaoEvapotranspirationMm: optionalNumber(hourly?.et0_fao_evapotranspiration?.[index]),
      soilTemperature0Cm: optionalNumber(hourly?.soil_temperature_0_to_7cm?.[index]),
      soilTemperature6Cm: optionalNumber(hourly?.soil_temperature_7_to_28cm?.[index]),
      soilTemperature18Cm: optionalNumber(hourly?.soil_temperature_28_to_100cm?.[index]),
      soilTemperature54Cm: optionalNumber(hourly?.soil_temperature_100_to_255cm?.[index]),
      soilMoisture0To7Cm: optionalNumber(hourly?.soil_moisture_0_to_7cm?.[index]),
      soilMoisture7To28Cm: optionalNumber(hourly?.soil_moisture_7_to_28cm?.[index]),
      soilMoisture28To100Cm: optionalNumber(hourly?.soil_moisture_28_to_100cm?.[index]),
      soilMoisture100To255Cm: optionalNumber(hourly?.soil_moisture_100_to_255cm?.[index])
    };
    const environmentalRisk = calculateDroughtFireRisk({
      ...forecastHour,
      observedAt,
      precipitationLast7DaysMm: rainStats.precipitationLast7DaysMm,
      daysWithoutRain: rainStats.daysWithoutRain
    });

    rows.push({
      roadPointId: point.id,
      lon: point.lon,
      lat: point.lat,
      observedAt,
      temperatureC,
      humidity,
      precipitationMm,
      rainProbabilityPct,
      droughtIndex: environmentalRisk.droughtIndex,
      fireRiskIndex: environmentalRisk.fireRiskIndex,
      windKmh,
      visibilityKm: 10,
      condition,
      hourlyForecast: JSON.stringify([forecastHour]),
      environmentalRisk: JSON.stringify(environmentalRisk),
      insight: JSON.stringify(insight),
      riskLevel: insight.riskLevel
    });
  }

  return rows;
}

async function upsertHistoricalRows(rows: HistoricalObservationInput[]): Promise<number> {
  let upsertedRows = 0;

  for (let index = 0; index < rows.length; index += BATCH_SIZE) {
    const batch = rows.slice(index, index + BATCH_SIZE);
    const values: unknown[] = [];
    const placeholders = batch
      .map((row, rowIndex) => {
        const baseIndex = rowIndex * 18;
        values.push(
          row.roadPointId,
          row.lon,
          row.lat,
          SOURCE,
          row.observedAt,
          row.temperatureC,
          row.humidity,
          row.precipitationMm,
          row.rainProbabilityPct,
          row.droughtIndex,
          row.fireRiskIndex,
          row.windKmh,
          row.visibilityKm,
          row.condition,
          row.hourlyForecast,
          row.environmentalRisk,
          row.insight,
          row.riskLevel
        );
        return `($${baseIndex + 1}, ST_SetSRID(ST_MakePoint($${baseIndex + 2}, $${
          baseIndex + 3
        }), 4326), $${baseIndex + 4}, $${baseIndex + 5}, $${baseIndex + 6}, $${baseIndex + 7}, $${
          baseIndex + 8
        }, $${baseIndex + 9}, $${baseIndex + 10}, $${baseIndex + 11}, $${baseIndex + 12}, $${
          baseIndex + 13
        }, $${baseIndex + 14}, $${baseIndex + 15}::jsonb, $${baseIndex + 16}::jsonb, $${
          baseIndex + 17
        }::jsonb, $${baseIndex + 18})`;
      })
      .join(", ");

    const result = await pool.query(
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
      )
      VALUES ${placeholders}
      ON CONFLICT (road_point_id, source, observed_at)
      WHERE road_point_id IS NOT NULL AND source = '${SOURCE}'
      DO UPDATE SET
        temperature_c = EXCLUDED.temperature_c,
        humidity = EXCLUDED.humidity,
        precipitation_mm = EXCLUDED.precipitation_mm,
        rain_probability_pct = EXCLUDED.rain_probability_pct,
        drought_index = EXCLUDED.drought_index,
        fire_risk_index = EXCLUDED.fire_risk_index,
        wind_kmh = EXCLUDED.wind_kmh,
        visibility_km = EXCLUDED.visibility_km,
        condition = EXCLUDED.condition,
        hourly_forecast = EXCLUDED.hourly_forecast,
        environmental_risk = EXCLUDED.environmental_risk,
        insight = EXCLUDED.insight,
        risk_level = EXCLUDED.risk_level`,
      values
    );

    upsertedRows += result.rowCount ?? batch.length;
  }

  return upsertedRows;
}

export async function importPreviousMonthHistoricalWeather(): Promise<HistoricalWeatherImportSummary> {
  const period = getPreviousMonthRange();
  const points = await listRoadPoints();
  const summary: HistoricalWeatherImportSummary = {
    source: SOURCE,
    period,
    totalPoints: points.length,
    processedPoints: 0,
    failedPoints: 0,
    upsertedRows: 0,
    errors: []
  };

  for (let index = 0; index < points.length; index += MAX_PARALLEL_POINTS) {
    const batch = points.slice(index, index + MAX_PARALLEL_POINTS);
    const results = await Promise.allSettled(
      batch.map(async (point) => {
        const rows = await fetchHistoricalRowsForPoint(point, period.startDate, period.endDate);
        const upsertedRows = await upsertHistoricalRows(rows);
        return { point, upsertedRows };
      })
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        summary.processedPoints += 1;
        summary.upsertedRows += result.value.upsertedRows;
      } else {
        summary.failedPoints += 1;
        summary.errors.push(result.reason instanceof Error ? result.reason.message : "Falha desconhecida");
      }
    }
  }

  return summary;
}

export async function getPreviousMonthHistoricalSummary(): Promise<PreviousMonthHistoricalSummary> {
  const period = getPreviousMonthRange();
  const result = await pool.query<{
    totalRows: string;
    pointsWithData: string;
    avgRainMm: string;
    maxRainProbabilityPct: string;
    firstObservedAt: string | null;
    lastObservedAt: string | null;
  }>(
    `SELECT
      COUNT(*)::text AS "totalRows",
      COUNT(DISTINCT road_point_id)::text AS "pointsWithData",
      COALESCE(AVG(precipitation_mm), 0)::text AS "avgRainMm",
      COALESCE(MAX(rain_probability_pct), 0)::text AS "maxRainProbabilityPct",
      MIN(observed_at)::text AS "firstObservedAt",
      MAX(observed_at)::text AS "lastObservedAt"
    FROM weather_observations
    WHERE source = $1
      AND observed_at >= $2::date
      AND observed_at < ($3::date + INTERVAL '1 day')`,
    [SOURCE, period.startDate, period.endDate]
  );

  const row = result.rows[0];
  return {
    source: SOURCE,
    period,
    totalRows: Number(row?.totalRows ?? 0),
    pointsWithData: Number(row?.pointsWithData ?? 0),
    avgRainMm: Number(Number(row?.avgRainMm ?? 0).toFixed(2)),
    maxRainProbabilityPct: Number(Number(row?.maxRainProbabilityPct ?? 0).toFixed(2)),
    firstObservedAt: row?.firstObservedAt ?? null,
    lastObservedAt: row?.lastObservedAt ?? null
  };
}

export async function getIncreasingRainProbabilityAlerts(
  thresholdPct = 40,
  lookbackHours = 12
): Promise<RainProbabilityAlertsResponse> {
  const safeThreshold = Math.max(1, Math.min(100, thresholdPct));
  const safeLookbackHours = Math.max(1, Math.min(72, Math.trunc(lookbackHours)));
  const result = await pool.query<RainProbabilityIncreaseAlert>(
    `WITH observation_probabilities AS (
      SELECT
        w.id AS "observationId",
        rp.id AS "pointId",
        rp.name AS "pointName",
        rp.highway_code AS "highwayCode",
        rp.km_marker::double precision AS "kmMarker",
        ST_Y(rp.location) AS lat,
        ST_X(rp.location) AS lon,
        w.observed_at AS "observedAt",
        COALESCE(w.rain_probability_pct, (w.hourly_forecast->0->>'rainProbabilityPct')::numeric, 0) AS "rainProbabilityPct",
        LAG(COALESCE(w.rain_probability_pct, (w.hourly_forecast->0->>'rainProbabilityPct')::numeric, 0))
          OVER (PARTITION BY rp.id ORDER BY w.observed_at ASC) AS "previousRainProbabilityPct",
        w.precipitation_mm::double precision AS "precipitationMm",
        w.condition,
        ROW_NUMBER() OVER (PARTITION BY rp.id ORDER BY w.observed_at DESC) AS rn
      FROM weather_observations w
      INNER JOIN road_points rp ON rp.id = w.road_point_id
      WHERE w.observed_at >= NOW() - ($1::integer * INTERVAL '1 hour')
    )
    SELECT
      "observationId",
      "pointId",
      "pointName",
      "highwayCode",
      "kmMarker",
      lat,
      lon,
      "observedAt",
      ROUND("rainProbabilityPct"::numeric, 2)::double precision AS "rainProbabilityPct",
      ROUND("previousRainProbabilityPct"::numeric, 2)::double precision AS "previousRainProbabilityPct",
      ROUND(("rainProbabilityPct" - "previousRainProbabilityPct")::numeric, 2)::double precision AS "deltaPct",
      "precipitationMm",
      condition
    FROM observation_probabilities
    WHERE rn = 1
      AND "previousRainProbabilityPct" IS NOT NULL
      AND "rainProbabilityPct" >= $2
      AND "rainProbabilityPct" > "previousRainProbabilityPct"
    ORDER BY "rainProbabilityPct" DESC, "deltaPct" DESC
    LIMIT 10`,
    [safeLookbackHours, safeThreshold]
  );

  return {
    generatedAt: new Date().toISOString(),
    thresholdPct: safeThreshold,
    lookbackHours: safeLookbackHours,
    alerts: result.rows
  };
}

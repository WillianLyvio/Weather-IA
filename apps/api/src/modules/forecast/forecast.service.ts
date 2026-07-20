import axios from "axios";
import dayjs from "dayjs";
import type { DailyForecastItem, FutureForecastResponse, MonthlyForecastItem } from "@nro-weather/shared";
import { pool } from "../../db/pool";

type ForecastParams = {
  months: number;
  pointId?: string;
  municipality?: string;
  lat?: number;
  lon?: number;
};

type RoadPointRow = {
  id: string;
  name: string;
  kmMarker: number;
  lat: number;
  lon: number;
};

type OpenMeteoClimateResponse = {
  daily?: {
    time?: string[];
    temperature_2m_mean?: Array<number | null>;
    precipitation_sum?: Array<number | null>;
    wind_speed_10m_mean?: Array<number | null>;
    relative_humidity_2m_mean?: Array<number | null>;
  };
};

type OpenMeteoAirQualityResponse = {
  hourly?: {
    us_aqi?: Array<number | null>;
    european_aqi?: Array<number | null>;
    pm2_5?: Array<number | null>;
    pm10?: Array<number | null>;
  };
};

type MonthlyAggregate = {
  month: string;
  temperatureSum: number;
  temperatureCount: number;
  precipitationSum: number;
  windSum: number;
  windCount: number;
  humiditySum: number;
  humidityCount: number;
};

const CLIMATE_SOURCE = "Open-Meteo Climate API";
const CLIMATE_MODEL = "MRI_AGCM3_2_S";
const AIR_QUALITY_SOURCE = "Open-Meteo Air Quality API";

function normalizeTerm(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function classifyMonthlyRisk(
  precipitationSumMm: number,
  humidityMean: number,
  windMeanKmh: number
): MonthlyForecastItem["riskLevel"] {
  if (
    precipitationSumMm >= 240 ||
    (precipitationSumMm >= 180 && humidityMean >= 85) ||
    windMeanKmh >= 35
  ) {
    return "CRITICO";
  }
  if (precipitationSumMm >= 160 || windMeanKmh >= 28 || humidityMean >= 82) {
    return "ALTO";
  }
  if (precipitationSumMm >= 90 || windMeanKmh >= 22 || humidityMean >= 75) {
    return "MODERADO";
  }
  return "BAIXO";
}

function classifyDailyRisk(
  precipitationSumMm: number,
  humidityMean: number,
  windMeanKmh: number
): DailyForecastItem["riskLevel"] {
  if (
    precipitationSumMm >= 35 ||
    (precipitationSumMm >= 25 && humidityMean >= 88) ||
    windMeanKmh >= 35
  ) {
    return "CRITICO";
  }
  if (precipitationSumMm >= 20 || windMeanKmh >= 28 || humidityMean >= 82) {
    return "ALTO";
  }
  if (precipitationSumMm >= 10 || windMeanKmh >= 22 || humidityMean >= 75) {
    return "MODERADO";
  }
  return "BAIXO";
}

function buildMonthlySummary(
  monthLabel: string,
  riskLevel: MonthlyForecastItem["riskLevel"],
  precipitationSumMm: number,
  windMeanKmh: number
) {
  if (riskLevel === "CRITICO") {
    return `${monthLabel}: alto potencial de chuva acumulada e instabilidade operacional. Reforce monitoramento e planos de contingencia.`;
  }
  if (riskLevel === "ALTO") {
    return `${monthLabel}: atenção elevada, com chuva relevante e possível impacto no plantio, manejo e colheita.`;
  }
  if (riskLevel === "MODERADO") {
    return `${monthLabel}: risco moderado; acompanhe umidade do solo e janelas de operação no campo.`;
  }
  if (windMeanKmh >= 20) {
    return `${monthLabel}: risco baixo de chuva, mas com vento medio de ${windMeanKmh.toFixed(1)} km/h em alguns periodos.`;
  }
  if (precipitationSumMm <= 30) {
    return `${monthLabel}: tendência de período mais seco; avalie irrigação, solo e risco de fogo.`;
  }
  return `${monthLabel}: condicao geral estavel para operacao, mantendo monitoramento de rotina.`;
}

function buildDailySummary(
  riskLevel: DailyForecastItem["riskLevel"],
  precipitationSumMm: number,
  windMeanKmh: number
) {
  if (riskLevel === "CRITICO") {
    return "Dia de alto impacto: chuva intensa com possível interrupção de atividades a campo.";
  }
  if (riskLevel === "ALTO") {
    return "Dia de atencao elevada para chuva e reducao de seguranca operacional.";
  }
  if (riskLevel === "MODERADO") {
    return "Dia com necessidade de monitoramento de solo, drenagem e operações agrícolas.";
  }
  if (windMeanKmh >= 20) {
    return `Risco baixo de chuva, com vento medio de ${windMeanKmh.toFixed(1)} km/h.`;
  }
  if (precipitationSumMm <= 1) {
    return "Dia mais seco, com baixa probabilidade de chuva relevante.";
  }
  return "Condicao geral estavel, com chuva fraca e baixo impacto operacional.";
}

function average(values: Array<number | null | undefined>): number {
  const valid = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!valid.length) {
    return 0;
  }
  const sum = valid.reduce((acc, value) => acc + value, 0);
  return Number((sum / valid.length).toFixed(2));
}

function max(values: Array<number | null | undefined>): number {
  const valid = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!valid.length) {
    return 0;
  }
  return Number(Math.max(...valid).toFixed(2));
}

function classifyAirQualityOutlook(usAqiMax: number): "BOA" | "MODERADA" | "RUIM" | "MUITO_RUIM" {
  if (usAqiMax >= 151) {
    return "MUITO_RUIM";
  }
  if (usAqiMax >= 101) {
    return "RUIM";
  }
  if (usAqiMax >= 51) {
    return "MODERADA";
  }
  return "BOA";
}

async function listRoadPoints(): Promise<RoadPointRow[]> {
  const result = await pool.query<RoadPointRow>(
    `SELECT
      id,
      name,
      km_marker::double precision AS "kmMarker",
      ST_Y(location) AS lat,
      ST_X(location) AS lon
    FROM road_points
    ORDER BY km_marker`
  );

  return result.rows;
}

async function resolveForecastLocation(params: ForecastParams): Promise<FutureForecastResponse["location"]> {
  const points = await listRoadPoints();
  if (!points.length) {
    throw new Error("Nao ha pontos cadastrados para consulta de previsao.");
  }

  if (params.pointId) {
    const point = points.find((item) => item.id === params.pointId);
    if (!point) {
      throw new Error("Polo agropecuário não encontrado para o ID informado.");
    }

    return {
      lat: point.lat,
      lon: point.lon,
      municipality: point.name,
      pointName: point.name,
      kmMarker: point.kmMarker
    };
  }

  if (params.municipality) {
    const requested = normalizeTerm(params.municipality);
    const exact = points.find((item) => normalizeTerm(item.name) === requested);
    const partial = points.find((item) => normalizeTerm(item.name).includes(requested));
    const point = exact ?? partial;

    if (!point) {
      throw new Error("Município não encontrado entre os polos agropecuários monitorados.");
    }

    return {
      lat: point.lat,
      lon: point.lon,
      municipality: point.name,
      pointName: point.name,
      kmMarker: point.kmMarker
    };
  }

  if (typeof params.lat === "number" && typeof params.lon === "number") {
    const nearestResult = await pool.query<{ name: string; kmMarker: number }>(
      `SELECT
        name,
        km_marker::double precision AS "kmMarker"
      FROM road_points
      ORDER BY location <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)
      LIMIT 1`,
      [params.lon, params.lat]
    );

    const nearest = nearestResult.rows[0];

    return {
      lat: params.lat,
      lon: params.lon,
      municipality: nearest?.name ?? "Ponto livre",
      pointName: nearest?.name,
      kmMarker: nearest?.kmMarker
    };
  }

  throw new Error("Informe município, polo agropecuário ou coordenadas para consultar a previsão futura.");
}

function aggregateMonthlyForecast(
  daily: NonNullable<OpenMeteoClimateResponse["daily"]>,
  monthsRequested: number
): MonthlyForecastItem[] {
  const times = daily.time ?? [];
  const mapByMonth = new Map<string, MonthlyAggregate>();
  const dailyByMonth = new Map<string, DailyForecastItem[]>();

  for (let index = 0; index < times.length; index += 1) {
    const date = times[index];
    if (!date || date.length < 7) {
      continue;
    }
    const month = date.slice(0, 7);
    const current = mapByMonth.get(month) ?? {
      month,
      temperatureSum: 0,
      temperatureCount: 0,
      precipitationSum: 0,
      windSum: 0,
      windCount: 0,
      humiditySum: 0,
      humidityCount: 0
    };

    const tempRaw = daily.temperature_2m_mean?.[index];
    const rainRaw = daily.precipitation_sum?.[index];
    const windRaw = daily.wind_speed_10m_mean?.[index];
    const humidityRaw = daily.relative_humidity_2m_mean?.[index];

    const temp = typeof tempRaw === "number" ? Number(tempRaw.toFixed(1)) : 0;
    const rain = typeof rainRaw === "number" ? Number(rainRaw.toFixed(1)) : 0;
    const wind = typeof windRaw === "number" ? Number(windRaw.toFixed(1)) : 0;
    const humidity = typeof humidityRaw === "number" ? Number(humidityRaw.toFixed(0)) : 0;

    if (typeof tempRaw === "number") {
      current.temperatureSum += temp;
      current.temperatureCount += 1;
    }

    if (typeof rainRaw === "number") {
      current.precipitationSum += rain;
    }

    if (typeof windRaw === "number") {
      current.windSum += wind;
      current.windCount += 1;
    }

    if (typeof humidityRaw === "number") {
      current.humiditySum += humidity;
      current.humidityCount += 1;
    }

    const dayRiskLevel = classifyDailyRisk(rain, humidity, wind);
    const monthDays = dailyByMonth.get(month) ?? [];
    monthDays.push({
      date,
      temperatureMeanC: temp,
      precipitationSumMm: rain,
      windMeanKmh: wind,
      humidityMean: humidity,
      riskLevel: dayRiskLevel,
      summary: buildDailySummary(dayRiskLevel, rain, wind)
    });
    dailyByMonth.set(month, monthDays);

    mapByMonth.set(month, current);
  }

  const ordered = [...mapByMonth.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(0, monthsRequested);

  return ordered.map((item) => {
    const temperatureMeanC =
      item.temperatureCount > 0 ? Number((item.temperatureSum / item.temperatureCount).toFixed(1)) : 0;
    const precipitationSumMm = Number(item.precipitationSum.toFixed(1));
    const windMeanKmh = item.windCount > 0 ? Number((item.windSum / item.windCount).toFixed(1)) : 0;
    const humidityMean = item.humidityCount > 0 ? Number((item.humiditySum / item.humidityCount).toFixed(0)) : 0;
    const riskLevel = classifyMonthlyRisk(precipitationSumMm, humidityMean, windMeanKmh);
    const monthLabel = dayjs(`${item.month}-01`).format("MM/YYYY");
    const days = [...(dailyByMonth.get(item.month) ?? [])].sort((a, b) => a.date.localeCompare(b.date));

    return {
      month: item.month,
      temperatureMeanC,
      precipitationSumMm,
      windMeanKmh,
      humidityMean,
      riskLevel,
      summary: buildMonthlySummary(monthLabel, riskLevel, precipitationSumMm, windMeanKmh),
      days
    };
  });
}

async function fetchFutureMonthlyForecast(lat: number, lon: number, months: number): Promise<MonthlyForecastItem[]> {
  // Include remaining days of current month + requested future months.
  const startDate = dayjs().startOf("day");
  const endDate = startDate.add(months, "month").endOf("month");

  const response = await axios.get<OpenMeteoClimateResponse>("https://climate-api.open-meteo.com/v1/climate", {
    params: {
      latitude: lat,
      longitude: lon,
      start_date: startDate.format("YYYY-MM-DD"),
      end_date: endDate.format("YYYY-MM-DD"),
      daily: "temperature_2m_mean,precipitation_sum,wind_speed_10m_mean,relative_humidity_2m_mean",
      models: CLIMATE_MODEL,
      timezone: "America/Cuiaba"
    }
  });

  if (!response.data.daily?.time?.length) {
    throw new Error("Nao foi possivel obter previsao mensal no provedor climatico.");
  }

  return aggregateMonthlyForecast(response.data.daily, months + 1);
}

async function fetchAirQualitySummary(lat: number, lon: number): Promise<NonNullable<FutureForecastResponse["airQuality"]>> {
  const response = await axios.get<OpenMeteoAirQualityResponse>("https://air-quality-api.open-meteo.com/v1/air-quality", {
    params: {
      latitude: lat,
      longitude: lon,
      timezone: "America/Cuiaba",
      forecast_hours: 120,
      hourly: "us_aqi,european_aqi,pm2_5,pm10"
    }
  });

  const hourly = response.data.hourly;
  const usAqiValues = hourly?.us_aqi ?? [];
  const europeanAqiValues = hourly?.european_aqi ?? [];
  const pm2_5Values = hourly?.pm2_5 ?? [];
  const pm10Values = hourly?.pm10 ?? [];

  const usAqiMean = average(usAqiValues);
  const usAqiMax = max(usAqiValues);
  const europeanAqiMean = average(europeanAqiValues);
  const europeanAqiMax = max(europeanAqiValues);

  return {
    source: AIR_QUALITY_SOURCE,
    generatedAt: new Date().toISOString(),
    hours: 120,
    usAqiMean,
    usAqiMax,
    europeanAqiMean,
    europeanAqiMax,
    pm2_5MeanUgM3: average(pm2_5Values),
    pm10MeanUgM3: average(pm10Values),
    outlook: classifyAirQualityOutlook(usAqiMax)
  };
}

export async function getFutureForecastByLocation(params: ForecastParams): Promise<FutureForecastResponse> {
  const location = await resolveForecastLocation(params);
  const [forecast, airQuality] = await Promise.all([
    fetchFutureMonthlyForecast(location.lat, location.lon, params.months),
    fetchAirQualitySummary(location.lat, location.lon)
  ]);

  return {
    source: CLIMATE_SOURCE,
    model: CLIMATE_MODEL,
    monthsRequested: params.months,
    generatedAt: new Date().toISOString(),
    location,
    airQuality,
    forecast
  };
}

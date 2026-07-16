import axios from "axios";
import type { ObservationHistoryRow } from "../weather/weather.service";

type OpenMeteoArchiveResponse = {
  hourly?: {
    time?: string[];
    temperature_2m?: Array<number | null>;
    wind_speed_10m?: Array<number | null>;
    wind_gusts_10m?: Array<number | null>;
    shortwave_radiation?: Array<number | null>;
    direct_radiation?: Array<number | null>;
    diffuse_radiation?: Array<number | null>;
    direct_normal_irradiance?: Array<number | null>;
    soil_temperature_0_to_7cm?: Array<number | null>;
    soil_temperature_7_to_28cm?: Array<number | null>;
    soil_temperature_28_to_100cm?: Array<number | null>;
    soil_temperature_100_to_255cm?: Array<number | null>;
  };
  daily?: {
    time?: string[];
    wind_speed_10m_max?: Array<number | null>;
    wind_gusts_10m_max?: Array<number | null>;
    shortwave_radiation_sum?: Array<number | null>;
    soil_temperature_0_to_7cm_mean?: Array<number | null>;
    soil_temperature_7_to_28cm_mean?: Array<number | null>;
    soil_temperature_28_to_100cm_mean?: Array<number | null>;
    soil_temperature_100_to_255cm_mean?: Array<number | null>;
  };
};

export interface HistoricalClimateSnapshot {
  source: "Open-Meteo Historical Weather API";
  capturedHourUtc?: string;
  temperatureC?: number;
  windKmh?: number;
  windGustKmh?: number;
  shortwaveRadiationWm2?: number;
  directRadiationWm2?: number;
  diffuseRadiationWm2?: number;
  directNormalIrradianceWm2?: number;
  soilTemperature0To7Cm?: number;
  soilTemperature7To28Cm?: number;
  soilTemperature28To100Cm?: number;
  soilTemperature100To255Cm?: number;
  dayUtc?: string;
  windSpeed10mMaxKmh?: number;
  windGust10mMaxKmh?: number;
  shortwaveRadiationSumMjM2?: number;
  soilTemperature0To7CmMean?: number;
  soilTemperature7To28CmMean?: number;
  soilTemperature28To100CmMean?: number;
  soilTemperature100To255CmMean?: number;
}

function toDateUtc(value: string): Date | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

function toHourKeyUtc(value: string): string | null {
  const date = toDateUtc(value);
  if (!date) {
    return null;
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hour = String(date.getUTCHours()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:00:00.000Z`;
}

function toDayKeyUtc(value: string): string | null {
  const date = toDateUtc(value);
  if (!date) {
    return null;
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function coerceOptionalNumber(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return undefined;
  }
  return Number(value.toFixed(2));
}

function readSeriesValue(series: Array<number | null> | undefined, index: number): number | undefined {
  return coerceOptionalNumber(series?.[index]);
}

function buildCoordinateKey(lat: number, lon: number): string {
  return `${lat.toFixed(4)}:${lon.toFixed(4)}`;
}

export async function enrichRowsWithHistoricalClimate(
  rows: ObservationHistoryRow[]
): Promise<Map<number, HistoricalClimateSnapshot>> {
  const enrichedById = new Map<number, HistoricalClimateSnapshot>();
  const maxParallelRequests = 4;

  if (!rows.length) {
    return enrichedById;
  }

  const grouped = new Map<string, ObservationHistoryRow[]>();
  for (const row of rows) {
    const key = buildCoordinateKey(row.lat, row.lon);
    const list = grouped.get(key) ?? [];
    list.push(row);
    grouped.set(key, list);
  }

  async function processCoordinateGroup(coordinateKey: string, groupedRows: ObservationHistoryRow[]) {
    const [latRaw, lonRaw] = coordinateKey.split(":");
    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return;
    }

    const observedDates = groupedRows.map((row) => toDateUtc(row.observedAt)).filter((value): value is Date => Boolean(value));
    if (!observedDates.length) {
      return;
    }

    const startDate = new Date(Math.min(...observedDates.map((date) => date.getTime())));
    const endDate = new Date(Math.max(...observedDates.map((date) => date.getTime())));

    const startDateStr = toDayKeyUtc(startDate.toISOString());
    const endDateStr = toDayKeyUtc(endDate.toISOString());
    if (!startDateStr || !endDateStr) {
      return;
    }

    try {
      const response = await axios.get<OpenMeteoArchiveResponse>("https://archive-api.open-meteo.com/v1/archive", {
        params: {
          latitude: lat,
          longitude: lon,
          timezone: "GMT",
          start_date: startDateStr,
          end_date: endDateStr,
          hourly:
            "temperature_2m,wind_speed_10m,wind_gusts_10m,shortwave_radiation,direct_radiation,diffuse_radiation,direct_normal_irradiance,soil_temperature_0_to_7cm,soil_temperature_7_to_28cm,soil_temperature_28_to_100cm,soil_temperature_100_to_255cm",
          daily:
            "wind_speed_10m_max,wind_gusts_10m_max,shortwave_radiation_sum,soil_temperature_0_to_7cm_mean,soil_temperature_7_to_28cm_mean,soil_temperature_28_to_100cm_mean,soil_temperature_100_to_255cm_mean"
        }
      });

      const hourly = response.data.hourly;
      const daily = response.data.daily;
      const hourlyByKey = new Map<string, HistoricalClimateSnapshot>();
      const dailyByKey = new Map<string, HistoricalClimateSnapshot>();

      if (hourly?.time?.length) {
        for (let index = 0; index < hourly.time.length; index += 1) {
          const timestamp = hourly.time[index];
          const hourKey = typeof timestamp === "string" ? toHourKeyUtc(timestamp) : null;
          if (!hourKey) {
            continue;
          }

          hourlyByKey.set(hourKey, {
            source: "Open-Meteo Historical Weather API",
            capturedHourUtc: hourKey,
            temperatureC: readSeriesValue(hourly.temperature_2m, index),
            windKmh: readSeriesValue(hourly.wind_speed_10m, index),
            windGustKmh: readSeriesValue(hourly.wind_gusts_10m, index),
            shortwaveRadiationWm2: readSeriesValue(hourly.shortwave_radiation, index),
            directRadiationWm2: readSeriesValue(hourly.direct_radiation, index),
            diffuseRadiationWm2: readSeriesValue(hourly.diffuse_radiation, index),
            directNormalIrradianceWm2: readSeriesValue(hourly.direct_normal_irradiance, index),
            soilTemperature0To7Cm: readSeriesValue(hourly.soil_temperature_0_to_7cm, index),
            soilTemperature7To28Cm: readSeriesValue(hourly.soil_temperature_7_to_28cm, index),
            soilTemperature28To100Cm: readSeriesValue(hourly.soil_temperature_28_to_100cm, index),
            soilTemperature100To255Cm: readSeriesValue(hourly.soil_temperature_100_to_255cm, index)
          });
        }
      }

      if (daily?.time?.length) {
        for (let index = 0; index < daily.time.length; index += 1) {
          const day = daily.time[index];
          if (typeof day !== "string") {
            continue;
          }

          dailyByKey.set(day, {
            source: "Open-Meteo Historical Weather API",
            dayUtc: day,
            windSpeed10mMaxKmh: readSeriesValue(daily.wind_speed_10m_max, index),
            windGust10mMaxKmh: readSeriesValue(daily.wind_gusts_10m_max, index),
            shortwaveRadiationSumMjM2: readSeriesValue(daily.shortwave_radiation_sum, index),
            soilTemperature0To7CmMean: readSeriesValue(daily.soil_temperature_0_to_7cm_mean, index),
            soilTemperature7To28CmMean: readSeriesValue(daily.soil_temperature_7_to_28cm_mean, index),
            soilTemperature28To100CmMean: readSeriesValue(daily.soil_temperature_28_to_100cm_mean, index),
            soilTemperature100To255CmMean: readSeriesValue(daily.soil_temperature_100_to_255cm_mean, index)
          });
        }
      }

      for (const row of groupedRows) {
        const rowHourKey = toHourKeyUtc(row.observedAt);
        const rowDayKey = toDayKeyUtc(row.observedAt);
        if (!rowHourKey || !rowDayKey) {
          continue;
        }

        const hourlySnapshot = hourlyByKey.get(rowHourKey);
        const dailySnapshot = dailyByKey.get(rowDayKey);
        if (!hourlySnapshot && !dailySnapshot) {
          continue;
        }

        enrichedById.set(row.id, {
          source: "Open-Meteo Historical Weather API",
          ...(hourlySnapshot ?? {}),
          ...(dailySnapshot ?? {})
        });
      }
    } catch {
      // Falha pontual no enriquecimento nao deve bloquear o relatorio.
    }
  }

  const groupedEntries = [...grouped.entries()];
  for (let index = 0; index < groupedEntries.length; index += maxParallelRequests) {
    const batch = groupedEntries.slice(index, index + maxParallelRequests);
    await Promise.all(batch.map(([coordinateKey, groupedRows]) => processCoordinateGroup(coordinateKey, groupedRows)));
  }

  return enrichedById;
}

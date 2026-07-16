import axios from "axios";
import type { AirQualitySnapshot } from "@nro-weather/shared";

type OpenMeteoWeatherSupplementResponse = {
  current?: {
    time?: string;
    wind_gusts_10m?: number;
    shortwave_radiation?: number;
    direct_radiation?: number;
    diffuse_radiation?: number;
    direct_normal_irradiance?: number;
    vapour_pressure_deficit?: number;
    evapotranspiration?: number;
    et0_fao_evapotranspiration?: number;
    soil_temperature_0cm?: number;
    soil_temperature_6cm?: number;
    soil_temperature_18cm?: number;
    soil_temperature_54cm?: number;
    soil_moisture_0_to_1cm?: number;
    soil_moisture_1_to_3cm?: number;
    soil_moisture_3_to_9cm?: number;
    soil_moisture_9_to_27cm?: number;
    soil_moisture_27_to_81cm?: number;
  };
  hourly?: {
    time?: string[];
    wind_gusts_10m?: Array<number | null>;
    shortwave_radiation?: Array<number | null>;
    direct_radiation?: Array<number | null>;
    diffuse_radiation?: Array<number | null>;
    direct_normal_irradiance?: Array<number | null>;
    vapour_pressure_deficit?: Array<number | null>;
    evapotranspiration?: Array<number | null>;
    et0_fao_evapotranspiration?: Array<number | null>;
    soil_temperature_0cm?: Array<number | null>;
    soil_temperature_6cm?: Array<number | null>;
    soil_temperature_18cm?: Array<number | null>;
    soil_temperature_54cm?: Array<number | null>;
    soil_moisture_0_to_1cm?: Array<number | null>;
    soil_moisture_1_to_3cm?: Array<number | null>;
    soil_moisture_3_to_9cm?: Array<number | null>;
    soil_moisture_9_to_27cm?: Array<number | null>;
    soil_moisture_27_to_81cm?: Array<number | null>;
  };
};

type OpenMeteoAirQualityResponse = {
  hourly?: {
    time?: string[];
    us_aqi?: Array<number | null>;
    european_aqi?: Array<number | null>;
    pm2_5?: Array<number | null>;
    pm10?: Array<number | null>;
    ozone?: Array<number | null>;
    nitrogen_dioxide?: Array<number | null>;
    sulphur_dioxide?: Array<number | null>;
    carbon_monoxide?: Array<number | null>;
    uv_index?: Array<number | null>;
  };
};

export type WeatherSupplementSnapshot = {
  windGustKmh?: number;
  shortwaveRadiationWm2?: number;
  directRadiationWm2?: number;
  diffuseRadiationWm2?: number;
  directNormalIrradianceWm2?: number;
  vapourPressureDeficitKpa?: number;
  evapotranspirationMm?: number;
  et0FaoEvapotranspirationMm?: number;
  soilTemperature0Cm?: number;
  soilTemperature6Cm?: number;
  soilTemperature18Cm?: number;
  soilTemperature54Cm?: number;
  soilMoisture0To1Cm?: number;
  soilMoisture1To3Cm?: number;
  soilMoisture3To9Cm?: number;
  soilMoisture9To27Cm?: number;
  soilMoisture27To81Cm?: number;
};

export type HourlyWeatherSupplement = {
  weather?: WeatherSupplementSnapshot;
  airQuality?: AirQualitySnapshot;
};

function coerceOptionalNumber(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return undefined;
  }
  return Number(value.toFixed(2));
}

function toUtcHourKey(rawTimestamp: string): string | null {
  const timestamp = new Date(rawTimestamp);
  if (Number.isNaN(timestamp.getTime())) {
    return null;
  }

  const year = timestamp.getUTCFullYear();
  const month = String(timestamp.getUTCMonth() + 1).padStart(2, "0");
  const day = String(timestamp.getUTCDate()).padStart(2, "0");
  const hour = String(timestamp.getUTCHours()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:00:00.000Z`;
}

function buildWeatherSnapshotFromHourly(
  hourly: NonNullable<OpenMeteoWeatherSupplementResponse["hourly"]>,
  index: number
): WeatherSupplementSnapshot {
  return {
    windGustKmh: coerceOptionalNumber(hourly.wind_gusts_10m?.[index]),
    shortwaveRadiationWm2: coerceOptionalNumber(hourly.shortwave_radiation?.[index]),
    directRadiationWm2: coerceOptionalNumber(hourly.direct_radiation?.[index]),
    diffuseRadiationWm2: coerceOptionalNumber(hourly.diffuse_radiation?.[index]),
    directNormalIrradianceWm2: coerceOptionalNumber(hourly.direct_normal_irradiance?.[index]),
    vapourPressureDeficitKpa: coerceOptionalNumber(hourly.vapour_pressure_deficit?.[index]),
    evapotranspirationMm: coerceOptionalNumber(hourly.evapotranspiration?.[index]),
    et0FaoEvapotranspirationMm: coerceOptionalNumber(hourly.et0_fao_evapotranspiration?.[index]),
    soilTemperature0Cm: coerceOptionalNumber(hourly.soil_temperature_0cm?.[index]),
    soilTemperature6Cm: coerceOptionalNumber(hourly.soil_temperature_6cm?.[index]),
    soilTemperature18Cm: coerceOptionalNumber(hourly.soil_temperature_18cm?.[index]),
    soilTemperature54Cm: coerceOptionalNumber(hourly.soil_temperature_54cm?.[index]),
    soilMoisture0To1Cm: coerceOptionalNumber(hourly.soil_moisture_0_to_1cm?.[index]),
    soilMoisture1To3Cm: coerceOptionalNumber(hourly.soil_moisture_1_to_3cm?.[index]),
    soilMoisture3To9Cm: coerceOptionalNumber(hourly.soil_moisture_3_to_9cm?.[index]),
    soilMoisture9To27Cm: coerceOptionalNumber(hourly.soil_moisture_9_to_27cm?.[index]),
    soilMoisture27To81Cm: coerceOptionalNumber(hourly.soil_moisture_27_to_81cm?.[index])
  };
}

function buildWeatherSnapshotFromCurrent(
  current: NonNullable<OpenMeteoWeatherSupplementResponse["current"]>
): WeatherSupplementSnapshot {
  return {
    windGustKmh: coerceOptionalNumber(current.wind_gusts_10m),
    shortwaveRadiationWm2: coerceOptionalNumber(current.shortwave_radiation),
    directRadiationWm2: coerceOptionalNumber(current.direct_radiation),
    diffuseRadiationWm2: coerceOptionalNumber(current.diffuse_radiation),
    directNormalIrradianceWm2: coerceOptionalNumber(current.direct_normal_irradiance),
    vapourPressureDeficitKpa: coerceOptionalNumber(current.vapour_pressure_deficit),
    evapotranspirationMm: coerceOptionalNumber(current.evapotranspiration),
    et0FaoEvapotranspirationMm: coerceOptionalNumber(current.et0_fao_evapotranspiration),
    soilTemperature0Cm: coerceOptionalNumber(current.soil_temperature_0cm),
    soilTemperature6Cm: coerceOptionalNumber(current.soil_temperature_6cm),
    soilTemperature18Cm: coerceOptionalNumber(current.soil_temperature_18cm),
    soilTemperature54Cm: coerceOptionalNumber(current.soil_temperature_54cm),
    soilMoisture0To1Cm: coerceOptionalNumber(current.soil_moisture_0_to_1cm),
    soilMoisture1To3Cm: coerceOptionalNumber(current.soil_moisture_1_to_3cm),
    soilMoisture3To9Cm: coerceOptionalNumber(current.soil_moisture_3_to_9cm),
    soilMoisture9To27Cm: coerceOptionalNumber(current.soil_moisture_9_to_27cm),
    soilMoisture27To81Cm: coerceOptionalNumber(current.soil_moisture_27_to_81cm)
  };
}

function buildAirQualitySnapshot(
  hourly: NonNullable<OpenMeteoAirQualityResponse["hourly"]>,
  index: number
): AirQualitySnapshot {
  return {
    usAqi: coerceOptionalNumber(hourly.us_aqi?.[index]),
    europeanAqi: coerceOptionalNumber(hourly.european_aqi?.[index]),
    pm2_5UgM3: coerceOptionalNumber(hourly.pm2_5?.[index]),
    pm10UgM3: coerceOptionalNumber(hourly.pm10?.[index]),
    ozoneUgM3: coerceOptionalNumber(hourly.ozone?.[index]),
    nitrogenDioxideUgM3: coerceOptionalNumber(hourly.nitrogen_dioxide?.[index]),
    sulphurDioxideUgM3: coerceOptionalNumber(hourly.sulphur_dioxide?.[index]),
    carbonMonoxideUgM3: coerceOptionalNumber(hourly.carbon_monoxide?.[index]),
    uvIndex: coerceOptionalNumber(hourly.uv_index?.[index])
  };
}

export async function fetchOpenMeteoWeatherSupplement(
  lat: number,
  lon: number,
  forecastHours = 24
): Promise<{ current?: WeatherSupplementSnapshot; byHour: Map<string, WeatherSupplementSnapshot> }> {
  const response = await axios.get<OpenMeteoWeatherSupplementResponse>("https://api.open-meteo.com/v1/forecast", {
    params: {
      latitude: lat,
      longitude: lon,
      timezone: "GMT",
      forecast_hours: Math.max(2, Math.min(120, Math.trunc(forecastHours))),
      current:
        "wind_gusts_10m,shortwave_radiation,direct_radiation,diffuse_radiation,direct_normal_irradiance,vapour_pressure_deficit,evapotranspiration,et0_fao_evapotranspiration,soil_temperature_0cm,soil_temperature_6cm,soil_temperature_18cm,soil_temperature_54cm,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_moisture_27_to_81cm",
      hourly:
        "wind_gusts_10m,shortwave_radiation,direct_radiation,diffuse_radiation,direct_normal_irradiance,vapour_pressure_deficit,evapotranspiration,et0_fao_evapotranspiration,soil_temperature_0cm,soil_temperature_6cm,soil_temperature_18cm,soil_temperature_54cm,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_moisture_27_to_81cm"
    }
  });

  const byHour = new Map<string, WeatherSupplementSnapshot>();
  const hourly = response.data.hourly;
  if (hourly?.time?.length) {
    for (let index = 0; index < hourly.time.length; index += 1) {
      const timestamp = hourly.time[index];
      const key = typeof timestamp === "string" ? toUtcHourKey(timestamp) : null;
      if (!key) {
        continue;
      }
      byHour.set(key, buildWeatherSnapshotFromHourly(hourly, index));
    }
  }

  const current =
    response.data.current && typeof response.data.current === "object"
      ? buildWeatherSnapshotFromCurrent(response.data.current)
      : undefined;

  return { current, byHour };
}

export async function fetchOpenMeteoAirQualitySupplement(
  lat: number,
  lon: number,
  forecastHours = 24
): Promise<Map<string, AirQualitySnapshot>> {
  const response = await axios.get<OpenMeteoAirQualityResponse>("https://air-quality-api.open-meteo.com/v1/air-quality", {
    params: {
      latitude: lat,
      longitude: lon,
      timezone: "GMT",
      forecast_hours: Math.max(2, Math.min(120, Math.trunc(forecastHours))),
      hourly:
        "us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,uv_index"
    }
  });

  const byHour = new Map<string, AirQualitySnapshot>();
  const hourly = response.data.hourly;
  if (!hourly?.time?.length) {
    return byHour;
  }

  for (let index = 0; index < hourly.time.length; index += 1) {
    const timestamp = hourly.time[index];
    const key = typeof timestamp === "string" ? toUtcHourKey(timestamp) : null;
    if (!key) {
      continue;
    }
    byHour.set(key, buildAirQualitySnapshot(hourly, index));
  }

  return byHour;
}

export function mergeHourlySupplements(
  baseHourKey: string,
  weatherByHour: Map<string, WeatherSupplementSnapshot>,
  airQualityByHour: Map<string, AirQualitySnapshot>
): HourlyWeatherSupplement {
  return {
    weather: weatherByHour.get(baseHourKey),
    airQuality: airQualityByHour.get(baseHourKey)
  };
}

export function toForecastHourKey(rawTimestamp: string): string {
  return toUtcHourKey(rawTimestamp) ?? rawTimestamp;
}

import axios from "axios";
import { ProviderWeatherData, WeatherProvider } from "../weather.types";
import { estimateRainProbabilityPct, normalizeRainProbabilityPct } from "../rain-probability";

type OpenMeteoResponse = {
  current?: {
    time: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    wind_speed_10m?: number;
    wind_gusts_10m?: number;
    weather_code?: number;
    visibility?: number;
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
    temperature_2m?: number[];
    relative_humidity_2m?: number[];
    precipitation?: number[];
    precipitation_probability?: number[];
    wind_speed_10m?: number[];
    wind_gusts_10m?: number[];
    visibility?: number[];
    shortwave_radiation?: number[];
    direct_radiation?: number[];
    diffuse_radiation?: number[];
    direct_normal_irradiance?: number[];
    vapour_pressure_deficit?: number[];
    evapotranspiration?: number[];
    et0_fao_evapotranspiration?: number[];
    soil_temperature_0cm?: number[];
    soil_temperature_6cm?: number[];
    soil_temperature_18cm?: number[];
    soil_temperature_54cm?: number[];
    soil_moisture_0_to_1cm?: number[];
    soil_moisture_1_to_3cm?: number[];
    soil_moisture_3_to_9cm?: number[];
    soil_moisture_9_to_27cm?: number[];
    soil_moisture_27_to_81cm?: number[];
  };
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
  56: "garoa congelante leve",
  57: "garoa congelante intensa",
  61: "chuva fraca",
  63: "chuva moderada",
  65: "chuva forte",
  66: "chuva congelante leve",
  67: "chuva congelante intensa",
  71: "neve fraca",
  73: "neve moderada",
  75: "neve intensa",
  77: "graos de neve",
  80: "pancadas de chuva fracas",
  81: "pancadas de chuva moderadas",
  82: "pancadas de chuva fortes",
  85: "pancadas de neve fracas",
  86: "pancadas de neve fortes",
  95: "trovoada",
  96: "trovoada com granizo leve",
  99: "trovoada com granizo forte"
};

function getConditionFromCode(code?: number): string {
  if (typeof code !== "number") {
    return "sem descricao";
  }
  return weatherCodeMap[code] ?? `codigo ${code}`;
}

export class OpenMeteoProvider implements WeatherProvider {
  name = "Open-Meteo";

  async fetchByCoordinates(lat: number, lon: number): Promise<ProviderWeatherData> {
    const response = await axios.get<OpenMeteoResponse>("https://api.open-meteo.com/v1/forecast", {
      params: {
        latitude: lat,
        longitude: lon,
        timezone: "auto",
        current:
          "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m,weather_code,visibility,shortwave_radiation,direct_radiation,diffuse_radiation,direct_normal_irradiance,vapour_pressure_deficit,evapotranspiration,et0_fao_evapotranspiration,soil_temperature_0cm,soil_temperature_6cm,soil_temperature_18cm,soil_temperature_54cm,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_moisture_27_to_81cm",
        hourly:
          "temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m,wind_gusts_10m,visibility,shortwave_radiation,direct_radiation,diffuse_radiation,direct_normal_irradiance,vapour_pressure_deficit,evapotranspiration,et0_fao_evapotranspiration,soil_temperature_0cm,soil_temperature_6cm,soil_temperature_18cm,soil_temperature_54cm,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_moisture_27_to_81cm",
        forecast_hours: 12
      }
    });

    const current = response.data.current;
    const hourly = response.data.hourly;

    if (!current || !hourly?.time?.length) {
      throw new Error("Open-Meteo sem dados atuais para o ponto consultado");
    }

    const forecast = hourly.time.slice(0, 12).map((timestamp, index) => {
      const temperatureC = Number(hourly.temperature_2m?.[index] ?? current.temperature_2m ?? 0);
      const humidity = Number(hourly.relative_humidity_2m?.[index] ?? current.relative_humidity_2m ?? 0);
      const precipitationMm = Number(hourly.precipitation?.[index] ?? current.precipitation ?? 0);

      return {
        timestamp: new Date(timestamp).toISOString(),
        temperatureC,
        precipitationMm,
        rainProbabilityPct: normalizeRainProbabilityPct(
          hourly.precipitation_probability?.[index] ??
            estimateRainProbabilityPct(precipitationMm, humidity, getConditionFromCode(current.weather_code))
        ),
        windKmh: Number(hourly.wind_speed_10m?.[index] ?? current.wind_speed_10m ?? 0),
        humidity,
        windGustKmh: Number(hourly.wind_gusts_10m?.[index] ?? current.wind_gusts_10m ?? 0),
        shortwaveRadiationWm2: Number(hourly.shortwave_radiation?.[index] ?? current.shortwave_radiation ?? 0),
        directRadiationWm2: Number(hourly.direct_radiation?.[index] ?? current.direct_radiation ?? 0),
        diffuseRadiationWm2: Number(hourly.diffuse_radiation?.[index] ?? current.diffuse_radiation ?? 0),
        directNormalIrradianceWm2: Number(
          hourly.direct_normal_irradiance?.[index] ?? current.direct_normal_irradiance ?? 0
        ),
        vapourPressureDeficitKpa: Number(
          hourly.vapour_pressure_deficit?.[index] ?? current.vapour_pressure_deficit ?? 0
        ),
        evapotranspirationMm: Number(hourly.evapotranspiration?.[index] ?? current.evapotranspiration ?? 0),
        et0FaoEvapotranspirationMm: Number(
          hourly.et0_fao_evapotranspiration?.[index] ?? current.et0_fao_evapotranspiration ?? 0
        ),
        soilTemperature0Cm: Number(hourly.soil_temperature_0cm?.[index] ?? current.soil_temperature_0cm ?? 0),
        soilTemperature6Cm: Number(hourly.soil_temperature_6cm?.[index] ?? current.soil_temperature_6cm ?? 0),
        soilTemperature18Cm: Number(hourly.soil_temperature_18cm?.[index] ?? current.soil_temperature_18cm ?? 0),
        soilTemperature54Cm: Number(hourly.soil_temperature_54cm?.[index] ?? current.soil_temperature_54cm ?? 0),
        soilMoisture0To1Cm: Number(hourly.soil_moisture_0_to_1cm?.[index] ?? current.soil_moisture_0_to_1cm ?? 0),
        soilMoisture1To3Cm: Number(hourly.soil_moisture_1_to_3cm?.[index] ?? current.soil_moisture_1_to_3cm ?? 0),
        soilMoisture3To9Cm: Number(hourly.soil_moisture_3_to_9cm?.[index] ?? current.soil_moisture_3_to_9cm ?? 0),
        soilMoisture9To27Cm: Number(
          hourly.soil_moisture_9_to_27cm?.[index] ?? current.soil_moisture_9_to_27cm ?? 0
        ),
        soilMoisture27To81Cm: Number(
          hourly.soil_moisture_27_to_81cm?.[index] ?? current.soil_moisture_27_to_81cm ?? 0
        )
      };
    });

    const currentCondition = getConditionFromCode(current.weather_code);
    const currentRainProbabilityPct = normalizeRainProbabilityPct(
      hourly.precipitation_probability?.[0] ??
        estimateRainProbabilityPct(current.precipitation, current.relative_humidity_2m, currentCondition)
    );

    return {
      source: this.name,
      current: {
        temperatureC: Number(current.temperature_2m ?? 0),
        humidity: Number(current.relative_humidity_2m ?? 0),
        precipitationMm: Number(current.precipitation ?? 0),
        rainProbabilityPct: currentRainProbabilityPct,
        windKmh: Number(current.wind_speed_10m ?? 0),
        windGustKmh: Number(current.wind_gusts_10m ?? 0),
        visibilityKm: Number(((current.visibility ?? hourly.visibility?.[0] ?? 10000) / 1000).toFixed(2)),
        shortwaveRadiationWm2: Number(current.shortwave_radiation ?? hourly.shortwave_radiation?.[0] ?? 0),
        directRadiationWm2: Number(current.direct_radiation ?? hourly.direct_radiation?.[0] ?? 0),
        diffuseRadiationWm2: Number(current.diffuse_radiation ?? hourly.diffuse_radiation?.[0] ?? 0),
        directNormalIrradianceWm2: Number(
          current.direct_normal_irradiance ?? hourly.direct_normal_irradiance?.[0] ?? 0
        ),
        vapourPressureDeficitKpa: Number(current.vapour_pressure_deficit ?? hourly.vapour_pressure_deficit?.[0] ?? 0),
        evapotranspirationMm: Number(current.evapotranspiration ?? hourly.evapotranspiration?.[0] ?? 0),
        et0FaoEvapotranspirationMm: Number(
          current.et0_fao_evapotranspiration ?? hourly.et0_fao_evapotranspiration?.[0] ?? 0
        ),
        soilTemperature0Cm: Number(current.soil_temperature_0cm ?? hourly.soil_temperature_0cm?.[0] ?? 0),
        soilTemperature6Cm: Number(current.soil_temperature_6cm ?? hourly.soil_temperature_6cm?.[0] ?? 0),
        soilTemperature18Cm: Number(current.soil_temperature_18cm ?? hourly.soil_temperature_18cm?.[0] ?? 0),
        soilTemperature54Cm: Number(current.soil_temperature_54cm ?? hourly.soil_temperature_54cm?.[0] ?? 0),
        soilMoisture0To1Cm: Number(current.soil_moisture_0_to_1cm ?? hourly.soil_moisture_0_to_1cm?.[0] ?? 0),
        soilMoisture1To3Cm: Number(current.soil_moisture_1_to_3cm ?? hourly.soil_moisture_1_to_3cm?.[0] ?? 0),
        soilMoisture3To9Cm: Number(current.soil_moisture_3_to_9cm ?? hourly.soil_moisture_3_to_9cm?.[0] ?? 0),
        soilMoisture9To27Cm: Number(current.soil_moisture_9_to_27cm ?? hourly.soil_moisture_9_to_27cm?.[0] ?? 0),
        soilMoisture27To81Cm: Number(
          current.soil_moisture_27_to_81cm ?? hourly.soil_moisture_27_to_81cm?.[0] ?? 0
        ),
        condition: currentCondition,
        observedAt: new Date(current.time).toISOString()
      },
      forecast
    };
  }
}

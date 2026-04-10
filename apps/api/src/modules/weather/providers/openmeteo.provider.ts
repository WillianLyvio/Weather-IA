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
    weather_code?: number;
    visibility?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    relative_humidity_2m?: number[];
    precipitation?: number[];
    precipitation_probability?: number[];
    wind_speed_10m?: number[];
    visibility?: number[];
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
          "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code,visibility",
        hourly:
          "temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m,visibility",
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
        humidity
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
        visibilityKm: Number(((current.visibility ?? hourly.visibility?.[0] ?? 10000) / 1000).toFixed(2)),
        condition: currentCondition,
        observedAt: new Date(current.time).toISOString()
      },
      forecast
    };
  }
}

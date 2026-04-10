import axios from "axios";
import dayjs from "dayjs";
import { env } from "../../../config/env";
import { estimateRainProbabilityPct, normalizeRainProbabilityPct } from "../rain-probability";
import { ProviderWeatherData, WeatherProvider } from "../weather.types";

type OpenWeatherCurrentResponse = {
  main: { temp: number; humidity: number };
  wind: { speed: number };
  weather: Array<{ description: string }>;
  visibility?: number;
  rain?: { "1h"?: number };
  dt: number;
};

type OpenWeatherForecastResponse = {
  list: Array<{
    dt: number;
    main: { temp: number; humidity: number };
    wind: { speed: number };
    rain?: { "3h"?: number };
    pop?: number;
  }>;
};

export class OpenWeatherProvider implements WeatherProvider {
  name = "OpenWeatherMap";

  async fetchByCoordinates(lat: number, lon: number): Promise<ProviderWeatherData> {
    if (!env.OPENWEATHER_API_KEY) {
      throw new Error("OPENWEATHER_API_KEY nao configurada");
    }

    const currentUrl = "https://api.openweathermap.org/data/2.5/weather";
    const forecastUrl = "https://api.openweathermap.org/data/2.5/forecast";

    const [currentResponse, forecastResponse] = await Promise.all([
      axios.get<OpenWeatherCurrentResponse>(currentUrl, {
        params: {
          lat,
          lon,
          appid: env.OPENWEATHER_API_KEY,
          units: "metric",
          lang: "pt_br"
        }
      }),
      axios.get<OpenWeatherForecastResponse>(forecastUrl, {
        params: {
          lat,
          lon,
          appid: env.OPENWEATHER_API_KEY,
          units: "metric",
          lang: "pt_br"
        }
      })
    ]);

    const current = currentResponse.data;
    const forecastItems = forecastResponse.data.list.slice(0, 12);
    const firstForecast = forecastItems[0];

    const currentRainProbabilityPct = normalizeRainProbabilityPct(
      typeof firstForecast?.pop === "number"
        ? firstForecast.pop * 100
        : estimateRainProbabilityPct(current.rain?.["1h"] ?? 0, current.main.humidity, current.weather[0]?.description)
    );

    return {
      source: this.name,
      current: {
        temperatureC: current.main.temp,
        humidity: current.main.humidity,
        precipitationMm: current.rain?.["1h"] ?? 0,
        rainProbabilityPct: currentRainProbabilityPct,
        windKmh: Number((current.wind.speed * 3.6).toFixed(2)),
        visibilityKm: Number(((current.visibility ?? 10000) / 1000).toFixed(2)),
        condition: current.weather[0]?.description ?? "Sem descricao",
        observedAt: dayjs.unix(current.dt).toISOString()
      },
      forecast: forecastItems.map((item) => {
        const precipitationMm = Number(((item.rain?.["3h"] ?? 0) / 3).toFixed(2));

        return {
          timestamp: dayjs.unix(item.dt).toISOString(),
          temperatureC: item.main.temp,
          precipitationMm,
          rainProbabilityPct: normalizeRainProbabilityPct(
            typeof item.pop === "number" ? item.pop * 100 : estimateRainProbabilityPct(precipitationMm, item.main.humidity)
          ),
          windKmh: Number((item.wind.speed * 3.6).toFixed(2)),
          humidity: item.main.humidity
        };
      })
    };
  }
}

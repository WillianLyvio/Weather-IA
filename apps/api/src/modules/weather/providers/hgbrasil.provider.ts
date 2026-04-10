import axios from "axios";
import dayjs from "dayjs";
import { env } from "../../../config/env";
import { estimateRainProbabilityPct, normalizeRainProbabilityPct } from "../rain-probability";
import { ProviderWeatherData, WeatherProvider } from "../weather.types";

type HgForecastItem = {
  date?: string;
  max?: number;
  min?: number;
  rain_probability?: number;
};

type HgResponse = {
  results?: {
    temp?: number;
    humidity?: number;
    wind_speedy?: string;
    description?: string;
    condition_slug?: string;
    rain?: number;
    forecast?: HgForecastItem[];
  };
};

function parseWindKmh(windSpeedy?: string): number {
  if (!windSpeedy) {
    return 0;
  }
  const match = windSpeedy.match(/([0-9]+(?:[.,][0-9]+)?)/);
  if (!match) {
    return 0;
  }
  return Number(match[1].replace(",", "."));
}

export class HgBrasilProvider implements WeatherProvider {
  name = "HG Brasil";

  async fetchByCoordinates(lat: number, lon: number): Promise<ProviderWeatherData> {
    if (!env.HGBRASIL_API_KEY) {
      throw new Error("HGBRASIL_API_KEY nao configurada");
    }

    const response = await axios.get<HgResponse>("https://api.hgbrasil.com/weather", {
      params: {
        key: env.HGBRASIL_API_KEY,
        lat,
        lon,
        user_ip: "remote"
      }
    });

    const results = response.data.results;
    if (!results) {
      throw new Error("Resposta da HG Brasil sem dados de clima");
    }

    const precipitation = Number(results.rain ?? 0);
    const now = dayjs();
    const firstForecast = results.forecast?.[0];
    const currentRainProbabilityPct = normalizeRainProbabilityPct(
      firstForecast?.rain_probability ??
        estimateRainProbabilityPct(results.rain, results.humidity, results.description ?? results.condition_slug)
    );

    const forecast = (results.forecast ?? []).slice(0, 8).map((item, index) => {
      const baseTemp =
        typeof item.max === "number" && typeof item.min === "number" ? (item.max + item.min) / 2 : results.temp ?? 0;
      const rainProbabilityPct = normalizeRainProbabilityPct(
        item.rain_probability ?? estimateRainProbabilityPct(undefined, results.humidity)
      );

      return {
        timestamp: now.add(index + 1, "hour").toISOString(),
        temperatureC: baseTemp,
        precipitationMm: Number((((item.rain_probability ?? 0) / 100) * 10).toFixed(2)),
        rainProbabilityPct,
        windKmh: parseWindKmh(results.wind_speedy),
        humidity: results.humidity ?? 0
      };
    });

    return {
      source: this.name,
      current: {
        temperatureC: Number(results.temp ?? 0),
        humidity: Number(results.humidity ?? 0),
        precipitationMm: Number.isFinite(precipitation) ? precipitation : 0,
        rainProbabilityPct: currentRainProbabilityPct,
        windKmh: parseWindKmh(results.wind_speedy),
        visibilityKm: 8,
        condition: results.description ?? results.condition_slug ?? "Sem descricao",
        observedAt: now.toISOString()
      },
      forecast
    };
  }
}

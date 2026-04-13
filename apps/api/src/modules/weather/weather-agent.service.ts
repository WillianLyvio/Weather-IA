import type { WeatherCurrent } from "@nro-weather/shared";
import type { AgentProviderAttempt, ProviderWeatherData, WeatherProvider } from "./weather.types";
import { buildWeatherProviders } from "./provider-registry";

type AgentResult = {
  weather: ProviderWeatherData;
  attempts: AgentProviderAttempt[];
};

export type AgentInternetComparisonAttempt = AgentProviderAttempt & {
  current?: WeatherCurrent;
  source?: string;
};

type AgentInternetComparisonResult = {
  checkedAt: string;
  attempts: AgentInternetComparisonAttempt[];
};

const providerChain: WeatherProvider[] = buildWeatherProviders();

export async function fetchWeatherWithRealtimeAgent(lat: number, lon: number): Promise<AgentResult> {
  const attempts: AgentProviderAttempt[] = [];

  for (const provider of providerChain) {
    const startedAt = Date.now();
    try {
      const weather = await provider.fetchByCoordinates(lat, lon);
      attempts.push({
        provider: provider.name,
        status: "ok",
        latencyMs: Date.now() - startedAt
      });
      return { weather, attempts };
    } catch (error) {
      attempts.push({
        provider: provider.name,
        status: "error",
        latencyMs: Date.now() - startedAt,
        error: (error as Error).message
      });
    }
  }

  const summary = attempts.map((attempt) => `${attempt.provider}: ${attempt.error ?? "erro"}`).join(" | ");
  throw new Error(`Agente de clima sem resposta em tempo real. ${summary}`);
}

export async function fetchWeatherComparisonFromInternetAgent(
  lat: number,
  lon: number
): Promise<AgentInternetComparisonResult> {
  const attempts = await Promise.all(
    providerChain.map(async (provider): Promise<AgentInternetComparisonAttempt> => {
      const startedAt = Date.now();
      try {
        const weather = await provider.fetchByCoordinates(lat, lon);
        return {
          provider: provider.name,
          status: "ok",
          latencyMs: Date.now() - startedAt,
          current: weather.current,
          source: weather.source
        };
      } catch (error) {
        return {
          provider: provider.name,
          status: "error",
          latencyMs: Date.now() - startedAt,
          error: (error as Error).message
        };
      }
    })
  );

  return {
    checkedAt: new Date().toISOString(),
    attempts
  };
}

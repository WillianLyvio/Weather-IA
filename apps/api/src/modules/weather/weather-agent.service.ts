import type { AgentProviderAttempt, ProviderWeatherData, WeatherProvider } from "./weather.types";
import { HgBrasilProvider } from "./providers/hgbrasil.provider";
import { OpenMeteoProvider } from "./providers/openmeteo.provider";
import { OpenWeatherProvider } from "./providers/openweather.provider";

type AgentResult = {
  weather: ProviderWeatherData;
  attempts: AgentProviderAttempt[];
};

const providerChain: WeatherProvider[] = [
  new OpenWeatherProvider(),
  new HgBrasilProvider(),
  new OpenMeteoProvider()
];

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

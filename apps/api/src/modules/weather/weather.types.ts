import type { WeatherCurrent, WeatherForecastHour } from "@nro-weather/shared";

export interface ProviderWeatherData {
  source: string;
  current: WeatherCurrent;
  forecast: WeatherForecastHour[];
}

export interface WeatherProvider {
  name: string;
  fetchByCoordinates(lat: number, lon: number): Promise<ProviderWeatherData>;
}

export interface AgentProviderAttempt {
  provider: string;
  status: "ok" | "error";
  latencyMs: number;
  error?: string;
}

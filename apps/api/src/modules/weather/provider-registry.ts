import type { WeatherProvider } from "./weather.types";
import { HgBrasilProvider } from "./providers/hgbrasil.provider";
import { OpenMeteoProvider } from "./providers/openmeteo.provider";
import { OpenWeatherProvider } from "./providers/openweather.provider";

export function buildWeatherProviders(): WeatherProvider[] {
  return [new OpenWeatherProvider(), new HgBrasilProvider(), new OpenMeteoProvider()];
}

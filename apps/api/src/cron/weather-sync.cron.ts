import cron from "node-cron";
import { env } from "../config/env";
import { syncWeatherForAllRoadPoints } from "../modules/weather/weather.service";
import { logSystem } from "../utils/system-log";

export function startWeatherSyncCron() {
  if (!env.cronEnabled) {
    console.log("Cron de clima desabilitado por configuração.");
    return;
  }

  cron.schedule(env.WEATHER_SYNC_CRON, async () => {
    try {
      const result = await syncWeatherForAllRoadPoints();
      await logSystem("info", "weather-cron", "Sincronização concluída", result);
      console.log(
        `[weather-cron] total=${result.total} success=${result.success} failed=${result.failed}`
      );
    } catch (error) {
      await logSystem("error", "weather-cron", "Falha na sincronização", {
        error: (error as Error).message
      });
      console.error("[weather-cron] erro:", error);
    }
  });
}

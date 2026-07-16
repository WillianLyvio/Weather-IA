import { pool } from "./pool";
import { importPreviousMonthHistoricalWeather } from "../modules/weather/openmeteo-history-import.service";
import { logSystem } from "../utils/system-log";

async function runImport() {
  try {
    const summary = await importPreviousMonthHistoricalWeather();
    await logSystem("info", "weather-history-import", "Importacao historica do mes anterior concluida", { summary });
    console.log(JSON.stringify(summary, null, 2));
  } catch (error) {
    console.error("Falha ao importar historico do mes anterior:", error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runImport();

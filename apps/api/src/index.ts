import { app } from "./app";
import { env } from "./config/env";
import { pool } from "./db/pool";
import { startWeatherSyncCron } from "./cron/weather-sync.cron";

async function bootstrap() {
  try {
    await pool.query("SELECT 1");
    console.log("Conectado ao PostgreSQL.");

    app.listen(env.PORT, () => {
      console.log(`API rodando na porta ${env.PORT}`);
    });

    startWeatherSyncCron();
  } catch (error) {
    console.error("Falha ao iniciar aplicação:", error);
    process.exit(1);
  }
}

bootstrap();

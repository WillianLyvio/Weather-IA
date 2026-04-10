import { pool } from "../db/pool";

type LogLevel = "info" | "warn" | "error";

export async function logSystem(
  level: LogLevel,
  module: string,
  message: string,
  metadata: Record<string, unknown> = {}
) {
  try {
    await pool.query(
      `INSERT INTO system_logs (level, module, message, metadata)
       VALUES ($1, $2, $3, $4::jsonb)`,
      [level, module, message, JSON.stringify(metadata)]
    );
  } catch {
    // Evita quebrar o fluxo principal por falha de logging.
  }
}

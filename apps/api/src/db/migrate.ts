import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pool } from "./pool";

async function runMigration() {
  const schemaPath = join(__dirname, "schema.sql");
  const sql = readFileSync(schemaPath, "utf-8");

  try {
    await pool.query(sql);
    console.log("Migração aplicada com sucesso.");
  } catch (error) {
    console.error("Falha ao aplicar migração:", error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runMigration();

import type { ApiInfrastructureStatusResponse } from "@nro-weather/shared";
import { Router } from "express";
import { env } from "../../config/env";
import { pool } from "../../db/pool";
import { authRequired, roleRequired } from "../../middlewares/auth.middleware";

export const systemRouter = Router();

systemRouter.use(authRequired);
systemRouter.use(roleRequired(["ADMIN"]));

systemRouter.get("/status", async (_req, res) => {
  const dbStartedAt = Date.now();
  const database: ApiInfrastructureStatusResponse["database"] = {
    status: "offline",
    latencyMs: null
  };

  try {
    await pool.query("SELECT 1");
    database.status = "online";
    database.latencyMs = Date.now() - dbStartedAt;
  } catch (error) {
    database.error = (error as Error).message;
  }

  const payload: ApiInfrastructureStatusResponse = {
    generatedAt: new Date().toISOString(),
    api: {
      status: "online",
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      port: env.PORT
    },
    database
  };

  return res.json(payload);
});

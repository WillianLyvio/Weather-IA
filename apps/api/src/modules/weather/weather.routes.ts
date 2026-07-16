import { Router } from "express";
import { z } from "zod";
import { authRequired, roleRequired } from "../../middlewares/auth.middleware";
import {
  createWeatherSnapshot,
  getCachedWeatherByLocation,
  getObservationHistory,
  syncWeatherForAllRoadPoints
} from "./weather.service";
import { generateWeatherPointPdf } from "./weather-pdf.service";
import { getRoadReferenceByLocation } from "../road/road.service";
import { compareWeatherProvidersAtLocation, getRoadSynopticOverview } from "./weather-analytics.service";
import { getDroughtFireRiskLocations, getFireRiskCorridorMap } from "./drought-fire-risk.service";
import { generateFireRiskCorridorPdf } from "./fire-risk-pdf.service";
import {
  getIncreasingRainProbabilityAlerts,
  getPreviousMonthHistoricalSummary,
  importPreviousMonthHistoricalWeather
} from "./openmeteo-history-import.service";

const querySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180)
});

const historySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "startDate deve estar em YYYY-MM-DD").optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "endDate deve estar em YYYY-MM-DD").optional(),
  eventType: z.string().optional(),
  segmentId: z.string().uuid().optional()
});

const synopticQuerySchema = z.object({
  maxDistanceKm: z.coerce.number().min(5).max(150).default(35)
});

const rainAlertQuerySchema = z.object({
  thresholdPct: z.coerce.number().min(1).max(100).default(40),
  lookbackHours: z.coerce.number().int().min(1).max(72).default(12)
});

const droughtFireRiskQuerySchema = z.object({
  lookbackDays: z.coerce.number().int().min(1).max(180).default(30),
  limit: z.coerce.number().int().min(1).max(100).default(30)
});

const fireRiskCorridorQuerySchema = z.object({
  lookbackDays: z.coerce.number().int().min(1).max(180).default(30),
  bufferKm: z.coerce.number().min(0.05).max(10).default(0.2)
});

const fireRiskCorridorPdfQuerySchema = fireRiskCorridorQuerySchema.extend({
  segmentId: z.string().uuid().optional()
});

export const weatherRouter = Router();

weatherRouter.use(authRequired);

async function handleRealtimeQuery(lat: number, lon: number) {
  try {
    return await createWeatherSnapshot(lat, lon);
  } catch (error) {
    const cached = await getCachedWeatherByLocation(lat, lon);
    if (cached) {
      return {
        ...cached,
        warning:
          "Agente em tempo real sem retorno imediato. Exibindo ultimo dado salvo para o trecho consultado."
      };
    }
    throw error;
  }
}

weatherRouter.get("/agent/realtime", async (req, res, next) => {
  try {
    const query = querySchema.parse(req.query);
    const [data, roadReference] = await Promise.all([
      handleRealtimeQuery(query.lat, query.lon),
      getRoadReferenceByLocation(query.lat, query.lon)
    ]);
    return res.json({ ...data, roadReference: roadReference ?? undefined });
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/agent/realtime/export/pdf", async (req, res, next) => {
  try {
    const query = querySchema.parse(req.query);
    const [data, roadReference] = await Promise.all([
      handleRealtimeQuery(query.lat, query.lon),
      getRoadReferenceByLocation(query.lat, query.lon)
    ]);

    const pdf = await generateWeatherPointPdf({
      lat: query.lat,
      lon: query.lon,
      weather: data,
      pointName: roadReference?.segmentName,
      kmMarker: roadReference?.kmReference ?? undefined,
      roadReference: roadReference ?? undefined
    });

    const fileName = `boletim-meteorologico-ponto-${new Date().toISOString().slice(0, 10)}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    return res.send(pdf);
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/point", async (req, res, next) => {
  try {
    const query = querySchema.parse(req.query);
    const [data, roadReference] = await Promise.all([
      handleRealtimeQuery(query.lat, query.lon),
      getRoadReferenceByLocation(query.lat, query.lon)
    ]);
    return res.json({ ...data, roadReference: roadReference ?? undefined });
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/providers/comparison", async (req, res, next) => {
  try {
    const query = querySchema.parse(req.query);
    const data = await compareWeatherProvidersAtLocation(query.lat, query.lon);
    return res.json(data);
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/road/synoptic", async (req, res, next) => {
  try {
    const query = synopticQuerySchema.parse(req.query);
    const data = await getRoadSynopticOverview(query.maxDistanceKm);
    return res.json(data);
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/history", async (req, res, next) => {
  try {
    const query = historySchema.parse(req.query);
    const rows = await getObservationHistory(query);
    return res.json({ rows });
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/history/previous-month/summary", roleRequired(["ADMIN", "SUPERVISOR"]), async (_req, res, next) => {
  try {
    const summary = await getPreviousMonthHistoricalSummary();
    return res.json(summary);
  } catch (error) {
    return next(error);
  }
});

weatherRouter.post("/history/import-previous-month", roleRequired(["ADMIN", "SUPERVISOR"]), async (_req, res, next) => {
  try {
    const summary = await importPreviousMonthHistoricalWeather();
    return res.json(summary);
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/rain-probability-alerts", async (req, res, next) => {
  try {
    const query = rainAlertQuerySchema.parse(req.query);
    const alerts = await getIncreasingRainProbabilityAlerts(query.thresholdPct, query.lookbackHours);
    return res.json(alerts);
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/drought-fire-risks", async (req, res, next) => {
  try {
    const query = droughtFireRiskQuerySchema.parse(req.query);
    const risks = await getDroughtFireRiskLocations(query.lookbackDays, query.limit);
    return res.json(risks);
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/fire-risk-corridor", async (req, res, next) => {
  try {
    const query = fireRiskCorridorQuerySchema.parse(req.query);
    const map = await getFireRiskCorridorMap(query.bufferKm, query.lookbackDays);
    return res.json(map);
  } catch (error) {
    return next(error);
  }
});

weatherRouter.get("/fire-risk-corridor/export/pdf", async (req, res, next) => {
  try {
    const query = fireRiskCorridorPdfQuerySchema.parse(req.query);
    const map = await getFireRiskCorridorMap(query.bufferKm, query.lookbackDays);
    const pdf = await generateFireRiskCorridorPdf({
      map,
      segmentId: query.segmentId
    });

    const fileName = `boletim-risco-queimadas-${new Date().toISOString().slice(0, 10)}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    return res.send(pdf);
  } catch (error) {
    return next(error);
  }
});

weatherRouter.post("/sync", roleRequired(["ADMIN", "SUPERVISOR"]), async (_req, res, next) => {
  try {
    const result = await syncWeatherForAllRoadPoints();
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

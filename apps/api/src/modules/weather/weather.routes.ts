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

const querySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180)
});

const historySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  eventType: z.string().optional(),
  segmentId: z.string().uuid().optional()
});

const synopticQuerySchema = z.object({
  maxDistanceKm: z.coerce.number().min(5).max(150).default(35)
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

weatherRouter.post("/sync", roleRequired(["ADMIN", "SUPERVISOR"]), async (_req, res, next) => {
  try {
    const result = await syncWeatherForAllRoadPoints();
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

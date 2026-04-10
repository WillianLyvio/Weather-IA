import { Router } from "express";
import { z } from "zod";
import { authRequired } from "../../middlewares/auth.middleware";
import { getFutureForecastByLocation } from "./forecast.service";

const monthlyForecastQuerySchema = z
  .object({
    months: z.coerce.number().int().min(1).max(10).default(6),
    pointId: z.string().uuid().optional(),
    municipality: z.string().trim().min(2).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional()
  })
  .superRefine((query, context) => {
    const hasPoint = Boolean(query.pointId);
    const hasMunicipality = Boolean(query.municipality);
    const hasLat = typeof query.lat === "number";
    const hasLon = typeof query.lon === "number";
    const hasCoordinates = hasLat && hasLon;

    if (hasLat !== hasLon) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe lat e lon juntos para consulta por mapa."
      });
    }

    if (!hasPoint && !hasMunicipality && !hasCoordinates) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe municipio, pointId ou coordenadas para gerar previsao futura."
      });
    }
  });

export const forecastRouter = Router();

forecastRouter.use(authRequired);

forecastRouter.get("/monthly", async (req, res, next) => {
  try {
    const query = monthlyForecastQuerySchema.parse(req.query);
    const data = await getFutureForecastByLocation(query);
    return res.json(data);
  } catch (error) {
    return next(error);
  }
});

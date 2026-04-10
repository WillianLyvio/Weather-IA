import { Router } from "express";
import { z } from "zod";
import { authRequired } from "../../middlewares/auth.middleware";
import { pool } from "../../db/pool";
import { getRoadReferenceByLocation } from "./road.service";

export const roadRouter = Router();

roadRouter.use(authRequired);

const referenceQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180)
});

roadRouter.get("/points", async (_req, res, next) => {
  try {
    const result = await pool.query(
       `SELECT
         id,
         name,
         km_marker::double precision AS "kmMarker",
         is_critical AS "isCritical",
         point_type AS "pointType",
         highway_code AS "highwayCode",
         ST_Y(location) AS lat,
         ST_X(location) AS lon
       FROM road_points
       ORDER BY km_marker`
    );
    return res.json({ points: result.rows });
  } catch (error) {
    return next(error);
  }
});

roadRouter.get("/segments", async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT
         id,
         name,
         description,
         highway_code AS "highwayCode",
         km_start::double precision AS "kmStart",
         km_end::double precision AS "kmEnd",
         ST_AsGeoJSON(geom)::jsonb AS geometry
       FROM road_segments
       ORDER BY highway_code ASC, km_start ASC, created_at ASC`
    );
    return res.json({ segments: result.rows });
  } catch (error) {
    return next(error);
  }
});

roadRouter.get("/reference", async (req, res, next) => {
  try {
    const query = referenceQuerySchema.parse(req.query);
    const reference = await getRoadReferenceByLocation(query.lat, query.lon);
    return res.json({ reference });
  } catch (error) {
    return next(error);
  }
});

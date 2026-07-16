import { Router } from "express";
import { z } from "zod";
import { authRequired, roleRequired } from "../../middlewares/auth.middleware";
import { getDashboardOverview } from "./dashboard.service";

const schema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "startDate deve estar em YYYY-MM-DD").optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "endDate deve estar em YYYY-MM-DD").optional()
});

export const dashboardRouter = Router();

dashboardRouter.use(authRequired, roleRequired(["ADMIN", "SUPERVISOR", "VISUALIZADOR"]));

dashboardRouter.get("/overview", async (req, res, next) => {
  try {
    const query = schema.parse(req.query);
    const data = await getDashboardOverview(query.startDate, query.endDate);
    return res.json(data);
  } catch (error) {
    return next(error);
  }
});

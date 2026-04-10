import { Router } from "express";
import { z } from "zod";
import { authRequired, roleRequired } from "../../middlewares/auth.middleware";
import { getDashboardOverview } from "./dashboard.service";

const schema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional()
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

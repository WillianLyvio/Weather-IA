import { Router } from "express";
import { z } from "zod";
import { authRequired, roleRequired } from "../../middlewares/auth.middleware";
import {
  buildReportData,
  generateReportExcel,
  generateReportPdf,
  ReportFilters
} from "./report.service";

const reportFiltersSchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  eventType: z.string().optional(),
  segmentId: z.string().uuid().optional()
});

function parseFilters(query: unknown): ReportFilters {
  return reportFiltersSchema.parse(query);
}

export const reportsRouter = Router();

reportsRouter.use(authRequired, roleRequired(["ADMIN", "SUPERVISOR"]));

reportsRouter.get("/", async (req, res, next) => {
  try {
    const filters = parseFilters(req.query);
    const report = await buildReportData(filters);
    return res.json(report);
  } catch (error) {
    return next(error);
  }
});

reportsRouter.get("/export/pdf", async (req, res, next) => {
  try {
    const filters = parseFilters(req.query);
    const pdf = await generateReportPdf(filters);
    const fileName = `relatorio-climatico-${new Date().toISOString().slice(0, 10)}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    return res.send(pdf);
  } catch (error) {
    return next(error);
  }
});

reportsRouter.get("/export/excel", async (req, res, next) => {
  try {
    const filters = parseFilters(req.query);
    const excel = await generateReportExcel(filters);
    const fileName = `relatorio-climatico-${new Date().toISOString().slice(0, 10)}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    return res.send(excel);
  } catch (error) {
    return next(error);
  }
});

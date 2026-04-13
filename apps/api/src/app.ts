import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";
import { authLimiter, apiLimiter } from "./middlewares/rate-limit.middleware";
import { authRouter } from "./modules/auth/auth.routes";
import { usersRouter } from "./modules/users/users.routes";
import { weatherRouter } from "./modules/weather/weather.routes";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes";
import { reportsRouter } from "./modules/reports/report.routes";
import { roadRouter } from "./modules/road/road.routes";
import { forecastRouter } from "./modules/forecast/forecast.routes";
import { systemRouter } from "./modules/system/system.routes";

export const app = express();

app.use(
  cors({
    origin: env.CORS_ORIGIN.split(",").map((origin) => origin.trim()),
    credentials: true
  })
);
app.use(helmet());
app.use(morgan("dev"));
app.use(express.json({ limit: "2mb" }));
app.use(apiLimiter); // Rate limiting global

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "nro-weather-api",
    timestamp: new Date().toISOString()
  });
});

app.use("/api/auth", authLimiter, authRouter);
app.use("/api/users", usersRouter);
app.use("/api/weather", weatherRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/reports", reportsRouter);
app.use("/api/road", roadRouter);
app.use("/api/forecast", forecastRouter);
app.use("/api/system", systemRouter);

app.use(notFoundHandler);
app.use(errorHandler);

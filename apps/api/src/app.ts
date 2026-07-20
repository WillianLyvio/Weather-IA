import cors from "cors";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import axios from "axios";
import { env } from "./config/env";
import { helmetConfig } from "./config/helmet";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";
import { apiLimiter } from "./middlewares/rate-limit.middleware";
import { csrfTokenGenerator, csrfTokenValidator, secureCookieConfig } from "./middlewares/csrf.middleware";
import { authRouter } from "./modules/auth/auth.routes";
import { usersRouter } from "./modules/users/users.routes";
import { weatherRouter } from "./modules/weather/weather.routes";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes";
import { reportsRouter } from "./modules/reports/report.routes";
import { roadRouter } from "./modules/road/road.routes";
import { forecastRouter } from "./modules/forecast/forecast.routes";
import { systemRouter } from "./modules/system/system.routes";

export const app = express();
axios.defaults.timeout = 10_000;

// Segurança: Helmet com configuração robusta
app.use(helmet(helmetConfig));

// CORS com credenciais
app.use(
  cors({
    origin: env.CORS_ORIGIN.split(",").map((origin) => origin.trim()),
    credentials: true,
    optionsSuccessStatus: 200
  })
);

// Logging
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

// Parsing
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// Segurança: CSRF e cookies
app.use(secureCookieConfig);
app.use(csrfTokenGenerator);
app.use(csrfTokenValidator);

// Rate limiting global
app.use(apiLimiter);

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "agroclima-brasil-api",
    timestamp: new Date().toISOString()
  });
});

app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/weather", weatherRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/reports", reportsRouter);
app.use("/api/road", roadRouter);
app.use("/api/forecast", forecastRouter);
app.use("/api/system", systemRouter);

app.use(notFoundHandler);
app.use(errorHandler);

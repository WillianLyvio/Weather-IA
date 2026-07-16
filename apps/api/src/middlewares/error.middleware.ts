import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { logSystem } from "../utils/system-log";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ message: `Rota não encontrada: ${req.method} ${req.originalUrl}` });
}

export async function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  if (error instanceof ZodError) {
    return res.status(400).json({
      message: "Dados inválidos.",
      errors: error.flatten().fieldErrors
    });
  }

  const normalizedError = error instanceof Error ? error : new Error("Erro desconhecido");
  await logSystem("error", "api", normalizedError.message, {
    path: req.originalUrl,
    method: req.method,
    name: normalizedError.name
  });

  return res.status(500).json({
    message: "Erro interno do servidor."
  });
}

import { NextFunction, Request, Response } from "express";
import type { UserRole } from "@nro-weather/shared";
import { verifyToken } from "../utils/jwt";

export function authRequired(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Token não informado." });
  }

  try {
    const token = authHeader.replace("Bearer ", "").trim();
    const payload = verifyToken(token);
    req.user = {
      id: payload.sub,
      role: payload.role as UserRole,
      email: payload.email,
      name: payload.name
    };
    return next();
  } catch {
    return res.status(401).json({ message: "Token inválido ou expirado." });
  }
}

export function roleRequired(roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ message: "Usuário não autenticado." });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Acesso negado para este perfil." });
    }
    return next();
  };
}

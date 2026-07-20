import { NextFunction, Request, Response } from "express";
import type { UserRole } from "@nro-weather/shared";
import { verifyToken } from "../utils/jwt";
import { pool } from "../db/pool";

export async function authRequired(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.replace("Bearer ", "").trim()
    : req.cookies?.["agroclima-brasil-session"];
  if (!token) {
    return res.status(401).json({ message: "Token não informado." });
  }

  try {
    const payload = verifyToken(token);
    const result = await pool.query<{
      id: string; role: UserRole; email: string; name: string; is_active: boolean; auth_version: number;
    }>(
      `SELECT id, role, email, name, is_active, auth_version FROM users WHERE id = $1`,
      [payload.sub]
    );
    const user = result.rows[0];
    if (!user?.is_active || user.auth_version !== payload.version) {
      return res.status(401).json({ message: "Sessão revogada ou usuário inativo." });
    }
    req.user = {
      id: user.id,
      role: user.role,
      email: user.email,
      name: user.name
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

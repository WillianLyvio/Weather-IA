import jwt from "jsonwebtoken";
import { env } from "../config/env";
import type { AuthUser } from "@nro-weather/shared";

interface JwtPayload {
  sub: string;
  role: string;
  email: string;
  name: string;
  version: number;
}

export function signToken(user: AuthUser, authVersion: number): string {
  const payload: JwtPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
    name: user.name,
    version: authVersion
  };

  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
    algorithm: "HS256",
    issuer: "agroclima-brasil-api",
    audience: "agroclima-brasil-web"
  });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET, {
    algorithms: ["HS256"],
    issuer: "agroclima-brasil-api",
    audience: "agroclima-brasil-web"
  }) as JwtPayload;
}

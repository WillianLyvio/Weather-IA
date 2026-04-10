import jwt from "jsonwebtoken";
import { env } from "../config/env";
import type { AuthUser } from "@nro-weather/shared";

interface JwtPayload {
  sub: string;
  role: string;
  email: string;
  name: string;
}

export function signToken(user: AuthUser): string {
  const payload: JwtPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
    name: user.name
  };

  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"]
  });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

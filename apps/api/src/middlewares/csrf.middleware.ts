import { Request, Response, NextFunction } from "express";
import crypto from "crypto";

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function csrfTokenGenerator(req: Request, res: Response, next: NextFunction) {
  if (!req.headers["x-csrf-token"] && !req.cookies?.["csrf-token"]) {
    const token = generateCsrfToken();
    res.setHeader("X-CSRF-Token", token);
    res.cookie("csrf-token", token, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 24 * 60 * 60 * 1000,
      path: "/"
    });
  }
  next();
}

export function csrfTokenValidator(req: Request, res: Response, next: NextFunction) {
  const unsafeMethods = ["POST", "PUT", "DELETE", "PATCH"];
  if (!unsafeMethods.includes(req.method)) {
    return next();
  }

  const publicRoutes = ["/api/auth/login"];
  if (publicRoutes.includes(req.originalUrl.split("?")[0])) {
    return next();
  }

  // Bearer tokens are not automatically sent by browsers.
  const hasBearerToken = req.headers.authorization?.startsWith("Bearer ");
  if (hasBearerToken) {
    return next();
  }

  const tokenFromHeader = req.headers["x-csrf-token"] as string;
  const tokenFromCookie = req.cookies?.["csrf-token"] as string;

  if (tokenFromHeader && tokenFromCookie && tokenFromHeader === tokenFromCookie) {
    return next();
  }

  return res.status(403).json({
    message: "Token CSRF invalido ou ausente."
  });
}

export function secureCookieConfig(req: Request, res: Response, next: NextFunction) {
  const originalCookie = res.cookie.bind(res);

  (res as any).cookie = function (name: string, val: string, options?: any) {
    options = options || {};
    options.sameSite = options.sameSite || "strict";
    options.secure = process.env.NODE_ENV === "production" || options.secure;
    options.httpOnly = options.httpOnly !== false;
    return originalCookie(name, val, options);
  };

  next();
}

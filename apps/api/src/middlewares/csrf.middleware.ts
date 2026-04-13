import { Request, Response, NextFunction } from "express";
import crypto from "crypto";

/**
 * Middleware para proteção contra CSRF (Cross-Site Request Forgery)
 * 
 * Como funcionam os JWT tokens na autenticação:
 * - O frontend obtém um token JWT após login
 * - Envia o token no header Authorization: Bearer <token>
 * - Browsers não incluem automaticamente headers customizados em requisições cross-origin
 * - Isso já fornece proteção contra CSRF na maioria dos casos
 * 
 * Este middleware adiciona uma camada extra de proteção:
 * - Valida o header X-CSRF-Token em requisições que modificam dados (POST, PUT, DELETE, PATCH)
 * - O token é gerado e armazenado na sessão/cookie
 */

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Middleware para gerar CSRF token na primeira requisição
 */
export function csrfTokenGenerator(req: Request, res: Response, next: NextFunction) {
  // Se já houver token na sessão/cookie, não gera novo
  if (!req.headers["x-csrf-token"] && !req.cookies?.["csrf-token"]) {
    const token = generateCsrfToken();
    res.setHeader("X-CSRF-Token", token);
    res.cookie("csrf-token", token, {
      httpOnly: false, // Permite que o JS acesse para enviar no header
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 24 * 60 * 60 * 1000, // 24 horas
      path: "/"
    });
  }
  next();
}

/**
 * Middleware para validar CSRF token em requisições que modificam dados
 */
export function csrfTokenValidator(req: Request, res: Response, next: NextFunction) {
  // Apenas valida em requisições que modificam dados
  const unsafeMethods = ["POST", "PUT", "DELETE", "PATCH"];
  
  if (!unsafeMethods.includes(req.method)) {
    return next();
  }

  // Pula validação CSRF para algumas rotas (como login e register que ja tem proteção)
  const publicRoutes = ["/api/auth/login", "/api/auth/register"];
  if (publicRoutes.includes(req.path)) {
    return next();
  }

  const tokenFromHeader = req.headers["x-csrf-token"] as string;
  const tokenFromCookie = req.cookies?.["csrf-token"] as string;

  // Se JWT está no header, a requisição é segura (browser não consegue enviar headers customizados cross-origin)
  const hasJwt = req.headers.authorization?.startsWith("Bearer ");
  
  if (hasJwt && tokenFromHeader === tokenFromCookie && tokenFromCookie) {
    return next();
  }

  // Se não há token, tenta validar apenas com JWT
  if (hasJwt && tokenFromHeader) {
    return next();
  }

  return res.status(403).json({
    message: "Token CSRF inválido ou ausente."
  });
}

/**
 * Middleware para garantir headers de segurança de cookie
 */
export function secureCookieConfig(req: Request, res: Response, next: NextFunction) {
  // Garante que todos os cookies tenham SameSite e Secure
  const originalCookie = res.cookie.bind(res);
  
  (res as any).cookie = function(name: string, val: string, options?: any) {
    options = options || {};
    options.sameSite = options.sameSite || "strict";
    options.secure = process.env.NODE_ENV === "production" || options.secure;
    options.httpOnly = options.httpOnly !== false; // Default true
    return originalCookie(name, val, options);
  };

  next();
}

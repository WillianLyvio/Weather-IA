import rateLimit from "express-rate-limit";

/**
 * Rate limiter para endpoints de autenticação
 * Máximo 5 tentativas a cada 15 minutos por IP
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 5, // 5 requisições
  message: {
    message: "Muitas tentativas de login. Tente novamente em 15 minutos."
  },
  standardHeaders: true, // Retorna informação em `RateLimit-*` headers
  skip: (req) => process.env.NODE_ENV === "development"
});

/**
 * Rate limiter global para APIs
 * Máximo 300 requisições a cada 15 minutos por IP
 */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 300, // 300 requisições
  message: {
    message: "Muitas requisições. Tente novamente mais tarde."
  },
  standardHeaders: true,
  skip: (req) => process.env.NODE_ENV === "development"
});

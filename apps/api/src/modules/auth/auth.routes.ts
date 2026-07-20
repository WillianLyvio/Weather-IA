import { Router } from "express";
import { z } from "zod";
import { authRequired } from "../../middlewares/auth.middleware";
import { pool } from "../../db/pool";
import { createUser, toAuthUser, validateCredentials, changePassword, validatePasswordStrength } from "./auth.service";
import { signToken } from "../../utils/jwt";
import { logSystem } from "../../utils/system-log";
import { authLimiter } from "../../middlewares/rate-limit.middleware";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128)
});

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8, "Senha deve ter no minimo 8 caracteres").max(128),
  role: z.enum(["ADMIN", "SUPERVISOR", "VISUALIZADOR"]).default("VISUALIZADOR")
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Senha atual é obrigatória").max(128),
  newPassword: z.string().min(8, "Nova senha deve ter no mínimo 8 caracteres").max(128),
  confirmPassword: z.string().min(1, "Confirmação da senha é obrigatória")
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "As senhas não correspondem",
  path: ["confirmPassword"]
});

export const authRouter = Router();

authRouter.post("/login", authLimiter, async (req, res, next) => {
  try {
    const payload = loginSchema.parse(req.body);
    const authenticated = await validateCredentials(payload.email, payload.password);

    if (!authenticated) {
      await logSystem("warn", "auth", "Falha de login", { email: payload.email.toLowerCase(), ip: req.ip });
      // Mensagem genérica para prevenir enumeração de usuários
      return res.status(401).json({ message: "Email ou senha inválidos." });
    }

    const { authVersion, ...user } = authenticated;
    const token = signToken(user, authVersion);
    res.cookie("agroclima-brasil-session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 15 * 60 * 1000,
      path: "/"
    });
    await logSystem("info", "auth", "Login realizado", { userId: user.id, ip: req.ip });
    return res.json({ user });
  } catch (error) {
    return next(error);
  }
});

authRouter.post("/register", authRequired, async (req, res, next) => {
  try {
    if (req.user?.role !== "ADMIN") {
      return res.status(403).json({ message: "Somente administradores podem criar usuários." });
    }
    const payload = registerSchema.parse(req.body);
    const passwordStrength = validatePasswordStrength(payload.password);
    if (!passwordStrength.valid) {
      return res.status(400).json({
        message: "Senha nao atende aos requisitos de seguranca",
        errors: passwordStrength.errors
      });
    }

    const user = await createUser(payload);
    await logSystem("info", "users", "Usuário criado", { actorId: req.user.id, targetId: user.id, role: user.role });

    return res.status(201).json({
      message: "Usuário criado com sucesso.",
      user
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post("/logout", authRequired, async (req, res) => {
  res.clearCookie("agroclima-brasil-session", { httpOnly: true, sameSite: "strict", path: "/" });
  await logSystem("info", "auth", "Logout realizado", { userId: req.user?.id, ip: req.ip });
  return res.status(204).send();
});

authRouter.get("/me", authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, name, email, role
       FROM users
       WHERE id = $1`,
      [req.user?.id]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }
    return res.json({ user: toAuthUser(result.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

authRouter.post("/change-password", authRequired, async (req, res, next) => {
  try {
    const payload = changePasswordSchema.parse(req.body);
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ message: "Usuário não autenticado." });
    }

    // Valida força da senha antes de processar
    const strengthCheck = validatePasswordStrength(payload.newPassword);
    if (!strengthCheck.valid) {
      return res.status(400).json({
        message: "Senha não atende aos requisitos de segurança",
        errors: strengthCheck.errors
      });
    }

    // Muda a senha
    const result = await changePassword(userId, payload.currentPassword, payload.newPassword);

    if (!result.success) {
      return res.status(400).json({ message: result.message });
    }

    return res.json({ message: result.message });
  } catch (error) {
    return next(error);
  }
});

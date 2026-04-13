import { Router } from "express";
import { z } from "zod";
import { authRequired } from "../../middlewares/auth.middleware";
import { pool } from "../../db/pool";
import { createUser, toAuthUser, validateCredentials, changePassword, validatePasswordStrength } from "./auth.service";
import { signToken, verifyToken } from "../../utils/jwt";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6)
});

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["ADMIN", "SUPERVISOR", "VISUALIZADOR"]).default("VISUALIZADOR")
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Senha atual é obrigatória"),
  newPassword: z.string().min(8, "Nova senha deve ter no mínimo 8 caracteres"),
  confirmPassword: z.string().min(1, "Confirmação da senha é obrigatória")
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "As senhas não correspondem",
  path: ["confirmPassword"]
});

export const authRouter = Router();

authRouter.post("/login", async (req, res, next) => {
  try {
    const payload = loginSchema.parse(req.body);
    const user = await validateCredentials(payload.email, payload.password);

    if (!user) {
      // Mensagem genérica para prevenir enumeração de usuários
      return res.status(401).json({ message: "Email ou senha inválidos." });
    }

    return res.json({
      token: signToken(user),
      user
    });
  } catch (error) {
    return next(error);
  }
});

authRouter.post("/register", async (req, res, next) => {
  try {
    const payload = registerSchema.parse(req.body);
    const countResult = await pool.query<{ count: string }>("SELECT COUNT(*)::text AS count FROM users");
    const usersCount = Number(countResult.rows[0].count);

    if (usersCount > 0) {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Token de administrador obrigatório." });
      }
      const token = authHeader.replace("Bearer ", "").trim();
      let decoded;
      try {
        decoded = verifyToken(token);
      } catch {
        return res.status(401).json({ message: "Token inválido." });
      }
      if (decoded.role !== "ADMIN") {
        return res.status(403).json({ message: "Somente administradores podem criar usuários." });
      }
    }

    const user = await createUser(payload);

    return res.status(201).json({
      message: "Usuário criado com sucesso.",
      user
    });
  } catch (error) {
    return next(error);
  }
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

import { Router } from "express";
import { z } from "zod";
import { authRequired } from "../../middlewares/auth.middleware";
import { pool } from "../../db/pool";
import { createUser, toAuthUser, validateCredentials } from "./auth.service";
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

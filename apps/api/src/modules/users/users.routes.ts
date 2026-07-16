import { Router } from "express";
import { z } from "zod";
import { authRequired, roleRequired } from "../../middlewares/auth.middleware";
import { pool } from "../../db/pool";
import { hashPassword } from "../../utils/password";
import { validatePasswordStrength } from "../auth/auth.service";
import { logSystem } from "../../utils/system-log";

const updateRoleSchema = z.object({
  role: z.enum(["ADMIN", "SUPERVISOR", "VISUALIZADOR"]),
  isActive: z.boolean().optional()
});

const createUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8, "Senha deve ter no minimo 8 caracteres").max(128),
  role: z.enum(["ADMIN", "SUPERVISOR", "VISUALIZADOR"])
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, "Nova senha deve ter no mínimo 8 caracteres").max(128),
  confirmPassword: z.string().min(1, "Confirmação da senha é obrigatória")
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "As senhas não correspondem",
  path: ["confirmPassword"]
});

export const usersRouter = Router();

usersRouter.use(authRequired, roleRequired(["ADMIN"]));

usersRouter.get("/", async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, name, email, role, is_active AS "isActive", created_at AS "createdAt"
       FROM users
       ORDER BY created_at DESC`
    );
    return res.json({ users: result.rows });
  } catch (error) {
    return next(error);
  }
});

usersRouter.post("/", async (req, res, next) => {
  try {
    const payload = createUserSchema.parse(req.body);
    const strengthCheck = validatePasswordStrength(payload.password);
    if (!strengthCheck.valid) {
      return res.status(400).json({
        message: "Senha nao atende aos requisitos de seguranca",
        errors: strengthCheck.errors
      });
    }

    const passwordHash = await hashPassword(payload.password);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, is_active AS "isActive", created_at AS "createdAt"`,
      [payload.name, payload.email.toLowerCase(), passwordHash, payload.role]
    );
    return res.status(201).json({ user: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

usersRouter.patch("/:id", async (req, res, next) => {
  try {
    const payload = updateRoleSchema.parse(req.body);
    const target = await pool.query<{ role: string; is_active: boolean }>(
      `SELECT role, is_active FROM users WHERE id = $1`, [req.params.id]
    );
    if (!target.rows[0]) return res.status(404).json({ message: "Usuário não encontrado." });
    const removesActiveAdmin = target.rows[0].role === "ADMIN" && target.rows[0].is_active &&
      (payload.role !== "ADMIN" || payload.isActive === false);
    if (removesActiveAdmin) {
      const admins = await pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM users WHERE role = 'ADMIN' AND is_active = TRUE`
      );
      if (Number(admins.rows[0].count) <= 1) {
        return res.status(409).json({ message: "Não é permitido remover o último administrador ativo." });
      }
    }
    const result = await pool.query(
      `UPDATE users
       SET role = $2, is_active = COALESCE($3, is_active), auth_version = auth_version + 1
       WHERE id = $1
       RETURNING id, name, email, role, is_active AS "isActive"`,
      [req.params.id, payload.role, payload.isActive]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }

    await logSystem("info", "users", "Perfil ou status alterado", {
      actorId: req.user?.id, targetId: req.params.id, role: payload.role, isActive: payload.isActive
    });
    return res.json({ user: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

usersRouter.post("/:id/reset-password", async (req, res, next) => {
  try {
    const payload = resetPasswordSchema.parse(req.body);
    const strengthCheck = validatePasswordStrength(payload.newPassword);

    if (!strengthCheck.valid) {
      return res.status(400).json({
        message: "Senha não atende aos requisitos de segurança",
        errors: strengthCheck.errors
      });
    }

    const passwordHash = await hashPassword(payload.newPassword);
    const result = await pool.query(
      `UPDATE users
       SET password_hash = $1, auth_version = auth_version + 1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, name, email, role, is_active AS "isActive"`,
      [passwordHash, req.params.id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }

    await logSystem("warn", "users", "Senha redefinida por administrador", {
      actorId: req.user?.id, targetId: req.params.id
    });
    return res.json({ message: "Senha do usuário atualizada com sucesso." });
  } catch (error) {
    return next(error);
  }
});

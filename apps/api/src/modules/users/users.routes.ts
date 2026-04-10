import { Router } from "express";
import { z } from "zod";
import { authRequired, roleRequired } from "../../middlewares/auth.middleware";
import { pool } from "../../db/pool";
import { hashPassword } from "../../utils/password";

const updateRoleSchema = z.object({
  role: z.enum(["ADMIN", "SUPERVISOR", "VISUALIZADOR"]),
  isActive: z.boolean().optional()
});

const createUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["ADMIN", "SUPERVISOR", "VISUALIZADOR"])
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
    const result = await pool.query(
      `UPDATE users
       SET role = $2, is_active = COALESCE($3, is_active)
       WHERE id = $1
       RETURNING id, name, email, role, is_active AS "isActive"`,
      [req.params.id, payload.role, payload.isActive]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }

    return res.json({ user: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

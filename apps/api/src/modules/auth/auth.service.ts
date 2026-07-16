import { pool } from "../../db/pool";
import { comparePassword, hashPassword } from "../../utils/password";
import type { AuthUser, UserRole } from "@nro-weather/shared";

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  password_hash: string;
  is_active: boolean;
  auth_version: number;
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const result = await pool.query<UserRow>(
    `SELECT id, name, email, role, password_hash, is_active, auth_version
     FROM users
     WHERE email = $1`,
    [email.toLowerCase()]
  );
  return result.rows[0] ?? null;
}

export function toAuthUser(user: Pick<UserRow, "id" | "name" | "email" | "role">): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
}

export async function validateCredentials(
  email: string,
  password: string
): Promise<(AuthUser & { authVersion: number }) | null> {
  const user = await findUserByEmail(email);

  if (!user || !user.is_active) {
    return null;
  }

  const matches = await comparePassword(password, user.password_hash);
  if (!matches) {
    return null;
  }

  return { ...toAuthUser(user), authVersion: user.auth_version };
}

export async function createUser(params: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<AuthUser> {
  const passwordHash = await hashPassword(params.password);

  const result = await pool.query<{ id: string; name: string; email: string; role: UserRole }>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role`,
    [params.name.trim(), params.email.toLowerCase(), passwordHash, params.role]
  );

  return result.rows[0];
}

/**
 * Valida força da senha
 * - Mínimo 8 caracteres
 * - Pelo menos 1 letra maiúscula
 * - Pelo menos 1 letra minúscula
 * - Pelo menos 1 número
 * - Pelo menos 1 caractere especial (!@#$%^&*)
 */
export function validatePasswordStrength(password: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (password.length < 8) {
    errors.push("Senha deve ter no mínimo 8 caracteres");
  }
  if (password.length > 128) {
    errors.push("Senha deve ter no máximo 128 caracteres");
  }
  if (!/[A-Z]/.test(password)) {
    errors.push("Senha deve conter pelo menos uma letra maiúscula");
  }
  if (!/[a-z]/.test(password)) {
    errors.push("Senha deve conter pelo menos uma letra minúscula");
  }
  if (!/\d/.test(password)) {
    errors.push("Senha deve conter pelo menos um número");
  }
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    errors.push("Senha deve conter pelo menos um caractere especial (!@#$%^&*...)");
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Altera a senha do usuário
 */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> {
  // Encontra o usuário
  const result = await pool.query<{ password_hash: string }>(
    `SELECT password_hash FROM users WHERE id = $1`,
    [userId]
  );

  if (!result.rows[0]) {
    return { success: false, message: "Usuário não encontrado." };
  }

  // Verifica se a senha atual está correta
  const passwordMatch = await comparePassword(currentPassword, result.rows[0].password_hash);
  if (!passwordMatch) {
    return { success: false, message: "Senha atual inválida." };
  }

  // Valida força da nova senha
  const strengthCheck = validatePasswordStrength(newPassword);
  if (!strengthCheck.valid) {
    return { success: false, message: strengthCheck.errors.join("; ") };
  }

  // Atualiza a senha
  const newPasswordHash = await hashPassword(newPassword);
  await pool.query(
    `UPDATE users SET password_hash = $1, auth_version = auth_version + 1, updated_at = NOW() WHERE id = $2`,
    [newPasswordHash, userId]
  );

  return { success: true, message: "Senha alterada com sucesso." };
}

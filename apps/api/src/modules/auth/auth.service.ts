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
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const result = await pool.query<UserRow>(
    `SELECT id, name, email, role, password_hash, is_active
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

export async function validateCredentials(email: string, password: string): Promise<AuthUser | null> {
  const user = await findUserByEmail(email);

  if (!user || !user.is_active) {
    return null;
  }

  const matches = await comparePassword(password, user.password_hash);
  if (!matches) {
    return null;
  }

  return toAuthUser(user);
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

"use client";

import { Loader2, Plus } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useCallback } from "react";
import { AppShell } from "../../components/layout/app-shell";
import { ProtectedRoute } from "../../components/layout/protected-route";
import { apiFetch } from "../../lib/api";
import { useAuth } from "../../providers/auth-provider";

type UserItem = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "SUPERVISOR" | "VISUALIZADOR";
  isActive: boolean;
  createdAt: string;
};

export default function UsuariosPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "VISUALIZADOR" as UserItem["role"]
  });

  const loadUsers = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    try {
      const response = await apiFetch<{ users: UserItem[] }>("/users", {}, token ?? undefined);
      setUsers(response.users);
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    if (!token) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await apiFetch(
        "/users",
        {
          method: "POST",
          body: JSON.stringify(form)
        },
        token ?? undefined
      );
      setForm({ name: "", email: "", password: "", role: "VISUALIZADOR" });
      await loadUsers();
    } catch (createError) {
      setError((createError as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function updateRole(userId: string, role: UserItem["role"], isActive: boolean) {
    if (!token) {
      return;
    }
    try {
      await apiFetch(
        `/users/${userId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ role, isActive })
        },
        token ?? undefined
      );
      await loadUsers();
    } catch (roleError) {
      setError((roleError as Error).message);
    }
  }

  return (
    <ProtectedRoute roles={["ADMIN"]}>
      <AppShell>
        <div className="space-y-4">
          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <h1 className="text-xl font-semibold text-nro-navy">Gestão de usuários</h1>
            <p className="mt-1 text-sm text-nro-blue">Administre perfis de acesso ao sistema.</p>

            <form className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5" onSubmit={onCreate}>
              <input
                placeholder="Nome"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                className="rounded-xl border border-nro-blue/20 bg-white px-3 py-2 text-sm"
                required
              />
              <input
                placeholder="E-mail"
                type="email"
                value={form.email}
                onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                className="rounded-xl border border-nro-blue/20 bg-white px-3 py-2 text-sm"
                required
              />
              <input
                placeholder="Senha"
                type="password"
                value={form.password}
                onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
                className="rounded-xl border border-nro-blue/20 bg-white px-3 py-2 text-sm"
                required
              />
              <select
                value={form.role}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, role: event.target.value as UserItem["role"] }))
                }
                className="rounded-xl border border-nro-blue/20 bg-white px-3 py-2 text-sm"
              >
                <option value="ADMIN">ADMIN</option>
                <option value="SUPERVISOR">SUPERVISOR</option>
                <option value="VISUALIZADOR">VISUALIZADOR</option>
              </select>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-nro-blue to-nro-teal px-4 py-2 text-sm font-semibold text-white"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Criar usuário
              </button>
            </form>
          </section>

          {error && (
            <section className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </section>
          )}

          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-nro-blue">Usuários cadastrados</h3>
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-nro-blue">
                <Loader2 className="h-4 w-4 animate-spin" /> carregando...
              </div>
            ) : (
              <div className="overflow-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-xs uppercase text-nro-blue">
                    <tr>
                      <th className="py-2">Nome</th>
                      <th className="py-2">E-mail</th>
                      <th className="py-2">Perfil</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id} className="border-t border-nro-blue/10">
                        <td className="py-2 font-medium text-nro-navy">{user.name}</td>
                        <td className="py-2">{user.email}</td>
                        <td className="py-2">
                          <select
                            className="rounded-lg border border-nro-blue/20 px-2 py-1 text-xs"
                            value={user.role}
                            onChange={(event) =>
                              updateRole(user.id, event.target.value as UserItem["role"], user.isActive)
                            }
                          >
                            <option value="ADMIN">ADMIN</option>
                            <option value="SUPERVISOR">SUPERVISOR</option>
                            <option value="VISUALIZADOR">VISUALIZADOR</option>
                          </select>
                        </td>
                        <td className="py-2">
                          <button
                            type="button"
                            onClick={() => updateRole(user.id, user.role, !user.isActive)}
                            className={`rounded-lg px-2 py-1 text-xs font-semibold ${
                              user.isActive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                            }`}
                          >
                            {user.isActive ? "Ativo" : "Inativo"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

"use client";

import type { ApiInfrastructureStatusResponse } from "@nro-weather/shared";
import { AlertTriangle, Database, Loader2, RefreshCw, ShieldCheck, Server } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "../../components/layout/app-shell";
import { ProtectedRoute } from "../../components/layout/protected-route";
import { apiFetch } from "../../lib/api";
import { useAuth } from "../../providers/auth-provider";

const AUTO_REFRESH_MS = 30 * 1000;

function badgeClass(status: "online" | "offline") {
  if (status === "online") {
    return "border-emerald-200 bg-emerald-100 text-emerald-700";
  }
  return "border-red-200 bg-red-100 text-red-700";
}

export default function StatusApiPage() {
  const { token } = useAuth();
  const [status, setStatus] = useState<ApiInfrastructureStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!token) {
        return;
      }

      const silent = options?.silent ?? false;
      if (!silent) {
        setLoading(true);
        setError(null);
      }

      try {
        const response = await apiFetch<ApiInfrastructureStatusResponse>("/system/status", {}, token);
        setStatus(response);
        setError(null);
      } catch (requestError) {
        setError((requestError as Error).message);
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [token]
  );

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!token) {
      return;
    }

    const intervalId = window.setInterval(() => {
      void loadStatus({ silent: true });
    }, AUTO_REFRESH_MS);

    return () => window.clearInterval(intervalId);
  }, [token, loadStatus]);

  return (
    <ProtectedRoute roles={["ADMIN"]}>
      <AppShell>
        <div className="space-y-4">
          <section className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-xl font-semibold text-nro-navy">Status API</h1>
                <p className="mt-1 text-sm text-nro-blue">
                  Monitoramento administrativo da conexao da API e do banco de dados.
                </p>
                <p className="mt-1 text-xs text-nro-blue">
                  Atualizacao automatica a cada {Math.round(AUTO_REFRESH_MS / 1000)} segundos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => loadStatus()}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl border border-nro-blue/20 bg-white px-3 py-2 text-xs font-semibold text-nro-navy transition hover:border-nro-blue/40 disabled:opacity-70"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                {loading ? "Atualizando..." : "Atualizar agora"}
              </button>
            </div>
          </section>

          {error ? (
            <section className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" />
                {error}
              </p>
            </section>
          ) : null}

          {status ? (
            <section className="grid gap-4 lg:grid-cols-2">
              <article className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
                <div className="mb-3 flex items-center gap-2">
                  <Server className="h-5 w-5 text-nro-blue" />
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-nro-blue">Conexao da API</h2>
                </div>
                <span className={`inline-flex rounded-lg border px-2 py-1 text-xs font-semibold ${badgeClass("online")}`}>
                  ONLINE
                </span>
                <div className="mt-3 space-y-1 text-sm text-nro-navy">
                  <p>
                    <span className="font-semibold">Porta:</span> {status.api.port}
                  </p>
                  <p>
                    <span className="font-semibold">Node:</span> {status.api.nodeVersion}
                  </p>
                  <p>
                    <span className="font-semibold">Uptime:</span> {status.api.uptimeSeconds}s
                  </p>
                </div>
              </article>

              <article className="glass-card rounded-2xl border border-white/70 p-4 shadow-card">
                <div className="mb-3 flex items-center gap-2">
                  <Database className="h-5 w-5 text-nro-blue" />
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-nro-blue">
                    Conexao com Banco de Dados
                  </h2>
                </div>
                <span
                  className={`inline-flex rounded-lg border px-2 py-1 text-xs font-semibold ${badgeClass(status.database.status)}`}
                >
                  {status.database.status.toUpperCase()}
                </span>
                <div className="mt-3 space-y-1 text-sm text-nro-navy">
                  <p>
                    <span className="font-semibold">Latencia:</span>{" "}
                    {typeof status.database.latencyMs === "number" ? `${status.database.latencyMs} ms` : "-"}
                  </p>
                  {status.database.error ? (
                    <p className="text-red-700">
                      <span className="font-semibold">Erro:</span> {status.database.error}
                    </p>
                  ) : (
                    <p className="text-emerald-700">
                      <span className="font-semibold">Validacao:</span> query `SELECT 1` executada com sucesso.
                    </p>
                  )}
                </div>
              </article>
            </section>
          ) : (
            <section className="glass-card rounded-2xl border border-white/70 p-4 text-sm text-nro-blue shadow-card">
              <p className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" />
                Aguardando primeira leitura de status...
              </p>
            </section>
          )}

          {status ? (
            <section className="glass-card rounded-2xl border border-white/70 p-4 text-xs text-nro-blue shadow-card">
              Ultima atualizacao:{" "}
              {new Date(status.generatedAt).toLocaleString("pt-BR", {
                dateStyle: "short",
                timeStyle: "short"
              })}
            </section>
          ) : null}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

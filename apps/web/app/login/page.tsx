"use client";

import { AlertCircle, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { BrandIdentity } from "../../components/ui/brand-identity";
import { ApiError } from "../../lib/api";
import { useAuth } from "../../providers/auth-provider";

export default function LoginPage() {
  const router = useRouter();
  const { login, token, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && token) {
      router.replace("/dashboard");
    }
  }, [token, loading, router]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      router.replace("/dashboard");
    } catch (submitError) {
      if (submitError instanceof ApiError) {
        setError(submitError.message);
      } else {
        setError("Não foi possível autenticar. Tente novamente.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-hero-pattern px-4 py-6 md:grid-cols-[1.1fr_0.9fr] md:px-10">
      <section className="hidden items-center justify-center md:flex">
        <div className="max-w-lg space-y-8">
          <div className="space-y-4">
            <p className="inline-flex rounded-full bg-nro-teal/20 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-nro-teal">
              Monitoramento Operacional
            </p>
            <h1 className="text-5xl font-semibold leading-tight text-nro-navy">
              Plataforma inteligente de clima para a BR-163
            </h1>
            <p className="text-base text-nro-blue">
              Visualize riscos, acompanhe previsão em tempo real e gere relatórios executivos para operação
              da Nova Rota do Oeste.
            </p>
          </div>

          <div className="grid grid-cols-6 gap-2">
            {["#2F509F", "#283272", "#3869B1", "#295BA7", "#13B2AC", "#DBDD3B"].map((color) => (
              <div key={color} className="h-14 rounded-lg" style={{ backgroundColor: color }} />
            ))}
          </div>
        </div>
      </section>

      <section className="flex items-center justify-center">
        <div className="glass-card w-full max-w-md rounded-3xl border border-white/50 p-6 shadow-card md:p-8">
          <div className="mb-6">
            <BrandIdentity />
            <p className="mt-1 text-sm text-nro-blue">Acesso ao painel operacional</p>
          </div>

          <form className="space-y-4" onSubmit={onSubmit}>
            <div>
              <label htmlFor="login-email" className="mb-1 block text-sm font-medium text-nro-navy">
                E-mail
              </label>
              <input
                id="login-email"
                className="w-full rounded-xl border border-nro-blue/20 bg-white px-4 py-3 text-sm text-nro-navy outline-none transition focus:border-nro-teal"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                required
              />
            </div>
            <div>
              <label htmlFor="login-password" className="mb-1 block text-sm font-medium text-nro-navy">
                Senha
              </label>
              <input
                id="login-password"
                className="w-full rounded-xl border border-nro-blue/20 bg-white px-4 py-3 text-sm text-nro-navy outline-none transition focus:border-nro-teal"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                required
              />
            </div>

            {error && (
              <p
                role="alert"
                aria-live="assertive"
                className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                <AlertCircle className="h-4 w-4" />
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-nro-blue to-nro-teal px-4 py-3 text-sm font-semibold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-80"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Entrar no sistema
            </button>
          </form>
        </div>
      </section>

      <div className="md:col-span-2">
        <p className="mt-4 text-center text-xs text-nro-blue/80">
          Copyright {new Date().getFullYear()} Equipe de Eficiencia Operacional NRO, by Willian Gregorio.
        </p>
      </div>
    </div>
  );
}

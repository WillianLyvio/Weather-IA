"use client";

import { UserRole } from "@nro-weather/shared";
import { useRouter } from "next/navigation";
import { PropsWithChildren, useEffect } from "react";
import { useAuth } from "../../providers/auth-provider";

interface ProtectedRouteProps extends PropsWithChildren {
  roles?: UserRole[];
}

export function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const router = useRouter();
  const { user, token, loading } = useAuth();

  useEffect(() => {
    if (loading) {
      return;
    }

    if (!token || !user) {
      router.replace("/login");
      return;
    }

    if (roles && !roles.includes(user.role)) {
      router.replace("/dashboard");
    }
  }, [loading, token, user, roles, router]);

  if (loading || !token || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-hero-pattern">
        <div className="glass-card rounded-2xl border border-white/50 px-6 py-4 text-nro-navy shadow-card">
          Carregando sessão...
        </div>
      </div>
    );
  }

  if (roles && !roles.includes(user.role)) {
    return null;
  }

  return <>{children}</>;
}

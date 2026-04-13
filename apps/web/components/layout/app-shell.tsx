"use client";

import { UserRole } from "@nro-weather/shared";
import clsx from "clsx";
import { BarChart3, CalendarRange, LogOut, MapPinned, Route, Server, Shield, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ComponentType, PropsWithChildren } from "react";
import { useAuth } from "../../providers/auth-provider";
import { BrandIdentity } from "../ui/brand-identity";

type NavItem = {
  label: string;
  href: string;
  roles: UserRole[];
  icon: ComponentType<{ className?: string }>;
};

const navItems: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    roles: ["ADMIN", "SUPERVISOR", "VISUALIZADOR"],
    icon: BarChart3
  },
  {
    label: "Mapa",
    href: "/mapa",
    roles: ["ADMIN", "SUPERVISOR", "VISUALIZADOR"],
    icon: MapPinned
  },
  {
    label: "Previsao Futura",
    href: "/previsao-futura",
    roles: ["ADMIN", "SUPERVISOR", "VISUALIZADOR"],
    icon: CalendarRange
  },
  {
    label: "Status API",
    href: "/status-api",
    roles: ["ADMIN"],
    icon: Server
  },
  {
    label: "Mapa Sinoptico",
    href: "/mapa-sinoptico",
    roles: ["ADMIN", "SUPERVISOR", "VISUALIZADOR"],
    icon: Route
  },
  {
    label: "Relatórios",
    href: "/relatorios",
    roles: ["ADMIN", "SUPERVISOR"],
    icon: Shield
  },
  {
    label: "Usuários",
    href: "/usuarios",
    roles: ["ADMIN"],
    icon: Users
  }
];

export function AppShell({ children }: PropsWithChildren) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-hero-pattern">
      <header className="border-b border-nro-blue/20 bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1700px] items-center justify-between px-4 py-4 md:px-8">
          <BrandIdentity compact />

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm font-semibold text-nro-navy">{user?.name}</p>
              <p className="text-xs uppercase tracking-wide text-nro-blue">{user?.role}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="rounded-xl bg-nro-navy px-3 py-2 text-xs font-semibold text-white transition hover:bg-nro-blue"
            >
              <span className="flex items-center gap-2">
                <LogOut className="h-4 w-4" />
                Sair
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1700px] gap-6 px-4 py-6 md:grid-cols-[250px_1fr] md:px-8">
        <aside className="glass-card rounded-2xl border border-white/60 p-3 shadow-card">
          <nav className="space-y-1">
            {navItems
              .filter((item) => (user ? item.roles.includes(user.role) : false))
              .map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={clsx(
                      "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition",
                      active
                        ? "bg-gradient-to-r from-nro-blue to-nro-teal text-white shadow"
                        : "text-nro-navy hover:bg-nro-sky/10"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
          </nav>
        </aside>

        <main className="animated-fade">{children}</main>
      </div>

      <footer className="px-4 pb-4 md:px-8">
        <p className="text-center text-xs text-nro-blue/80">
          Copyright {currentYear} Equipe de Eficiencia Operacional NRO, by Willian Gregorio.
        </p>
      </footer>
    </div>
  );
}

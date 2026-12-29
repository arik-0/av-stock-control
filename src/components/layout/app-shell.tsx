"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  CalendarClock,
  LayoutDashboard,
  LogOut,
  Plus,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/actions/auth-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/types/database";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  matchPrefixes?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Inicio", shortLabel: "Inicio", icon: LayoutDashboard },
  {
    href: "/shows",
    label: "Eventos",
    shortLabel: "Eventos",
    icon: CalendarClock,
    matchPrefixes: ["/shows", "/eventos"],
  },
  {
    href: "/inventario",
    label: "Inventario",
    shortLabel: "Stock",
    icon: Boxes,
    matchPrefixes: ["/inventario"],
  },
  {
    href: "/taller",
    label: "Taller y Log",
    shortLabel: "Taller",
    icon: Wrench,
    matchPrefixes: ["/taller"],
  },
  {
    href: "/admin/usuarios",
    label: "Usuarios",
    shortLabel: "Usuarios",
    icon: Users,
    adminOnly: true,
    matchPrefixes: ["/admin/usuarios"],
  },
];

export function AppShell({
  user,
  appMode,
  children,
}: {
  user: Profile;
  appMode: "supabase" | "demo";
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === "admin");

  const isActive = (item: NavItem) => {
    if (item.href === "/") return pathname === "/";
    return (item.matchPrefixes ?? [item.href]).some((prefix) =>
      pathname.startsWith(prefix)
    );
  };

  return (
    <div className="flex min-h-screen bg-background text-white">
      {/* Sidebar Desktop */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col border-r border-border bg-card">
        <div className="flex h-16 items-center gap-3 border-b border-border px-4">
          <img
            src="/logo-marti.png"
            alt="Marti Grupo S.R.L"
            className="h-9 w-9 shrink-0 rounded bg-black object-contain border border-neutral-800 p-0.5"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">
              Marti Grupo S.R.L
            </p>
            <p className="truncate text-[11px] text-neutral-400">
              Depósito &amp; Eventos
            </p>
          </div>
        </div>

        <div className="px-3 pt-4 pb-2">
          <Link href="/eventos/nuevo" className="block">
            <Button className="w-full h-11 justify-center">
              <Plus className="h-4 w-4" />
              Agregar Evento
            </Button>
          </Link>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-md border-l-2 px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "border-primary bg-neutral-900 text-white"
                    : "border-transparent text-neutral-400 hover:bg-neutral-900/60 hover:text-white"
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", active && "text-primary")} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-4">
          {appMode === "demo" && (
            <div className="mb-3 rounded-md border border-primary/40 bg-neutral-900 px-3 py-2 text-[11px] text-neutral-200">
              <span className="font-semibold text-primary">Modo demo</span> · Configurá{" "}
              <code className="font-mono">.env.local</code> para Supabase.
            </div>
          )}
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {user.full_name}
              </p>
              <p className="truncate text-xs text-neutral-400">{user.email}</p>
            </div>
            <Badge variant={user.role === "admin" ? "purple" : "outline"} className="shrink-0">
              {user.role === "admin" ? (
                <>
                  <ShieldCheck className="h-3 w-3" />
                  Admin
                </>
              ) : (
                "Operador"
              )}
            </Badge>
          </div>
          <form action={logoutAction}>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-md border border-neutral-800 bg-black px-3 py-2 text-xs font-medium text-neutral-300 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64">
        {/* Topbar Mobile */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card px-4 lg:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-marti.png"
              alt="Marti Grupo S.R.L"
              className="h-8 w-8 shrink-0 rounded bg-black object-contain border border-neutral-800 p-0.5"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-none text-white">Marti Grupo S.R.L</p>
              <p className="truncate text-[10px] text-neutral-400">
                {user.full_name} · {user.role === "admin" ? "Admin" : "Operador"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/eventos/nuevo">
              <Button size="sm" className="h-9 px-2.5 text-xs">
                <Plus className="h-3.5 w-3.5" />
                Evento
              </Button>
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                aria-label="Cerrar sesión"
                className="flex h-9 w-9 items-center justify-center rounded-md border border-neutral-800 bg-black text-neutral-300 hover:text-red-300"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-7 lg:pb-10">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>

        {/* Bottom Nav Mobile (oculta Usuarios si es operador) */}
        <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card lg:hidden">
          <div
            className={cn(
              "grid h-16 items-stretch",
              visibleItems.length === 5 ? "grid-cols-5" : "grid-cols-4"
            )}
          >
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 border-t-2 text-[11px] font-medium transition-colors",
                    active
                      ? "border-primary text-primary"
                      : "border-transparent text-neutral-400"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span className="truncate">{item.shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

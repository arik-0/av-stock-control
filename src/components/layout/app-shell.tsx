"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CalendarClock,
  LayoutDashboard,
  LogOut,
  Radio,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/actions/auth-actions";
import { Badge } from "@/components/ui/badge";
import type { Profile } from "@/types/database";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  matchPrefix?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Panel Operativo", shortLabel: "Inicio", icon: LayoutDashboard },
  { href: "/egresos/nuevo", label: "Nuevo Egreso", shortLabel: "Egreso", icon: ArrowUpFromLine, matchPrefix: true },
  { href: "/ingresos", label: "Registrar Ingreso", shortLabel: "Ingreso", icon: ArrowDownToLine, matchPrefix: true },
  { href: "/inventario", label: "Inventario", shortLabel: "Stock", icon: Boxes, matchPrefix: true },
  { href: "/shows", label: "Shows e Historial", shortLabel: "Shows", icon: CalendarClock, matchPrefix: true },
  { href: "/taller", label: "Taller y Log", shortLabel: "Taller", icon: Wrench, matchPrefix: true },
  {
    href: "/admin/usuarios",
    label: "Usuarios",
    shortLabel: "Usuarios",
    icon: Users,
    adminOnly: true,
    matchPrefix: true,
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
  const mobileItems = visibleItems.filter((item) =>
    ["/", "/inventario", "/shows", "/taller", "/admin/usuarios"].includes(item.href)
  );

  const isActive = (item: NavItem) => {
    if (item.href === "/") return pathname === "/";
    return item.matchPrefix ? pathname.startsWith(item.href) : pathname === item.href;
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar Desktop */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col border-r border-border bg-card/80 backdrop-blur">
        <div className="flex h-16 items-center gap-3 border-b border-border px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <Radio className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-foreground">
              Depósito AV
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              Control de Shows
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-4">
          {appMode === "demo" && (
            <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              <span className="font-semibold">Modo local demo</span> · Configurá{" "}
              <code className="font-mono">.env.local</code> para conectar Supabase.
            </div>
          )}
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {user.full_name}
              </p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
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
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-slate-950/60 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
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
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Radio className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-none">Depósito AV</p>
              <p className="truncate text-[10px] text-muted-foreground">
                {user.full_name} · {user.role === "admin" ? "Admin" : "Operador"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {appMode === "demo" && (
              <Badge variant="warning" className="text-[10px] px-2">
                Demo
              </Badge>
            )}
            <form action={logoutAction}>
              <button
                type="submit"
                aria-label="Cerrar sesión"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-red-300"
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
        <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur lg:hidden">
          <div
            className={cn(
              "grid h-16 items-center px-1",
              mobileItems.length === 5 ? "grid-cols-5" : "grid-cols-4"
            )}
          >
            {mobileItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors",
                    active ? "text-emerald-400" : "text-muted-foreground"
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

import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  CalendarClock,
  Clock,
  FileText,
  Truck,
  Wrench,
} from "lucide-react";
import { getEquipmentList, getShows } from "@/lib/data/repository";
import { formatDateTime, getPunctualityInfo } from "@/lib/dates";
import { formatRemito } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PunctualityBadge, ShowStatusBadge } from "@/components/layout/punctuality-badge";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [shows, equipment] = await Promise.all([getShows(), getEquipmentList()]);
  const now = new Date();

  const activeShows = shows
    .filter((s) => s.status === "en_curso" || s.status === "devolucion_parcial")
    .sort(
      (a, b) =>
        new Date(a.expected_return_at).getTime() - new Date(b.expected_return_at).getTime()
    );

  const overdueShows = activeShows.filter(
    (s) => getPunctualityInfo(s.expected_return_at, s.status, now).status === "atrasado"
  );
  const dueTodayShows = activeShows.filter(
    (s) => getPunctualityInfo(s.expected_return_at, s.status, now).status === "vence_hoy"
  );
  const unitsInWorkshop = equipment.reduce((sum, eq) => sum + eq.qty_damaged, 0);
  const unitsOut = equipment.reduce((sum, eq) => sum + eq.qty_out, 0);

  return (
    <div className="space-y-6">
      {/* Header + Accesos táctiles grandes */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Panel Operativo
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Estado en tiempo real de salidas, ingresos esperados y equipamiento en taller.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link href="/egresos/nuevo">
            <Button size="lg" className="w-full sm:w-auto h-14 px-6 text-base shadow-lg shadow-emerald-950/30">
              <ArrowUpFromLine className="h-5 w-5" />
              + Nuevo Egreso
            </Button>
          </Link>
          <Link href="/ingresos">
            <Button
              size="lg"
              variant="info"
              className="w-full sm:w-auto h-14 px-6 text-base shadow-lg shadow-blue-950/30"
            >
              <ArrowDownToLine className="h-5 w-5" />
              Registrar Ingreso
            </Button>
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card className="border-blue-500/30 bg-blue-950/15">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                Shows en calle
              </span>
              <Truck className="h-4 w-4 text-blue-400" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
              {activeShows.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {unitsOut} unidades afuera
            </p>
          </CardContent>
        </Card>

        <Card
          className={
            overdueShows.length > 0
              ? "border-red-500/60 bg-red-950/30 ring-1 ring-red-500/30"
              : "border-border"
          }
        >
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-semibold uppercase tracking-wider ${
                  overdueShows.length > 0 ? "text-red-300" : "text-muted-foreground"
                }`}
              >
                Atrasados
              </span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  overdueShows.length > 0 ? "text-red-400" : "text-muted-foreground"
                }`}
              />
            </div>
            <p
              className={`mt-2 text-3xl font-bold tabular-nums ${
                overdueShows.length > 0 ? "text-red-300" : "text-foreground"
              }`}
            >
              {overdueShows.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {overdueShows.length > 0
                ? "Devolución vencida"
                : "Sin retrasos activos"}
            </p>
          </CardContent>
        </Card>

        <Card
          className={
            dueTodayShows.length > 0
              ? "border-amber-500/50 bg-amber-950/20"
              : "border-border"
          }
        >
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-semibold uppercase tracking-wider ${
                  dueTodayShows.length > 0 ? "text-amber-300" : "text-muted-foreground"
                }`}
              >
                Vencen hoy
              </span>
              <Clock
                className={`h-4 w-4 ${
                  dueTodayShows.length > 0 ? "text-amber-400" : "text-muted-foreground"
                }`}
              />
            </div>
            <p
              className={`mt-2 text-3xl font-bold tabular-nums ${
                dueTodayShows.length > 0 ? "text-amber-300" : "text-foreground"
              }`}
            >
              {dueTodayShows.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Ingresos esperados hoy
            </p>
          </CardContent>
        </Card>

        <Link href="/taller" className="block">
          <Card className="h-full border-border transition-colors hover:border-red-500/40">
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  En taller
                </span>
                <Wrench
                  className={`h-4 w-4 ${
                    unitsInWorkshop > 0 ? "text-red-400" : "text-muted-foreground"
                  }`}
                />
              </div>
              <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
                {unitsInWorkshop}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Equipos bloqueados / rotos
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Próximos ingresos priorizados */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-emerald-400" />
            <CardTitle>Próximos ingresos priorizados</CardTitle>
          </div>
          <Link
            href="/shows"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
          >
            Ver todos
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="space-y-3">
          {activeShows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-12 text-center">
              <p className="text-sm font-medium text-muted-foreground">
                No hay shows en la calle en este momento. Todo el equipamiento está en depósito.
              </p>
            </div>
          ) : (
            activeShows.map((show) => {
              const pInfo = getPunctualityInfo(show.expected_return_at, show.status, now);
              const pendingUnits = (show.items ?? []).reduce(
                (acc, it) => acc + (it.qty_out - it.qty_returned_ok - it.qty_returned_damaged),
                0
              );
              const isLate = pInfo.status === "atrasado";
              const isToday = pInfo.status === "vence_hoy";

              return (
                <div
                  key={show.id}
                  className={`flex flex-col gap-4 rounded-xl border p-4 transition-colors md:flex-row md:items-center md:justify-between ${
                    isLate
                      ? "border-red-500/60 bg-red-950/25"
                      : isToday
                      ? "border-amber-500/45 bg-amber-950/15"
                      : "border-border bg-slate-950/40"
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {formatRemito(show.remito_number)}
                      </span>
                      <PunctualityBadge expectedReturnAt={show.expected_return_at} status={show.status} />
                      <ShowStatusBadge status={show.status} />
                    </div>
                    <h3 className="text-base font-bold text-foreground">
                      {show.event_name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {show.venue} · Retira: <span className="text-foreground/90 font-medium">{show.responsible_name}</span> ·{" "}
                      <span className="font-semibold text-blue-300">{pendingUnits} u. pendientes</span>
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span className="text-muted-foreground">
                        Egreso:{" "}
                        <span className="font-mono text-foreground/90">
                          {formatDateTime(show.checkout_at)}
                        </span>
                      </span>
                      <span className={isLate ? "text-red-300 font-semibold" : isToday ? "text-amber-300 font-semibold" : "text-muted-foreground"}>
                        Est. Ingreso:{" "}
                        <span className="font-mono">
                          {formatDateTime(show.expected_return_at)}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Link href={`/shows/${show.id}/remito`} className="flex-1 sm:flex-none">
                      <Button variant="outline" size="touch" className="w-full text-sm">
                        <FileText className="h-4 w-4" />
                        Remito
                      </Button>
                    </Link>
                    <Link href={`/shows/${show.id}/ingreso`} className="flex-1 sm:flex-none">
                      <Button
                        variant={isLate ? "destructive" : isToday ? "warning" : "info"}
                        size="touch"
                        className="w-full text-sm"
                      >
                        <ArrowDownToLine className="h-4 w-4" />
                        Registrar Ingreso
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}

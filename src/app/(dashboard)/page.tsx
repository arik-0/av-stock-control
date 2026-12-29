import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Clock,
  FileText,
  Plus,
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
      {/* Header + Acción única: Agregar Evento */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-white">
            Control Operativo
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            Marti Grupo S.R.L · Eventos activos, regresos pendientes y taller.
          </p>
        </div>

        <Link href="/eventos/nuevo">
          <Button size="lg" className="w-full md:w-auto h-12 px-6 text-sm">
            <Plus className="h-4 w-4" />
            Agregar Evento
          </Button>
        </Link>
      </div>

      {/* KPIs en Naranja, Blanco y Negro */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card className="border-l-2 border-l-primary">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                Eventos activos
              </span>
              <Truck className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-white">
              {activeShows.length}
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              {unitsOut} unidades en evento
            </p>
          </CardContent>
        </Card>

        <Card
          className={
            overdueShows.length > 0
              ? "border-l-2 border-l-red-500 border-red-500/40"
              : "border-l-2 border-l-neutral-700"
          }
        >
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span
                className={`text-[11px] font-semibold uppercase tracking-wider ${
                  overdueShows.length > 0 ? "text-red-400" : "text-neutral-400"
                }`}
              >
                Atrasados
              </span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  overdueShows.length > 0 ? "text-red-400" : "text-neutral-500"
                }`}
              />
            </div>
            <p
              className={`mt-2 text-3xl font-bold font-mono tabular-nums ${
                overdueShows.length > 0 ? "text-red-400" : "text-white"
              }`}
            >
              {overdueShows.length}
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              {overdueShows.length > 0 ? "Regreso vencido" : "Sin retrasos activos"}
            </p>
          </CardContent>
        </Card>

        <Card
          className={
            dueTodayShows.length > 0
              ? "border-l-2 border-l-primary"
              : "border-l-2 border-l-neutral-700"
          }
        >
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span
                className={`text-[11px] font-semibold uppercase tracking-wider ${
                  dueTodayShows.length > 0 ? "text-primary" : "text-neutral-400"
                }`}
              >
                Ingresos hoy
              </span>
              <Clock
                className={`h-4 w-4 ${
                  dueTodayShows.length > 0 ? "text-primary" : "text-neutral-500"
                }`}
              />
            </div>
            <p
              className={`mt-2 text-3xl font-bold font-mono tabular-nums ${
                dueTodayShows.length > 0 ? "text-primary" : "text-white"
              }`}
            >
              {dueTodayShows.length}
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              Esperados en depósito hoy
            </p>
          </CardContent>
        </Card>

        <Link href="/taller" className="block">
          <Card
            className={`h-full border-l-2 transition-colors hover:border-neutral-600 ${
              unitsInWorkshop > 0 ? "border-l-red-500" : "border-l-neutral-700"
            }`}
          >
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  En taller
                </span>
                <Wrench
                  className={`h-4 w-4 ${
                    unitsInWorkshop > 0 ? "text-red-400" : "text-neutral-500"
                  }`}
                />
              </div>
              <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-white">
                {unitsInWorkshop}
              </p>
              <p className="mt-1 text-xs text-neutral-400">
                Equipos con falla / bloqueados
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Eventos activos priorizados */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            <CardTitle>Eventos activos y próximos regresos</CardTitle>
          </div>
          <Link
            href="/shows"
            className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-400 hover:text-white"
          >
            Ver todos
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="space-y-3">
          {activeShows.length === 0 ? (
            <div className="rounded-md border border-dashed border-neutral-800 py-12 text-center">
              <p className="text-sm font-medium text-neutral-400">
                No hay eventos activos. Todo el equipamiento está en depósito.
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
                  className={`flex flex-col gap-4 rounded-md border border-neutral-800 bg-black p-4 transition-colors md:flex-row md:items-center md:justify-between ${
                    isLate
                      ? "border-l-4 border-l-red-500"
                      : isToday
                      ? "border-l-4 border-l-primary"
                      : "border-l-4 border-l-white/40"
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {formatRemito(show.remito_number)}
                      </span>
                      <PunctualityBadge expectedReturnAt={show.expected_return_at} status={show.status} />
                      <ShowStatusBadge status={show.status} />
                    </div>
                    <h3 className="text-base font-bold text-white">{show.event_name}</h3>
                    <p className="text-xs text-neutral-400">
                      {show.venue} · Responsable:{" "}
                      <span className="text-white font-medium">{show.responsible_name}</span> ·{" "}
                      <span className="font-semibold text-white">{pendingUnits} u. pendientes</span>
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span className="text-neutral-400">
                        Fecha de Egreso:{" "}
                        <span className="font-mono text-white">
                          {formatDateTime(show.checkout_at)}
                        </span>
                      </span>
                      <span
                        className={
                          isLate
                            ? "text-red-400 font-semibold"
                            : isToday
                            ? "text-primary font-semibold"
                            : "text-neutral-400"
                        }
                      >
                        Fecha Est. de Ingreso:{" "}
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
                    <Link href={`/shows/${show.id}`} className="flex-1 sm:flex-none">
                      <Button
                        variant={isLate ? "destructive" : isToday ? "default" : "info"}
                        size="touch"
                        className="w-full text-sm"
                      >
                        Gestionar Evento
                        <ArrowRight className="h-4 w-4" />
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

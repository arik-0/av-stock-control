import Link from "next/link";
import { ArrowDownToLine, CheckCircle2 } from "lucide-react";
import { getShows } from "@/lib/data/repository";
import { formatDateTime, getPunctualityInfo } from "@/lib/dates";
import { formatRemito } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PunctualityBadge, ShowStatusBadge } from "@/components/layout/punctuality-badge";

export const dynamic = "force-dynamic";

export default async function IngresosSelectorPage() {
  const shows = await getShows();
  const openShows = shows
    .filter((s) => s.status === "en_curso" || s.status === "devolucion_parcial")
    .sort(
      (a, b) =>
        new Date(a.expected_return_at).getTime() - new Date(b.expected_return_at).getTime()
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Registrar Ingreso</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Seleccioná el show que está volviendo al depósito para controlar ítem por ítem.
        </p>
      </div>

      {openShows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-400" />
            <p className="text-base font-semibold">No hay devoluciones pendientes</p>
            <p className="text-sm text-muted-foreground">
              Todos los shows se encuentran cerrados.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {openShows.map((show) => {
            const pInfo = getPunctualityInfo(show.expected_return_at, show.status);
            const isLate = pInfo.status === "atrasado";
            const isToday = pInfo.status === "vence_hoy";
            const pendingUnits = (show.items ?? []).reduce(
              (sum, it) => sum + (it.qty_out - it.qty_returned_ok - it.qty_returned_damaged),
              0
            );

            return (
              <Card
                key={show.id}
                className={
                  isLate
                    ? "border-red-500/60 bg-red-950/25"
                    : isToday
                    ? "border-amber-500/45 bg-amber-950/15"
                    : ""
                }
              >
                <CardContent className="p-5 flex flex-col justify-between gap-4 h-full">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {formatRemito(show.remito_number)}
                      </span>
                      <PunctualityBadge expectedReturnAt={show.expected_return_at} status={show.status} />
                      <ShowStatusBadge status={show.status} />
                    </div>
                    <h2 className="text-lg font-bold text-foreground">{show.event_name}</h2>
                    <p className="text-xs text-muted-foreground">
                      {show.venue} · Retira: {show.responsible_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Est. Ingreso:{" "}
                      <span className="font-mono font-semibold text-foreground">
                        {formatDateTime(show.expected_return_at)}
                      </span>
                    </p>
                  </div>

                  <Link href={`/shows/${show.id}/ingreso`}>
                    <Button
                      size="lg"
                      variant={isLate ? "destructive" : isToday ? "warning" : "info"}
                      className="w-full h-12"
                    >
                      <ArrowDownToLine className="h-5 w-5" />
                      Controlar ingreso ({pendingUnits} u. pendientes)
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

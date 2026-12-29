import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
} from "lucide-react";
import { getShowById } from "@/lib/data/repository";
import { formatDateTime } from "@/lib/dates";
import { formatRemito } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PunctualityBadge, ShowStatusBadge } from "@/components/layout/punctuality-badge";
import { ShowShareActions } from "@/components/shows/show-share-actions";
import { EventDatesEditor } from "@/components/shows/event-dates-editor";
import { CheckinClient } from "@/components/checkin/checkin-client";

export const dynamic = "force-dynamic";

export default async function ShowDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string; cerrado?: string; actualizado?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const show = await getShowById(id);
  if (!show) notFound();

  const items = show.items ?? [];
  const isOpen = show.status === "en_curso" || show.status === "devolucion_parcial";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/shows"
          className="inline-flex items-center gap-1.5 text-sm text-neutral-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a Eventos
        </Link>

        <Link href={`/shows/${show.id}/remito`}>
          <Button variant="secondary" size="sm" className="h-10">
            <FileText className="h-4 w-4" />
            Remito PDF
          </Button>
        </Link>
      </div>

      {query.nuevo === "1" && (
        <div className="flex items-center gap-2 rounded-md border border-primary/50 bg-neutral-900 px-4 py-3 text-sm text-white">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
          <span>
            Evento creado y stock asignado. Ya podés imprimir el Remito PDF, compartir por WhatsApp
            o registrar el regreso de equipos desde esta misma pantalla.
          </span>
        </div>
      )}

      {(query.cerrado === "1" || query.actualizado === "1") && (
        <div className="flex items-center gap-2 rounded-md border border-white/30 bg-neutral-900 px-4 py-3 text-sm text-white">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-white" />
          <span>Estado del evento actualizado. Los contadores de stock ya están al día.</span>
        </div>
      )}

      <Card>
        <CardContent className="p-5 space-y-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-primary">
                  {formatRemito(show.remito_number)}
                </span>
                <ShowStatusBadge status={show.status} />
                {isOpen && (
                  <PunctualityBadge
                    expectedReturnAt={show.expected_return_at}
                    status={show.status}
                  />
                )}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white">{show.event_name}</h1>
              <p className="text-sm text-neutral-400">
                {show.venue} · Responsable:{" "}
                <span className="font-medium text-white">{show.responsible_name}</span> · Registró:{" "}
                <span className="text-white">{show.created_by_name}</span>
              </p>
            </div>

            <ShowShareActions
              remitoNumber={show.remito_number}
              eventName={show.event_name}
              venue={show.venue}
              responsibleName={show.responsible_name}
              checkoutAt={show.checkout_at}
              expectedReturnAt={show.expected_return_at}
              notes={show.notes}
              items={items.map((it) => ({
                name: it.equipment?.name ?? "Equipo",
                sku: it.equipment?.sku_or_code ?? "",
                qty: it.qty_out,
              }))}
            />
          </div>

          <div className="rounded-md border border-neutral-800 bg-black p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800/80 pb-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                Fechas de Egreso e Ingreso
              </p>
              <EventDatesEditor
                showId={show.id}
                checkoutAt={show.checkout_at}
                expectedReturnAt={show.expected_return_at}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                  Fecha de Egreso
                </p>
                <p className="mt-1 font-mono font-semibold text-white">
                  {formatDateTime(show.checkout_at)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                  Fecha Est. de Ingreso
                </p>
                <p className="mt-1 font-mono font-semibold text-primary">
                  {formatDateTime(show.expected_return_at)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                  Fecha Real de Ingreso
                </p>
                <p className="mt-1 font-mono font-semibold text-white">
                  {formatDateTime(show.actual_return_at)}
                </p>
              </div>
            </div>
          </div>

          {show.notes && (
            <div className="rounded-md border border-neutral-800 bg-black px-4 py-3 text-xs text-neutral-300 whitespace-pre-line">
              <span className="font-semibold text-white">Notas:</span> {show.notes}
            </div>
          )}
        </CardContent>
      </Card>

      {isOpen ? (
        <CheckinClient show={show} />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Resumen final de equipos ({items.length} líneas)</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-border bg-black text-xs uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Equipo</th>
                  <th className="px-4 py-3 text-center font-semibold">Salió</th>
                  <th className="px-4 py-3 text-center font-semibold text-white">Volvió OK</th>
                  <th className="px-4 py-3 text-center font-semibold text-red-400">Taller</th>
                  <th className="px-4 py-3 text-center font-semibold text-primary">
                    {show.status === "cerrado_faltantes" ? "Faltante" : "Estado"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {items.map((it) => {
                  const pending = it.qty_out - it.qty_returned_ok - it.qty_returned_damaged;
                  return (
                    <tr key={it.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">
                          {it.equipment?.name ?? "Equipo"}
                        </p>
                        <p className="font-mono text-xs text-neutral-400">
                          {it.equipment?.sku_or_code}
                          {it.equipment?.batch_code ? ` · ${it.equipment.batch_code}` : ""}
                        </p>
                        {it.damage_notes && (
                          <p className="mt-1 text-xs text-red-400">Falla: {it.damage_notes}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-white">
                        {it.qty_out}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-white">
                        {it.qty_returned_ok}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-red-400">
                        {it.qty_returned_damaged}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {pending > 0 ? (
                          <Badge variant="danger" className="font-mono">
                            {pending}
                          </Badge>
                        ) : (
                          <Badge variant="success">OK</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

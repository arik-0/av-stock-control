import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowDownToLine,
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

export const dynamic = "force-dynamic";

export default async function ShowDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string; cerrado?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const show = await getShowById(id);
  if (!show) notFound();

  const items = show.items ?? [];
  const isOpen = show.status === "en_curso" || show.status === "devolucion_parcial";
  const pendingTotal = items.reduce(
    (acc, it) => acc + (it.qty_out - it.qty_returned_ok - it.qty_returned_damaged),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/shows"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a Shows
        </Link>

        <div className="flex flex-wrap gap-2">
          <Link href={`/shows/${show.id}/remito`}>
            <Button variant="secondary" size="sm" className="h-10">
              <FileText className="h-4 w-4" />
              Remito PDF
            </Button>
          </Link>
          {isOpen && (
            <Link href={`/shows/${show.id}/ingreso`}>
              <Button variant="info" size="sm" className="h-10">
                <ArrowDownToLine className="h-4 w-4" />
                Registrar Ingreso ({pendingTotal} u.)
              </Button>
            </Link>
          )}
        </div>
      </div>

      {query.nuevo === "1" && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>
            Egreso registrado y stock descontado correctamente. Ya podés imprimir el Remito PDF o
            compartir el resumen por WhatsApp.
          </span>
        </div>
      )}

      {query.cerrado === "1" && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>Ingreso registrado correctamente. Los contadores de stock fueron actualizados.</span>
        </div>
      )}

      <Card>
        <CardContent className="p-5 space-y-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-emerald-300">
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
              <h1 className="text-2xl font-bold tracking-tight">{show.event_name}</h1>
              <p className="text-sm text-muted-foreground">
                {show.venue} · Retira:{" "}
                <span className="font-medium text-foreground">{show.responsible_name}</span> ·
                Emitido por: <span className="text-foreground">{show.created_by_name}</span>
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

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-slate-950/50 p-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Egreso</p>
              <p className="mt-1 font-mono font-semibold">{formatDateTime(show.checkout_at)}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Est. de Ingreso
              </p>
              <p className="mt-1 font-mono font-semibold">
                {formatDateTime(show.expected_return_at)}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Ingreso Real</p>
              <p className="mt-1 font-mono font-semibold text-emerald-300">
                {formatDateTime(show.actual_return_at)}
              </p>
            </div>
          </div>

          {show.notes && (
            <div className="rounded-lg border border-border/70 bg-slate-950/35 px-4 py-3 text-xs text-muted-foreground whitespace-pre-line">
              <span className="font-semibold text-foreground">Notas:</span> {show.notes}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Equipamiento del remito ({items.length} líneas)</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-border bg-slate-950/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Equipo</th>
                <th className="px-4 py-3 text-center font-semibold">Salió</th>
                <th className="px-4 py-3 text-center font-semibold text-emerald-300">Volvió OK</th>
                <th className="px-4 py-3 text-center font-semibold text-red-300">Roto / Taller</th>
                <th className="px-4 py-3 text-center font-semibold text-blue-300">
                  {show.status === "cerrado_faltantes" ? "Faltante" : "Pendiente"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {items.map((it) => {
                const pending = it.qty_out - it.qty_returned_ok - it.qty_returned_damaged;
                return (
                  <tr key={it.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">
                        {it.equipment?.name ?? "Equipo"}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {it.equipment?.sku_or_code}
                        {it.equipment?.batch_code ? ` · ${it.equipment.batch_code}` : ""}
                      </p>
                      {it.damage_notes && (
                        <p className="mt-1 text-xs text-red-300">Falla: {it.damage_notes}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-bold">{it.qty_out}</td>
                    <td className="px-4 py-3 text-center font-mono text-emerald-300">
                      {it.qty_returned_ok}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-red-300">
                      {it.qty_returned_damaged}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {pending > 0 ? (
                        <Badge
                          variant={show.status === "cerrado_faltantes" ? "danger" : "info"}
                          className="font-mono"
                        >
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
    </div>
  );
}

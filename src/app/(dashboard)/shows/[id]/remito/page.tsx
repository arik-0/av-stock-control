import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getShowById } from "@/lib/data/repository";
import { formatDateTime } from "@/lib/dates";
import { formatRemito } from "@/lib/utils";
import { CATEGORY_LABELS } from "@/types/database";
import { PrintRemitoButton } from "@/components/shows/show-share-actions";

export const dynamic = "force-dynamic";

export default async function RemitoPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const show = await getShowById(id);
  if (!show) notFound();

  const items = show.items ?? [];
  const totalQty = items.reduce((a, b) => a + b.qty_out, 0);

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/shows/${show.id}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al detalle del show
        </Link>
        <PrintRemitoButton />
      </div>

      {/* Hoja A4 imprimible */}
      <div className="print-sheet mx-auto max-w-3xl rounded-lg border border-zinc-300 bg-white p-8 text-zinc-900 shadow-lg">
        <div className="flex items-start justify-between border-b-2 border-zinc-900 pb-5">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo-marti.png"
              alt="Marti Grupo S.R.L"
              className="h-12 w-12 shrink-0 rounded bg-black object-contain p-1"
            />
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-zinc-600">
                Marti Grupo S.R.L
              </p>
              <h1 className="mt-0.5 text-2xl font-black tracking-tight">REMITO DE SALIDA</h1>
              <p className="text-xs text-zinc-600">
                Depósito y Logística Técnica — Control de equipamiento
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-mono text-xl font-black text-zinc-900">
              {formatRemito(show.remito_number)}
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              Emitido por: <span className="font-semibold">{show.created_by_name}</span>
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">Show / Evento</p>
            <p className="font-bold text-slate-900">{show.event_name}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">Lugar / Venue</p>
            <p className="font-semibold text-slate-900">{show.venue}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">Retira / Responsable</p>
            <p className="font-semibold text-slate-900">{show.responsible_name}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">Total Unidades</p>
            <p className="font-mono font-bold text-slate-900">{totalQty} u.</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">Fecha y Hora de Egreso</p>
            <p className="font-mono font-semibold text-slate-900">
              {formatDateTime(show.checkout_at)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">
              Fecha Estimada de Ingreso
            </p>
            <p className="font-mono font-bold text-slate-900">
              {formatDateTime(show.expected_return_at)}
            </p>
          </div>
        </div>

        <table className="mt-6 w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b-2 border-slate-900 text-[11px] uppercase tracking-wider text-slate-600">
              <th className="py-2 pr-2">SKU / Serie</th>
              <th className="py-2 px-2">Equipo</th>
              <th className="py-2 px-2">Categoría</th>
              <th className="py-2 px-2 text-center">Cant.</th>
              <th className="py-2 pl-2 text-center">Check Ingreso</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((it) => (
              <tr key={it.id}>
                <td className="py-2.5 pr-2 font-mono font-semibold text-slate-700">
                  {it.equipment?.sku_or_code}
                  {it.equipment?.batch_code ? (
                    <span className="block text-[10px] text-slate-500">
                      {it.equipment.batch_code}
                    </span>
                  ) : null}
                </td>
                <td className="py-2.5 px-2 font-medium text-slate-900">
                  {it.equipment?.name}
                  {it.equipment?.serial_number ? (
                    <span className="block font-mono text-[10px] text-slate-500">
                      S/N: {it.equipment.serial_number}
                    </span>
                  ) : null}
                </td>
                <td className="py-2.5 px-2 text-slate-600">
                  {it.equipment ? CATEGORY_LABELS[it.equipment.category] : ""}
                </td>
                <td className="py-2.5 px-2 text-center font-mono text-sm font-bold">
                  {it.qty_out}
                </td>
                <td className="py-2.5 pl-2 text-center font-mono text-slate-400">
                  [ &nbsp; ] OK &nbsp; [ &nbsp; ] Roto
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {show.notes && (
          <div className="mt-5 rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 whitespace-pre-line">
            <span className="font-bold uppercase text-slate-500">Observaciones: </span>
            {show.notes}
          </div>
        )}

        <div className="mt-14 grid grid-cols-2 gap-12 pt-4 text-center text-xs text-slate-600">
          <div>
            <div className="border-t border-slate-900 pt-2 font-semibold text-slate-900">
              Firma Depósito (Entrega)
            </div>
            <p className="mt-0.5 text-[11px]">{show.created_by_name}</p>
          </div>
          <div>
            <div className="border-t border-slate-900 pt-2 font-semibold text-slate-900">
              Firma Responsable (Retira)
            </div>
            <p className="mt-0.5 text-[11px]">{show.responsible_name}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

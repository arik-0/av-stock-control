"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Wrench,
} from "lucide-react";
import { processCheckinAction } from "@/actions/stock-actions";
import { formatDateTime, toLocalDateTimeInput } from "@/lib/dates";
import { QUICK_DAMAGE_NOTES, type Show } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

interface RowState {
  addOk: number;
  addDamaged: number;
  damageNotes: string;
}

export function CheckinClient({ show }: { show: Show }) {
  const router = useRouter();
  const items = show.items ?? [];

  const [rows, setRows] = useState<Record<string, RowState>>(() => {
    const initial: Record<string, RowState> = {};
    for (const it of items) {
      initial[it.id] = { addOk: 0, addDamaged: 0, damageNotes: "" };
    }
    return initial;
  });

  const [generalNotes, setGeneralNotes] = useState("");
  const [actualReturnInput, setActualReturnInput] = useState(() =>
    toLocalDateTimeInput(new Date())
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmMissingOpen, setConfirmMissingOpen] = useState(false);

  const pendingItems = useMemo(
    () =>
      items
        .map((it) => ({
          ...it,
          pending: it.qty_out - it.qty_returned_ok - it.qty_returned_damaged,
        }))
        .filter((it) => it.pending > 0),
    [items]
  );

  const completedItems = useMemo(
    () =>
      items.filter(
        (it) => it.qty_out - it.qty_returned_ok - it.qty_returned_damaged <= 0
      ),
    [items]
  );

  const summary = useMemo(() => {
    let totalPending = 0;
    let totalAddOk = 0;
    let totalAddDmg = 0;
    const missingList: { name: string; missing: number }[] = [];

    for (const it of pendingItems) {
      const r = rows[it.id] ?? { addOk: 0, addDamaged: 0, damageNotes: "" };
      totalPending += it.pending;
      totalAddOk += r.addOk;
      totalAddDmg += r.addDamaged;
      const missing = it.pending - r.addOk - r.addDamaged;
      if (missing > 0) {
        missingList.push({ name: it.equipment?.name ?? "Equipo", missing });
      }
    }

    return {
      totalPending,
      totalAddOk,
      totalAddDmg,
      remainingAfter: totalPending - totalAddOk - totalAddDmg,
      missingList,
    };
  }, [pendingItems, rows]);

  function updateRow(itemId: string, pending: number, patch: Partial<RowState>) {
    setRows((prev) => {
      const current = prev[itemId] ?? { addOk: 0, addDamaged: 0, damageNotes: "" };
      let nextOk = patch.addOk !== undefined ? Math.max(0, patch.addOk) : current.addOk;
      let nextDmg =
        patch.addDamaged !== undefined ? Math.max(0, patch.addDamaged) : current.addDamaged;

      if (nextOk + nextDmg > pending) {
        if (patch.addOk !== undefined) {
          nextOk = Math.max(0, pending - nextDmg);
        } else {
          nextDmg = Math.max(0, pending - nextOk);
        }
      }

      return {
        ...prev,
        [itemId]: {
          addOk: nextOk,
          addDamaged: nextDmg,
          damageNotes: patch.damageNotes !== undefined ? patch.damageNotes : current.damageNotes,
        },
      };
    });
  }

  function returnAllOk() {
    setRows((prev) => {
      const next = { ...prev };
      for (const it of pendingItems) {
        next[it.id] = {
          addOk: it.pending,
          addDamaged: 0,
          damageNotes: "",
        };
      }
      return next;
    });
    setError(null);
  }

  async function submitCheckin(closeWithMissing: boolean) {
    setError(null);

    for (const it of pendingItems) {
      const r = rows[it.id];
      if (r && r.addDamaged > 0 && !r.damageNotes.trim()) {
        setError(
          `Ingresá una nota de falla obligatoria para "${it.equipment?.name ?? "Equipo"}" (marcado con falla).`
        );
        setConfirmMissingOpen(false);
        return;
      }
    }

    if (!closeWithMissing && summary.totalAddOk + summary.totalAddDmg === 0) {
      setError("Marcá al menos una unidad como OK o Con Falla antes de guardar.");
      return;
    }

    if (actualReturnInput) {
      const returnMs = new Date(actualReturnInput).getTime();
      const checkoutMs = new Date(show.checkout_at).getTime();
      if (Number.isNaN(returnMs) || returnMs < checkoutMs) {
        setError("La fecha de ingreso no puede ser anterior a la fecha de egreso.");
        setConfirmMissingOpen(false);
        return;
      }
    }

    setSubmitting(true);
    const res = await processCheckinAction({
      show_id: show.id,
      close_with_missing: closeWithMissing,
      notes: generalNotes,
      actual_return_at: actualReturnInput
        ? new Date(actualReturnInput).toISOString()
        : undefined,
      items: pendingItems.map((it) => ({
        show_item_id: it.id,
        add_returned_ok: rows[it.id]?.addOk ?? 0,
        add_returned_damaged: rows[it.id]?.addDamaged ?? 0,
        damage_notes: rows[it.id]?.damageNotes ?? "",
      })),
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "No se pudo actualizar el estado de los equipos.");
      setConfirmMissingOpen(false);
      return;
    }

    setConfirmMissingOpen(false);
    setRows(() => {
      const next: Record<string, RowState> = {};
      for (const it of items) {
        next[it.id] = { addOk: 0, addDamaged: 0, damageNotes: "" };
      }
      return next;
    });
    setGeneralNotes("");
    router.push(`/shows/${show.id}?actualizado=1`);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-white">
            Equipos del evento — Control de Salida y Regreso
          </h2>
          <p className="text-xs text-neutral-400">
            Marcá las unidades a medida que regresan al depósito o cerrá el evento completo.
          </p>
        </div>

        <Button
          type="button"
          size="default"
          variant="info"
          onClick={returnAllOk}
          className="h-11 w-full sm:w-auto"
        >
          <CheckCheck className="h-4 w-4" />
          Marcar todo devuelto OK
        </Button>
      </div>

      {/* Fecha de Ingreso / Egreso de referencia */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:items-end">
          <div className="space-y-1">
            <Label>Fecha de Egreso (referencia)</Label>
            <div className="flex h-11 items-center rounded-md border border-neutral-800 bg-black px-3 font-mono text-sm text-neutral-300">
              {formatDateTime(show.checkout_at)}
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ci-return-date">Fecha y hora de Ingreso (devolución)</Label>
            <Input
              id="ci-return-date"
              type="datetime-local"
              value={actualReturnInput}
              min={toLocalDateTimeInput(new Date(show.checkout_at))}
              onChange={(e) => setActualReturnInput(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-red-500/50 bg-red-500/15 px-4 py-3 text-sm text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Control ítem por ítem */}
      <div className="space-y-3">
        {pendingItems.map((it) => {
          const r = rows[it.id] ?? { addOk: 0, addDamaged: 0, damageNotes: "" };
          const missing = it.pending - r.addOk - r.addDamaged;
          const hasDamage = r.addDamaged > 0;

          return (
            <Card
              key={it.id}
              className={
                hasDamage
                  ? "border-l-4 border-l-red-500"
                  : missing === 0
                  ? "border-l-4 border-l-white"
                  : "border-l-4 border-l-primary"
              }
            >
              <CardContent className="p-4 space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {it.equipment?.name ?? "Equipo"}
                    </h3>
                    <p className="font-mono text-xs text-neutral-400">
                      {it.equipment?.sku_or_code} · Salió: {it.qty_out} · Ya regresó:{" "}
                      {it.qty_returned_ok + it.qty_returned_damaged}
                    </p>
                    {it.damage_notes && (
                      <p className="mt-1 text-xs text-red-400">Falla previa: {it.damage_notes}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="info" className="font-mono">
                      Pendiente: {it.pending}
                    </Badge>
                    {missing > 0 ? (
                      <Badge variant="danger" className="font-mono">
                        Sin regresar: {missing} u.
                      </Badge>
                    ) : (
                      <Badge variant="success">Completo</Badge>
                    )}
                  </div>
                </div>

                {/* Steppers táctiles grandes */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Volvió OK */}
                  <div className="rounded-md border border-neutral-800 bg-black p-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-white">
                      Volvió OK (→ Depósito)
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="touch"
                        onClick={() => updateRow(it.id, it.pending, { addOk: r.addOk - 1 })}
                        aria-label="Restar OK"
                      >
                        <Minus className="h-5 w-5" />
                      </Button>
                      <span className="font-mono text-2xl font-bold text-white tabular-nums">
                        {r.addOk}
                      </span>
                      <Button
                        type="button"
                        variant="info"
                        size="touch"
                        onClick={() => updateRow(it.id, it.pending, { addOk: r.addOk + 1 })}
                        aria-label="Sumar OK"
                      >
                        <Plus className="h-5 w-5" />
                      </Button>
                    </div>
                  </div>

                  {/* Volvió con falla */}
                  <div className="rounded-md border border-neutral-800 bg-black p-3">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-red-400">
                      <Wrench className="h-3.5 w-3.5" />
                      Con Falla / Roto (→ Taller)
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="touch"
                        onClick={() =>
                          updateRow(it.id, it.pending, { addDamaged: r.addDamaged - 1 })
                        }
                        aria-label="Restar roto"
                      >
                        <Minus className="h-5 w-5" />
                      </Button>
                      <span className="font-mono text-2xl font-bold text-red-400 tabular-nums">
                        {r.addDamaged}
                      </span>
                      <Button
                        type="button"
                        variant="destructive"
                        size="touch"
                        onClick={() =>
                          updateRow(it.id, it.pending, { addDamaged: r.addDamaged + 1 })
                        }
                        aria-label="Sumar roto"
                      >
                        <Plus className="h-5 w-5" />
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Nota obligatoria de falla */}
                {hasDamage && (
                  <div className="space-y-2 rounded-md border border-red-500/40 bg-red-950/20 p-3">
                    <Label htmlFor={`dmg-${it.id}`} className="text-red-400">
                      Nota de falla obligatoria *
                    </Label>
                    <Input
                      id={`dmg-${it.id}`}
                      placeholder="Ej: módulo quemado, parlante desconado, ficha PowerCON rota..."
                      value={r.damageNotes}
                      onChange={(e) =>
                        updateRow(it.id, it.pending, { damageNotes: e.target.value })
                      }
                      className="border-red-500/40"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_DAMAGE_NOTES.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            updateRow(it.id, it.pending, {
                              damageNotes: r.damageNotes
                                ? `${r.damageNotes}, ${chip}`
                                : chip,
                            })
                          }
                          className="rounded border border-red-500/35 bg-black px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/15"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Ítems ya completados previamente */}
      {completedItems.length > 0 && (
        <Card className="overflow-hidden">
          <div className="border-b border-border bg-black px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-neutral-400">
            Ya regresaron completos ({completedItems.length})
          </div>
          <div className="divide-y divide-border/70">
            {completedItems.map((it) => (
              <div
                key={it.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-white">{it.equipment?.name ?? "Equipo"}</p>
                  <p className="font-mono text-[11px] text-neutral-400">
                    {it.equipment?.sku_or_code} · Salió: {it.qty_out} · OK: {it.qty_returned_ok}
                    {it.qty_returned_damaged > 0 ? ` · Taller: ${it.qty_returned_damaged}` : ""}
                  </p>
                </div>
                <Badge variant="success">OK</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Observaciones generales */}
      <Card>
        <CardContent className="p-4 space-y-2">
          <Label htmlFor="ci-notes">Observaciones de actualización / regreso (opcional)</Label>
          <Textarea
            id="ci-notes"
            placeholder="Detalle de la descarga, camión, remito firmado, faltantes..."
            value={generalNotes}
            onChange={(e) => setGeneralNotes(e.target.value)}
          />
        </CardContent>
      </Card>

      {/* Barra de acciones sticky */}
      <Card className="border-neutral-700 bg-card sticky bottom-20 lg:bottom-4 shadow-2xl">
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <Badge variant="success" className="font-mono">
              OK: +{summary.totalAddOk}
            </Badge>
            <Badge variant="danger" className="font-mono">
              Falla: +{summary.totalAddDmg}
            </Badge>
            <Badge variant={summary.remainingAfter > 0 ? "info" : "outline"} className="font-mono">
              Pendientes: {summary.remainingAfter}
            </Badge>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {summary.remainingAfter === 0 ? (
              <Button
                type="button"
                size="lg"
                disabled={submitting}
                onClick={() => submitCheckin(false)}
                className="h-12"
              >
                {submitting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-5 w-5" />
                )}
                Guardar y Cerrar Evento OK
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  size="lg"
                  disabled={submitting || summary.totalAddOk + summary.totalAddDmg === 0}
                  onClick={() => submitCheckin(false)}
                  className="h-12"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Guardar Devolución Parcial
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="destructive"
                  disabled={submitting}
                  onClick={() => setConfirmMissingOpen(true)}
                  className="h-12"
                >
                  Cerrar con Faltantes
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Modal confirmar cierre con faltantes */}
      <Modal
        open={confirmMissingOpen}
        onClose={() => setConfirmMissingOpen(false)}
        title="Confirmar cierre con faltantes"
        description="Los equipos que no regresaron se descontarán del stock total y quedarán registrados como FALTANTE en el log."
      >
        <div className="space-y-4">
          <div className="rounded-md border border-red-500/40 bg-red-950/20 p-4 space-y-2">
            <p className="text-sm font-semibold text-red-300">
              Equipos que quedarán como faltantes:
            </p>
            <ul className="space-y-1 text-xs text-red-200">
              {summary.missingList.map((m) => (
                <li key={m.name} className="flex justify-between">
                  <span>{m.name}</span>
                  <span className="font-mono font-bold">-{m.missing} u.</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmMissingOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={submitting}
              onClick={() => submitCheckin(true)}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Sí, cerrar con faltantes
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

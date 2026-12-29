"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Wrench,
} from "lucide-react";
import { processCheckinAction } from "@/actions/stock-actions";
import { formatDateTime } from "@/lib/dates";
import { formatRemito } from "@/lib/utils";
import { QUICK_DAMAGE_NOTES, type Show } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PunctualityBadge, ShowStatusBadge } from "@/components/layout/punctuality-badge";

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

    // Validar notas de falla obligatorias
    for (const it of pendingItems) {
      const r = rows[it.id];
      if (r && r.addDamaged > 0 && !r.damageNotes.trim()) {
        setError(
          `Ingresá una nota de falla obligatoria para "${it.equipment?.name ?? "Equipo"}" (marcado como roto).`
        );
        setConfirmMissingOpen(false);
        return;
      }
    }

    if (!closeWithMissing && summary.totalAddOk + summary.totalAddDmg === 0) {
      setError("Marcá al menos una unidad como OK o Rota antes de guardar.");
      return;
    }

    setSubmitting(true);
    const res = await processCheckinAction({
      show_id: show.id,
      close_with_missing: closeWithMissing,
      notes: generalNotes,
      items: pendingItems.map((it) => ({
        show_item_id: it.id,
        add_returned_ok: rows[it.id]?.addOk ?? 0,
        add_returned_damaged: rows[it.id]?.addDamaged ?? 0,
        damage_notes: rows[it.id]?.damageNotes ?? "",
      })),
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "No se pudo registrar el ingreso.");
      setConfirmMissingOpen(false);
      return;
    }

    setConfirmMissingOpen(false);
    router.push(`/shows/${show.id}?cerrado=1`);
    router.refresh();
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/shows/${show.id}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al show
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">
            {formatRemito(show.remito_number)}
          </span>
          <ShowStatusBadge status={show.status} />
          <PunctualityBadge expectedReturnAt={show.expected_return_at} status={show.status} />
        </div>
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Ingreso: {show.event_name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {show.venue} · Retiró: {show.responsible_name} · Est. ingreso:{" "}
            <span className="font-mono text-foreground">
              {formatDateTime(show.expected_return_at)}
            </span>
          </p>
        </div>

        <Button
          type="button"
          size="lg"
          variant="default"
          onClick={returnAllOk}
          className="h-12 w-full md:w-auto"
        >
          <CheckCheck className="h-5 w-5" />
          Devolver todo lo pendiente OK
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/45 bg-red-500/15 px-4 py-3 text-sm text-red-200">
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
                  ? "border-red-500/55 bg-red-950/15"
                  : missing === 0
                  ? "border-emerald-500/45 bg-emerald-950/10"
                  : "border-border"
              }
            >
              <CardContent className="p-4 space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-base font-bold text-foreground">
                      {it.equipment?.name ?? "Equipo"}
                    </h3>
                    <p className="font-mono text-xs text-muted-foreground">
                      {it.equipment?.sku_or_code} · Salió: {it.qty_out} · Ya devuelto:{" "}
                      {it.qty_returned_ok + it.qty_returned_damaged}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="info" className="font-mono">
                      Pendiente: {it.pending}
                    </Badge>
                    {missing > 0 ? (
                      <Badge variant="danger" className="font-mono">
                        Faltante / Sin devolver: {missing} u.
                      </Badge>
                    ) : (
                      <Badge variant="success">Completo</Badge>
                    )}
                  </div>
                </div>

                {/* Steppers táctiles grandes */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Volvió OK */}
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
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
                      <span className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                        {r.addOk}
                      </span>
                      <Button
                        type="button"
                        variant="default"
                        size="touch"
                        onClick={() => updateRow(it.id, it.pending, { addOk: r.addOk + 1 })}
                        aria-label="Sumar OK"
                      >
                        <Plus className="h-5 w-5" />
                      </Button>
                    </div>
                  </div>

                  {/* Volvió Roto */}
                  <div className="rounded-xl border border-red-500/35 bg-red-950/20 p-3">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-red-300">
                      <Wrench className="h-3.5 w-3.5" />
                      Volvió Roto / Falla (→ Taller)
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
                      <span className="font-mono text-2xl font-bold text-red-300 tabular-nums">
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
                  <div className="space-y-2 rounded-xl border border-red-500/40 bg-red-950/25 p-3">
                    <Label htmlFor={`dmg-${it.id}`} className="text-red-300">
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
                          className="rounded-full border border-red-500/35 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-500/25"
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

      {/* Observaciones generales */}
      <Card>
        <CardContent className="p-4 space-y-2">
          <Label htmlFor="ci-notes">Observaciones del ingreso (opcional)</Label>
          <Textarea
            id="ci-notes"
            placeholder="Detalle de la descarga, camión, remito firmado, faltantes..."
            value={generalNotes}
            onChange={(e) => setGeneralNotes(e.target.value)}
          />
        </CardContent>
      </Card>

      {/* Barra de acciones sticky */}
      <Card className="border-emerald-500/35 bg-card/95 sticky bottom-20 lg:bottom-4 backdrop-blur shadow-2xl">
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <Badge variant="success" className="font-mono">
              OK: +{summary.totalAddOk}
            </Badge>
            <Badge variant="danger" className="font-mono">
              Rotos: +{summary.totalAddDmg}
            </Badge>
            <Badge variant={summary.remainingAfter > 0 ? "warning" : "outline"} className="font-mono">
              Sin devolver: {summary.remainingAfter}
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
                Confirmar Ingreso y Cerrar Show OK
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  size="lg"
                  variant="warning"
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
                  Cerrar Show con Faltantes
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
        description="Los equipos no devueltos se descontarán del stock total y quedarán registrados como FALTANTE en la auditoría."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-red-500/45 bg-red-950/30 p-4 space-y-2">
            <p className="text-sm font-semibold text-red-200">
              Equipos que quedarán como faltantes:
            </p>
            <ul className="space-y-1 text-xs text-red-100">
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

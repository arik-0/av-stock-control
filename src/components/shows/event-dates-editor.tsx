"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Loader2, Pencil } from "lucide-react";
import { updateEventDatesAction } from "@/actions/stock-actions";
import { toLocalDateTimeInput } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export function EventDatesEditor({
  showId,
  checkoutAt,
  expectedReturnAt,
}: {
  showId: string;
  checkoutAt: string;
  expectedReturnAt: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [checkoutInput, setCheckoutInput] = useState(() =>
    toLocalDateTimeInput(new Date(checkoutAt))
  );
  const [expectedInput, setExpectedInput] = useState(() =>
    toLocalDateTimeInput(new Date(expectedReturnAt))
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dateInvalid =
    Boolean(checkoutInput && expectedInput) &&
    new Date(expectedInput).getTime() < new Date(checkoutInput).getTime();

  function handleOpen() {
    setCheckoutInput(toLocalDateTimeInput(new Date(checkoutAt)));
    setExpectedInput(toLocalDateTimeInput(new Date(expectedReturnAt)));
    setError(null);
    setOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (dateInvalid) {
      setError(
        "La fecha estimada de ingreso debe ser igual o posterior a la fecha de egreso."
      );
      return;
    }

    setSaving(true);
    const res = await updateEventDatesAction({
      show_id: showId,
      checkout_at: new Date(checkoutInput).toISOString(),
      expected_return_at: new Date(expectedInput).toISOString(),
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.error ?? "No se pudieron actualizar las fechas.");
      return;
    }

    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleOpen}
        className="h-9"
      >
        <Pencil className="h-3.5 w-3.5" />
        Editar fechas
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Fechas de Egreso e Ingreso"
        description="Ajustá la fecha y hora de salida (egreso) y el ingreso estimado al depósito."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-checkout-at" className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              Fecha y hora de Egreso *
            </Label>
            <Input
              id="edit-checkout-at"
              type="datetime-local"
              value={checkoutInput}
              onChange={(e) => setCheckoutInput(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-expected-at" className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-white" />
              Fecha y hora estimada de Ingreso *
            </Label>
            <Input
              id="edit-expected-at"
              type="datetime-local"
              value={expectedInput}
              min={checkoutInput}
              onChange={(e) => setExpectedInput(e.target.value)}
              className={dateInvalid ? "border-red-500 ring-1 ring-red-500" : ""}
              required
            />
            {dateInvalid && (
              <p className="text-xs font-medium text-red-400">
                La fecha estimada de ingreso debe ser igual o posterior a la fecha de egreso.
              </p>
            )}
          </div>

          {error && (
            <div className="rounded-md border border-red-500/45 bg-red-500/15 px-3 py-2 text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving || dateInvalid}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar fechas
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/data/repository";
import { demoStore } from "@/lib/data/demo-store";
import type { ActionResult, ShowStatus } from "@/types/database";

const checkoutSchema = z
  .object({
    event_name: z.string().trim().min(2, "El nombre del show es obligatorio."),
    venue: z.string().trim().min(2, "El lugar / venue es obligatorio."),
    responsible_name: z.string().trim().min(2, "Indicá quién retira el equipamiento."),
    checkout_at: z.string().min(1, "La fecha de egreso es obligatoria."),
    expected_return_at: z.string().min(1, "La fecha estimada de ingreso es obligatoria."),
    notes: z.string().trim().optional().nullable(),
    items: z
      .array(
        z.object({
          equipment_id: z.string().min(1),
          quantity: z.coerce.number().int().min(1),
        })
      )
      .min(1, "Agregá al menos un equipo para registrar el egreso."),
  })
  .refine(
    (data) => new Date(data.expected_return_at).getTime() >= new Date(data.checkout_at).getTime(),
    {
      message: "La fecha estimada de ingreso no puede ser anterior a la fecha de egreso.",
      path: ["expected_return_at"],
    }
  );

const checkinSchema = z.object({
  show_id: z.string().min(1),
  close_with_missing: z.boolean().optional().default(false),
  notes: z.string().trim().optional().nullable(),
  actual_return_at: z.string().optional().nullable(),
  items: z.array(
    z.object({
      show_item_id: z.string().min(1),
      add_returned_ok: z.coerce.number().int().min(0),
      add_returned_damaged: z.coerce.number().int().min(0),
      damage_notes: z.string().trim().optional().nullable(),
    })
  ),
});

const updateEventDatesSchema = z
  .object({
    show_id: z.string().min(1),
    checkout_at: z.string().min(1, "La fecha de egreso es obligatoria."),
    expected_return_at: z.string().min(1, "La fecha estimada de ingreso es obligatoria."),
  })
  .refine(
    (data) =>
      new Date(data.expected_return_at).getTime() >=
      new Date(data.checkout_at).getTime(),
    {
      message:
        "La fecha estimada de ingreso no puede ser anterior a la fecha de egreso.",
      path: ["expected_return_at"],
    }
  );

const repairSchema = z.object({
  equipment_id: z.string().min(1),
  quantity: z.coerce.number().int().min(1, "La cantidad debe ser al menos 1."),
  notes: z.string().trim().optional().nullable(),
});

function revalidateOperationalPaths(showId?: string) {
  revalidatePath("/");
  revalidatePath("/inventario");
  revalidatePath("/shows");
  revalidatePath("/eventos/nuevo");
  revalidatePath("/ingresos");
  revalidatePath("/taller");
  revalidatePath("/egresos/nuevo");
  if (showId) {
    revalidatePath(`/shows/${showId}`);
    revalidatePath(`/shows/${showId}/ingreso`);
    revalidatePath(`/shows/${showId}/remito`);
  }
}

export async function processCheckoutAction(
  input: z.input<typeof checkoutSchema>
): Promise<ActionResult<{ showId: string }>> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de egreso inválidos." };
  }

  try {
    if (!isSupabaseConfigured()) {
      const showId = demoStore.processCheckout(profile, parsed.data);
      revalidateOperationalPaths(showId);
      return { ok: true, data: { showId } };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("process_checkout", {
      p_event_name: parsed.data.event_name,
      p_venue: parsed.data.venue,
      p_responsible_name: parsed.data.responsible_name,
      p_checkout_at: new Date(parsed.data.checkout_at).toISOString(),
      p_expected_return_at: new Date(parsed.data.expected_return_at).toISOString(),
      p_notes: parsed.data.notes || null,
      p_items: parsed.data.items,
    });

    if (error) return { ok: false, error: error.message };

    const showId = String(data);
    revalidateOperationalPaths(showId);
    return { ok: true, data: { showId } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al registrar egreso.",
    };
  }
}

export async function processCheckinAction(
  input: z.input<typeof checkinSchema>
): Promise<
  ActionResult<{
    status: ShowStatus;
    pending_units: number;
    missing_closed_units: number;
    actual_return_at: string;
  }>
> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };

  const parsed = checkinSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de ingreso inválidos." };
  }

  for (const item of parsed.data.items) {
    if (item.add_returned_damaged > 0 && !item.damage_notes?.trim()) {
      return {
        ok: false,
        error: "Todos los equipos marcados como rotos / con falla requieren una nota de falla obligatoria.",
      };
    }
  }

  try {
    if (!isSupabaseConfigured()) {
      const result = demoStore.processCheckin(profile, parsed.data);
      revalidateOperationalPaths(parsed.data.show_id);
      return { ok: true, data: result };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("process_checkin", {
      p_show_id: parsed.data.show_id,
      p_items: parsed.data.items,
      p_close_with_missing: parsed.data.close_with_missing,
      p_notes: parsed.data.notes || null,
    });

    if (error) return { ok: false, error: error.message };

    const rpcResult = data as {
      status: ShowStatus;
      pending_units: number;
      missing_closed_units: number;
      actual_return_at: string;
    };

    if (parsed.data.actual_return_at) {
      const returnMs = new Date(parsed.data.actual_return_at).getTime();
      if (!Number.isNaN(returnMs)) {
        const returnIso = new Date(returnMs).toISOString();
        const writer = isServiceRoleConfigured() ? createAdminClient() : supabase;
        const { error: dateErr } = await writer
          .from("shows")
          .update({ actual_return_at: returnIso })
          .eq("id", parsed.data.show_id);
        if (!dateErr) {
          rpcResult.actual_return_at = returnIso;
        }
      }
    }

    revalidateOperationalPaths(parsed.data.show_id);
    return {
      ok: true,
      data: rpcResult,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al registrar ingreso.",
    };
  }
}

export async function updateEventDatesAction(
  input: z.input<typeof updateEventDatesSchema>
): Promise<ActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };

  const parsed = updateEventDatesSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Fechas inválidas.",
    };
  }

  try {
    if (!isSupabaseConfigured()) {
      demoStore.updateShowDates(
        parsed.data.show_id,
        parsed.data.checkout_at,
        parsed.data.expected_return_at
      );
      revalidateOperationalPaths(parsed.data.show_id);
      return { ok: true };
    }

    const checkoutIso = new Date(parsed.data.checkout_at).toISOString();
    const expectedIso = new Date(parsed.data.expected_return_at).toISOString();
    const writer = isServiceRoleConfigured()
      ? createAdminClient()
      : await createClient();

    const { error } = await writer
      .from("shows")
      .update({
        checkout_at: checkoutIso,
        expected_return_at: expectedIso,
      })
      .eq("id", parsed.data.show_id);

    if (error) return { ok: false, error: error.message };

    revalidateOperationalPaths(parsed.data.show_id);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Error al actualizar fechas del evento.",
    };
  }
}

export async function resolveRepairAction(
  input: z.input<typeof repairSchema>
): Promise<ActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };

  const parsed = repairSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  try {
    if (!isSupabaseConfigured()) {
      demoStore.resolveRepair(
        profile,
        parsed.data.equipment_id,
        parsed.data.quantity,
        parsed.data.notes
      );
      revalidateOperationalPaths();
      return { ok: true };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc("resolve_repair", {
      p_equipment_id: parsed.data.equipment_id,
      p_quantity: parsed.data.quantity,
      p_notes: parsed.data.notes || null,
    });

    if (error) return { ok: false, error: error.message };

    revalidateOperationalPaths();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al registrar reparación.",
    };
  }
}

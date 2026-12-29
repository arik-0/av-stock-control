"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/data/repository";
import { demoStore } from "@/lib/data/demo-store";
import type { ActionResult, EquipmentItem, Kit } from "@/types/database";

const equipmentSchema = z.object({
  name: z.string().trim().min(2, "El nombre del equipo es obligatorio."),
  category: z.enum([
    "paneles_led",
    "video",
    "audio_parlantes",
    "consolas_potencias",
    "rigging",
    "cableado",
    "flight_cases",
  ]),
  sku_or_code: z.string().trim().min(2, "El código interno / SKU es obligatorio."),
  batch_code: z.string().trim().optional().nullable(),
  serial_number: z.string().trim().optional().nullable(),
  tracking_type: z.enum(["bulk", "unit"]),
  qty_total: z.coerce.number().int().min(1, "La cantidad debe ser al menos 1."),
  notes: z.string().trim().optional().nullable(),
});

const updateEquipmentSchema = equipmentSchema.extend({
  id: z.string().min(1, "Identificador de equipo inválido."),
  qty_total: z.coerce.number().int().min(0, "La cantidad total no puede ser negativa."),
  is_active: z.boolean().optional().default(true),
});

const kitSchema = z.object({
  name: z.string().trim().min(2, "El nombre del kit es obligatorio."),
  description: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        equipment_id: z.string().min(1),
        quantity: z.coerce.number().int().min(1),
      })
    )
    .min(1, "Agregá al menos un equipo al kit."),
});

const updateKitSchema = kitSchema.extend({
  id: z.string().min(1, "Identificador de kit inválido."),
});

function revalidateInventoryPaths() {
  revalidatePath("/");
  revalidatePath("/inventario");
  revalidatePath("/eventos/nuevo");
  revalidatePath("/egresos/nuevo");
  revalidatePath("/taller");
  revalidatePath("/shows");
}

export async function createEquipmentAction(
  input: z.input<typeof equipmentSchema>
): Promise<ActionResult<EquipmentItem>> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };
  if (profile.role !== "admin") {
    return { ok: false, error: "Solo un administrador puede dar de alta equipos." };
  }

  const parsed = equipmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const qty = parsed.data.tracking_type === "unit" ? 1 : parsed.data.qty_total;

  try {
    if (!isSupabaseConfigured()) {
      const item = demoStore.createEquipment({
        ...parsed.data,
        qty_total: qty,
      });
      revalidateInventoryPaths();
      return { ok: true, data: item };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("equipment_items")
      .insert({
        name: parsed.data.name,
        category: parsed.data.category,
        sku_or_code: parsed.data.sku_or_code.toUpperCase(),
        batch_code: parsed.data.batch_code || null,
        serial_number: parsed.data.serial_number || null,
        tracking_type: parsed.data.tracking_type,
        qty_total: qty,
        qty_available: qty,
        qty_out: 0,
        qty_damaged: 0,
        notes: parsed.data.notes || null,
        is_active: true,
      })
      .select("*")
      .single();

    if (error) return { ok: false, error: error.message };

    revalidateInventoryPaths();
    return { ok: true, data: data as EquipmentItem };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al crear equipo.",
    };
  }
}

export async function updateEquipmentAction(
  input: z.input<typeof updateEquipmentSchema>
): Promise<ActionResult<EquipmentItem>> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };
  if (profile.role !== "admin") {
    return { ok: false, error: "Solo un administrador puede editar equipos." };
  }

  const parsed = updateEquipmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const qty = parsed.data.tracking_type === "unit" ? Math.min(1, parsed.data.qty_total) : parsed.data.qty_total;

  try {
    if (!isSupabaseConfigured()) {
      const updated = demoStore.updateEquipment(profile, parsed.data.id, {
        name: parsed.data.name,
        category: parsed.data.category,
        sku_or_code: parsed.data.sku_or_code,
        batch_code: parsed.data.batch_code,
        serial_number: parsed.data.serial_number,
        tracking_type: parsed.data.tracking_type,
        qty_total: qty,
        notes: parsed.data.notes,
        is_active: parsed.data.is_active,
      });
      revalidateInventoryPaths();
      return { ok: true, data: updated };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_update_equipment", {
      p_equipment_id: parsed.data.id,
      p_name: parsed.data.name,
      p_category: parsed.data.category,
      p_sku_or_code: parsed.data.sku_or_code,
      p_batch_code: parsed.data.batch_code || null,
      p_serial_number: parsed.data.serial_number || null,
      p_tracking_type: parsed.data.tracking_type,
      p_qty_total: qty,
      p_notes: parsed.data.notes || null,
      p_is_active: parsed.data.is_active,
    });

    if (error) return { ok: false, error: error.message };

    revalidateInventoryPaths();
    return { ok: true, data: data as EquipmentItem };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al actualizar equipo.",
    };
  }
}

export async function deleteEquipmentAction(
  equipmentId: string
): Promise<ActionResult<{ mode: "deleted" | "archived" }>> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };
  if (profile.role !== "admin") {
    return { ok: false, error: "Solo un administrador puede dar de baja equipos." };
  }
  if (!equipmentId) return { ok: false, error: "Equipo inválido." };

  try {
    if (!isSupabaseConfigured()) {
      const result = demoStore.deleteOrArchiveEquipment(equipmentId);
      revalidateInventoryPaths();
      return { ok: true, data: result };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_delete_or_archive_equipment", {
      p_equipment_id: equipmentId,
    });

    if (error) return { ok: false, error: error.message };

    revalidateInventoryPaths();
    return { ok: true, data: data as { mode: "deleted" | "archived" } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al dar de baja el equipo.",
    };
  }
}

export async function restoreEquipmentAction(
  equipmentId: string
): Promise<ActionResult<EquipmentItem>> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };
  if (profile.role !== "admin") {
    return { ok: false, error: "Solo un administrador puede reactivar equipos." };
  }
  if (!equipmentId) return { ok: false, error: "Equipo inválido." };

  try {
    if (!isSupabaseConfigured()) {
      const current = demoStore.listEquipment().find((e) => e.id === equipmentId);
      if (!current) return { ok: false, error: "Equipo no encontrado." };
      const restored = demoStore.updateEquipment(profile, equipmentId, {
        name: current.name,
        category: current.category,
        sku_or_code: current.sku_or_code,
        batch_code: current.batch_code,
        serial_number: current.serial_number,
        tracking_type: current.tracking_type,
        qty_total: current.qty_total,
        notes: current.notes,
        is_active: true,
      });
      revalidateInventoryPaths();
      return { ok: true, data: restored };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("equipment_items")
      .update({ is_active: true })
      .eq("id", equipmentId)
      .select("*")
      .single();

    if (error) return { ok: false, error: error.message };

    revalidateInventoryPaths();
    return { ok: true, data: data as EquipmentItem };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al reactivar el equipo.",
    };
  }
}

export async function createKitAction(
  input: z.input<typeof kitSchema>
): Promise<ActionResult<Kit>> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };
  if (profile.role !== "admin") {
    return { ok: false, error: "Solo un administrador puede crear kits." };
  }

  const parsed = kitSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  try {
    if (!isSupabaseConfigured()) {
      const kit = demoStore.createKit(parsed.data);
      revalidateInventoryPaths();
      return { ok: true, data: kit };
    }

    const supabase = await createClient();
    const { data: kitRow, error: kitErr } = await supabase
      .from("kits")
      .insert({
        name: parsed.data.name,
        description: parsed.data.description || null,
      })
      .select("id, name, description, created_at")
      .single();

    if (kitErr || !kitRow) {
      return { ok: false, error: kitErr?.message ?? "No se pudo crear el kit." };
    }

    const { error: itemsErr } = await supabase.from("kit_items").insert(
      parsed.data.items.map((item) => ({
        kit_id: kitRow.id,
        equipment_id: item.equipment_id,
        quantity: item.quantity,
      }))
    );

    if (itemsErr) {
      await supabase.from("kits").delete().eq("id", kitRow.id);
      return { ok: false, error: itemsErr.message };
    }

    revalidateInventoryPaths();
    return {
      ok: true,
      data: { ...(kitRow as Omit<Kit, "items">), items: [] },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al crear kit.",
    };
  }
}

export async function updateKitAction(
  input: z.input<typeof updateKitSchema>
): Promise<ActionResult<Kit>> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };
  if (profile.role !== "admin") {
    return { ok: false, error: "Solo un administrador puede editar kits." };
  }

  const parsed = updateKitSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  try {
    if (!isSupabaseConfigured()) {
      const kit = demoStore.updateKit(parsed.data.id, {
        name: parsed.data.name,
        description: parsed.data.description,
        items: parsed.data.items,
      });
      revalidateInventoryPaths();
      return { ok: true, data: kit };
    }

    const supabase = await createClient();
    const { data: kitRow, error: kitErr } = await supabase
      .from("kits")
      .update({
        name: parsed.data.name,
        description: parsed.data.description || null,
      })
      .eq("id", parsed.data.id)
      .select("id, name, description, created_at")
      .single();

    if (kitErr || !kitRow) {
      return { ok: false, error: kitErr?.message ?? "No se pudo actualizar el kit." };
    }

    const { error: delErr } = await supabase
      .from("kit_items")
      .delete()
      .eq("kit_id", parsed.data.id);

    if (delErr) return { ok: false, error: delErr.message };

    const merged = new Map<string, number>();
    for (const item of parsed.data.items) {
      merged.set(item.equipment_id, (merged.get(item.equipment_id) ?? 0) + item.quantity);
    }

    const { error: insErr } = await supabase.from("kit_items").insert(
      Array.from(merged.entries()).map(([equipment_id, quantity]) => ({
        kit_id: parsed.data.id,
        equipment_id,
        quantity,
      }))
    );

    if (insErr) return { ok: false, error: insErr.message };

    revalidateInventoryPaths();
    return {
      ok: true,
      data: { ...(kitRow as Omit<Kit, "items">), items: [] },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al actualizar kit.",
    };
  }
}

export async function deleteKitAction(kitId: string): Promise<ActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Sesión expirada." };
  if (profile.role !== "admin") {
    return { ok: false, error: "Solo un administrador puede eliminar kits." };
  }
  if (!kitId) return { ok: false, error: "Kit inválido." };

  try {
    if (!isSupabaseConfigured()) {
      demoStore.deleteKit(kitId);
      revalidateInventoryPaths();
      return { ok: true };
    }

    const supabase = await createClient();
    const { error } = await supabase.from("kits").delete().eq("id", kitId);
    if (error) return { ok: false, error: error.message };

    revalidateInventoryPaths();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al eliminar kit.",
    };
  }
}

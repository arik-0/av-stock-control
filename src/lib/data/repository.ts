import "server-only";
import { redirect } from "next/navigation";
import type {
  EquipmentAllocation,
  EquipmentItem,
  EquipmentWithAllocations,
  Kit,
  Profile,
  Show,
  ShowItem,
  StockMovement,
} from "@/types/database";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDemoSession } from "@/lib/data/demo-session";
import { demoStore } from "@/lib/data/demo-store";
import { isServiceRoleConfigured } from "@/lib/env";

export async function getCurrentProfile(): Promise<Profile | null> {
  if (!isSupabaseConfigured()) {
    const session = await getDemoSession();
    if (!session) return null;
    const profile = demoStore.getProfileById(session.userId);
    return profile;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, created_at")
    .eq("id", user.id)
    .single();

  if (!profile) return null;

  return {
    ...profile,
    last_sign_in_at: user.last_sign_in_at ?? null,
  } as Profile;
}

export async function requireProfile(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return profile;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect("/");
  return profile;
}

export async function getEquipmentList(opts?: {
  includeArchived?: boolean;
}): Promise<EquipmentItem[]> {
  const includeArchived = opts?.includeArchived ?? false;
  if (!isSupabaseConfigured()) {
    const items = demoStore.listEquipment();
    return includeArchived ? items : items.filter((e) => e.is_active);
  }
  const supabase = await createClient();
  let query = supabase
    .from("equipment_items")
    .select("*")
    .order("name", { ascending: true });

  if (!includeArchived) {
    query = query.eq("is_active", true);
  }

  let { data, error } = await query;

  // Fallback si la base todavía no ejecutó el ALTER TABLE que agrega is_active
  if (error && error.code === "42703") {
    const retry = await supabase
      .from("equipment_items")
      .select("*")
      .order("name", { ascending: true });
    data = retry.data;
    error = retry.error;
  }

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    ...(row as EquipmentItem),
    is_active: (row as Partial<EquipmentItem>).is_active ?? true,
  }));
}

export async function getEquipmentWithAllocations(opts?: {
  includeArchived?: boolean;
}): Promise<EquipmentWithAllocations[]> {
  const [equipment, shows, movements] = await Promise.all([
    getEquipmentList(opts),
    getShows(),
    getMovements(),
  ]);

  const allocMap = new Map<string, EquipmentAllocation[]>();
  for (const show of shows) {
    if (show.status !== "en_curso" && show.status !== "devolucion_parcial") continue;
    for (const item of show.items ?? []) {
      const pending = item.qty_out - item.qty_returned_ok - item.qty_returned_damaged;
      if (pending <= 0) continue;
      const list = allocMap.get(item.equipment_id) ?? [];
      list.push({
        show_id: show.id,
        remito_number: show.remito_number,
        event_name: show.event_name,
        venue: show.venue,
        responsible_name: show.responsible_name,
        expected_return_at: show.expected_return_at,
        status: show.status,
        qty_pending: pending,
      });
      allocMap.set(item.equipment_id, list);
    }
  }

  const lastDamageMap = new Map<string, string>();
  for (const m of movements) {
    if (m.movement_type === "INGRESO_ROTO" && !lastDamageMap.has(m.equipment_id)) {
      lastDamageMap.set(m.equipment_id, m.notes ?? "Falla reportada en ingreso");
    }
  }

  return equipment.map((eq) => ({
    ...eq,
    allocations: (allocMap.get(eq.id) ?? []).sort(
      (a, b) =>
        new Date(a.expected_return_at).getTime() - new Date(b.expected_return_at).getTime()
    ),
    last_damage_note: lastDamageMap.get(eq.id) ?? null,
  }));
}

export async function getKits(): Promise<Kit[]> {
  if (!isSupabaseConfigured()) {
    return demoStore.listKits();
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("kits")
    .select(
      `
      id,
      name,
      description,
      created_at,
      items:kit_items(
        id,
        kit_id,
        equipment_id,
        quantity,
        equipment:equipment_items(*)
      )
    `
    )
    .order("name", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Kit[];
}

export async function getShows(): Promise<Show[]> {
  if (!isSupabaseConfigured()) {
    return demoStore.listShows();
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shows")
    .select(
      `
      *,
      items:show_items(
        *,
        equipment:equipment_items(*)
      )
    `
    )
    .order("expected_return_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Show[];
}

export async function getShowById(id: string): Promise<Show | null> {
  if (!isSupabaseConfigured()) {
    return demoStore.getShowById(id);
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shows")
    .select(
      `
      *,
      items:show_items(
        *,
        equipment:equipment_items(*)
      )
    `
    )
    .eq("id", id)
    .single();

  if (error || !data) return null;
  const show = data as unknown as Show;
  if (show.items) {
    show.items = (show.items as ShowItem[]).sort((a, b) =>
      (a.equipment?.name ?? "").localeCompare(b.equipment?.name ?? "", "es")
    );
  }
  return show;
}

export async function getMovements(): Promise<StockMovement[]> {
  if (!isSupabaseConfigured()) {
    return demoStore.listMovements();
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_movements")
    .select(
      `
      *,
      equipment:equipment_items(name, sku_or_code),
      show:shows(event_name, remito_number)
    `
    )
    .order("created_at", { ascending: false })
    .limit(300);

  if (error) throw new Error(error.message);

  return (data ?? []).map((row: Record<string, unknown>) => {
    const eq = row.equipment as { name?: string; sku_or_code?: string } | null;
    const sh = row.show as { event_name?: string; remito_number?: number } | null;
    return {
      id: String(row.id),
      equipment_id: String(row.equipment_id),
      show_id: row.show_id ? String(row.show_id) : null,
      movement_type: row.movement_type as StockMovement["movement_type"],
      quantity: Number(row.quantity),
      notes: row.notes ? String(row.notes) : null,
      created_by: row.created_by ? String(row.created_by) : null,
      created_by_name: String(row.created_by_name),
      created_at: String(row.created_at),
      equipment_name: eq?.name ?? "Equipo",
      equipment_sku: eq?.sku_or_code ?? "",
      show_event_name: sh?.event_name ?? null,
      show_remito_number: sh?.remito_number ?? null,
    };
  });
}

export async function getUsersList(): Promise<Profile[]> {
  if (!isSupabaseConfigured()) {
    return demoStore.listUsers();
  }
  const supabase = await createClient();
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, created_at")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  const lastSignInMap = new Map<string, string | null>();
  if (isServiceRoleConfigured()) {
    try {
      const admin = createAdminClient();
      const { data: authUsers } = await admin.auth.admin.listUsers({ perPage: 200 });
      for (const u of authUsers?.users ?? []) {
        lastSignInMap.set(u.id, u.last_sign_in_at ?? null);
      }
    } catch {
      // Si falla listUsers, seguimos devolviendo los perfiles sin last_sign_in_at
    }
  }

  return (profiles ?? []).map((p) => ({
    ...(p as Profile),
    last_sign_in_at: lastSignInMap.get(p.id) ?? null,
  }));
}

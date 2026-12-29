import "server-only";
import { existsSync, readFileSync, writeFileSync } from "fs";
import os from "os";
import path from "path";
import { randomUUID, scryptSync, timingSafeEqual } from "crypto";
import type {
  EquipmentCategory,
  EquipmentItem,
  Kit,
  KitItem,
  MovementType,
  Profile,
  Show,
  ShowItem,
  StockMovement,
  TrackingType,
  UserRole,
} from "@/types/database";

interface DemoUserRecord extends Profile {
  password_hash: string;
}

interface DemoDb {
  users: DemoUserRecord[];
  equipment_items: EquipmentItem[];
  kits: Omit<Kit, "items">[];
  kit_items: Omit<KitItem, "equipment">[];
  shows: Omit<Show, "items">[];
  show_items: Omit<ShowItem, "equipment">[];
  stock_movements: StockMovement[];
  next_remito: number;
}

const STORE_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), "av-demo-store.json")
  : path.join(process.cwd(), ".demo-store.json");

function hashPassword(password: string): string {
  const salt = "av-deposito-salt-v1";
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  return derived.length === storedBuf.length && timingSafeEqual(derived, storedBuf);
}

function createInitialDb(): DemoDb {
  const adminId = "11111111-1111-4111-8111-111111111111";
  const operId = "22222222-2222-4222-8222-222222222222";
  const nowIso = new Date().toISOString();

  return {
    next_remito: 1,
    users: [
      {
        id: adminId,
        full_name: "Martín Gómez",
        email: "admin@avdeposito.com",
        role: "admin",
        created_at: nowIso,
        last_sign_in_at: null,
        password_hash: hashPassword("AdminAV2026!"),
      },
      {
        id: operId,
        full_name: "David Markiewicz",
        email: "david@avdeposito.com",
        role: "operador",
        created_at: nowIso,
        last_sign_in_at: null,
        password_hash: hashPassword("OperadorAV2026!"),
      },
    ],
    equipment_items: [],
    kits: [],
    kit_items: [],
    shows: [],
    show_items: [],
    stock_movements: [],
  };
}

function readDb(): DemoDb {
  if (!existsSync(STORE_PATH)) {
    const init = createInitialDb();
    writeDb(init);
    return init;
  }
  const raw = readFileSync(STORE_PATH, "utf8");
  const parsed = JSON.parse(raw) as DemoDb;
  parsed.equipment_items = parsed.equipment_items.map((e) => ({
    ...e,
    is_active: e.is_active ?? true,
  }));
  return parsed;
}

function writeDb(db: DemoDb): void {
  writeFileSync(STORE_PATH, JSON.stringify(db, null, 2), "utf8");
}

function toPublicProfile(u: DemoUserRecord): Profile {
  return {
    id: u.id,
    full_name: u.full_name,
    email: u.email,
    role: u.role,
    created_at: u.created_at,
    last_sign_in_at: u.last_sign_in_at ?? null,
  };
}

export const demoStore = {
  reset() {
    const init = createInitialDb();
    writeDb(init);
    return init;
  },

  authenticate(email: string, password: string): Profile | null {
    const db = readDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) return null;
    if (!verifyPassword(password, user.password_hash)) return null;
    user.last_sign_in_at = new Date().toISOString();
    writeDb(db);
    return toPublicProfile(user);
  },

  getProfileById(userId: string): Profile | null {
    const db = readDb();
    const user = db.users.find((u) => u.id === userId);
    return user ? toPublicProfile(user) : null;
  },

  listUsers(): Profile[] {
    const db = readDb();
    return [...db.users]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map(toPublicProfile);
  },

  createUser(input: { full_name: string; email: string; password: string; role: UserRole }): Profile {
    const db = readDb();
    const emailNorm = input.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      throw new Error("Ya existe un usuario registrado con ese email.");
    }
    const created: DemoUserRecord = {
      id: randomUUID(),
      full_name: input.full_name.trim(),
      email: emailNorm,
      role: input.role,
      created_at: new Date().toISOString(),
      last_sign_in_at: null,
      password_hash: hashPassword(input.password),
    };
    db.users.push(created);
    writeDb(db);
    return toPublicProfile(created);
  },

  deleteUser(targetUserId: string, actorUserId: string): void {
    const db = readDb();
    if (targetUserId === actorUserId) {
      throw new Error("No podés eliminar tu propia cuenta mientras tenés la sesión activa.");
    }
    const idx = db.users.findIndex((u) => u.id === targetUserId);
    if (idx === -1) {
      throw new Error("Usuario no encontrado.");
    }
    const target = db.users[idx];
    if (target.role === "admin") {
      const remainingAdmins = db.users.filter((u) => u.role === "admin" && u.id !== targetUserId);
      if (remainingAdmins.length === 0) {
        throw new Error("No se puede eliminar al último administrador activo del sistema.");
      }
    }
    // ON DELETE SET NULL en shows y stock_movements conservando created_by_name
    for (const s of db.shows) {
      if (s.created_by === targetUserId) s.created_by = null;
    }
    for (const m of db.stock_movements) {
      if (m.created_by === targetUserId) m.created_by = null;
    }
    db.users.splice(idx, 1);
    writeDb(db);
  },

  listEquipment(): EquipmentItem[] {
    const db = readDb();
    return [...db.equipment_items].sort((a, b) => a.name.localeCompare(b.name, "es"));
  },

  listKits(): Kit[] {
    const db = readDb();
    const eqMap = new Map(db.equipment_items.map((e) => [e.id, e]));
    return db.kits.map((kit) => ({
      ...kit,
      items: db.kit_items
        .filter((ki) => ki.kit_id === kit.id)
        .map((ki) => ({ ...ki, equipment: eqMap.get(ki.equipment_id) })),
    }));
  },

  listShows(): Show[] {
    const db = readDb();
    const eqMap = new Map(db.equipment_items.map((e) => [e.id, e]));
    return [...db.shows]
      .sort((a, b) => new Date(a.expected_return_at).getTime() - new Date(b.expected_return_at).getTime())
      .map((s) => ({
        ...s,
        items: db.show_items
          .filter((si) => si.show_id === s.id)
          .map((si) => ({ ...si, equipment: eqMap.get(si.equipment_id) })),
      }));
  },

  getShowById(id: string): Show | null {
    return this.listShows().find((s) => s.id === id) ?? null;
  },

  listMovements(): StockMovement[] {
    const db = readDb();
    const eqMap = new Map(db.equipment_items.map((e) => [e.id, e]));
    const showMap = new Map(db.shows.map((s) => [s.id, s]));
    return [...db.stock_movements]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((m) => {
        const eq = eqMap.get(m.equipment_id);
        const sh = m.show_id ? showMap.get(m.show_id) : undefined;
        return {
          ...m,
          equipment_name: eq?.name ?? "Equipo",
          equipment_sku: eq?.sku_or_code ?? "",
          show_event_name: sh?.event_name ?? null,
          show_remito_number: sh?.remito_number ?? null,
        };
      });
  },

  createEquipment(input: {
    name: string;
    category: EquipmentCategory;
    sku_or_code: string;
    batch_code?: string | null;
    serial_number?: string | null;
    tracking_type: TrackingType;
    qty_total: number;
    notes?: string | null;
  }): EquipmentItem {
    const db = readDb();
    const skuNorm = input.sku_or_code.trim().toUpperCase();
    if (db.equipment_items.some((e) => e.sku_or_code.toUpperCase() === skuNorm)) {
      throw new Error(`Ya existe un equipo con código ${skuNorm}.`);
    }
    const qty = input.tracking_type === "unit" ? 1 : Math.floor(input.qty_total);
    if (qty < 0) throw new Error("La cantidad total no puede ser negativa.");
    const now = new Date().toISOString();
    const created: EquipmentItem = {
      id: randomUUID(),
      name: input.name.trim(),
      category: input.category,
      sku_or_code: skuNorm,
      batch_code: input.batch_code?.trim() || null,
      serial_number: input.serial_number?.trim() || null,
      tracking_type: input.tracking_type,
      qty_total: qty,
      qty_available: qty,
      qty_out: 0,
      qty_damaged: 0,
      notes: input.notes?.trim() || null,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    db.equipment_items.push(created);
    writeDb(db);
    return created;
  },

  updateEquipment(
    actor: Profile,
    equipmentId: string,
    input: {
      name: string;
      category: EquipmentCategory;
      sku_or_code: string;
      batch_code?: string | null;
      serial_number?: string | null;
      tracking_type: TrackingType;
      qty_total: number;
      notes?: string | null;
      is_active?: boolean;
    }
  ): EquipmentItem {
    const db = readDb();
    const eq = db.equipment_items.find((e) => e.id === equipmentId);
    if (!eq) throw new Error("Equipo no encontrado.");

    const skuNorm = input.sku_or_code.trim().toUpperCase();
    if (!skuNorm) throw new Error("El código interno / SKU es obligatorio.");
    if (
      db.equipment_items.some(
        (e) => e.id !== equipmentId && e.sku_or_code.toUpperCase() === skuNorm
      )
    ) {
      throw new Error(`Ya existe otro equipo con código ${skuNorm}.`);
    }

    const committed = eq.qty_out + eq.qty_damaged;
    const newTotal = Math.floor(input.qty_total);
    if (input.tracking_type === "unit" && (newTotal > 1 || committed > 1)) {
      throw new Error(
        "Un equipo controlado por unidad/serie no puede tener más de 1 unidad total ni comprometida."
      );
    }
    if (newTotal < committed) {
      throw new Error(
        `La cantidad total (${newTotal}) no puede ser menor a las unidades comprometidas (En Show: ${eq.qty_out}, En Taller: ${eq.qty_damaged}).`
      );
    }

    const nextActive = input.is_active ?? eq.is_active;
    if (!nextActive && eq.qty_out > 0) {
      throw new Error(
        `No podés archivar "${eq.name}" porque tiene ${eq.qty_out} u. actualmente En Show.`
      );
    }

    const prevTotal = eq.qty_total;
    const newAvailable = newTotal - committed;
    const now = new Date().toISOString();

    eq.name = input.name.trim();
    eq.category = input.category;
    eq.sku_or_code = skuNorm;
    eq.batch_code = input.batch_code?.trim() || null;
    eq.serial_number = input.serial_number?.trim() || null;
    eq.tracking_type = input.tracking_type;
    eq.qty_total = newTotal;
    eq.qty_available = newAvailable;
    eq.notes = input.notes?.trim() || null;
    eq.is_active = nextActive;
    eq.updated_at = now;

    if (newTotal !== prevTotal) {
      db.stock_movements.push({
        id: randomUUID(),
        equipment_id: eq.id,
        show_id: null,
        movement_type: "AJUSTE_STOCK",
        quantity: Math.abs(newTotal - prevTotal),
        notes: `Ajuste de stock total desde ABM: ${prevTotal} → ${newTotal} u. (En Depósito: ${newAvailable} u.)`,
        created_by: actor.id,
        created_by_name: actor.full_name,
        created_at: now,
      });
    }

    writeDb(db);
    return { ...eq };
  },

  deleteOrArchiveEquipment(equipmentId: string): { mode: "deleted" | "archived" } {
    const db = readDb();
    const idx = db.equipment_items.findIndex((e) => e.id === equipmentId);
    if (idx === -1) throw new Error("Equipo no encontrado.");

    const eq = db.equipment_items[idx];
    if (eq.qty_out > 0) {
      throw new Error(
        `No podés dar de baja "${eq.name}" porque tiene ${eq.qty_out} u. actualmente En Show.`
      );
    }

    const hasHistory =
      db.show_items.some((si) => si.equipment_id === equipmentId) ||
      db.stock_movements.some((m) => m.equipment_id === equipmentId);

    if (hasHistory) {
      db.kit_items = db.kit_items.filter((ki) => ki.equipment_id !== equipmentId);
      eq.is_active = false;
      eq.updated_at = new Date().toISOString();
      writeDb(db);
      return { mode: "archived" };
    }

    db.kit_items = db.kit_items.filter((ki) => ki.equipment_id !== equipmentId);
    db.equipment_items.splice(idx, 1);
    writeDb(db);
    return { mode: "deleted" };
  },

  updateKit(
    kitId: string,
    input: {
      name: string;
      description?: string | null;
      items: { equipment_id: string; quantity: number }[];
    }
  ): Kit {
    const db = readDb();
    const kit = db.kits.find((k) => k.id === kitId);
    if (!kit) throw new Error("Kit no encontrado.");

    const nameTrim = input.name.trim();
    if (
      db.kits.some(
        (k) => k.id !== kitId && k.name.toLowerCase() === nameTrim.toLowerCase()
      )
    ) {
      throw new Error("Ya existe otro kit con ese nombre.");
    }
    if (!input.items.length) {
      throw new Error("El kit debe tener al menos un equipo.");
    }

    kit.name = nameTrim;
    kit.description = input.description?.trim() || null;

    db.kit_items = db.kit_items.filter((ki) => ki.kit_id !== kitId);
    const merged = new Map<string, number>();
    for (const item of input.items) {
      if (item.quantity <= 0) continue;
      merged.set(item.equipment_id, (merged.get(item.equipment_id) ?? 0) + Math.floor(item.quantity));
    }
    for (const [equipment_id, quantity] of merged.entries()) {
      db.kit_items.push({ id: randomUUID(), kit_id: kitId, equipment_id, quantity });
    }

    writeDb(db);
    return this.listKits().find((k) => k.id === kitId)!;
  },

  deleteKit(kitId: string): void {
    const db = readDb();
    const idx = db.kits.findIndex((k) => k.id === kitId);
    if (idx === -1) throw new Error("Kit no encontrado.");
    db.kit_items = db.kit_items.filter((ki) => ki.kit_id !== kitId);
    db.kits.splice(idx, 1);
    writeDb(db);
  },

  createKit(input: {
    name: string;
    description?: string | null;
    items: { equipment_id: string; quantity: number }[];
  }): Kit {
    const db = readDb();
    if (db.kits.some((k) => k.name.toLowerCase() === input.name.trim().toLowerCase())) {
      throw new Error("Ya existe un kit con ese nombre.");
    }
    if (!input.items.length) throw new Error("El kit debe tener al menos un equipo.");
    const kitId = randomUUID();
    const kitRecord = {
      id: kitId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      created_at: new Date().toISOString(),
    };
    db.kits.push(kitRecord);
    const merged = new Map<string, number>();
    for (const item of input.items) {
      if (item.quantity <= 0) continue;
      merged.set(item.equipment_id, (merged.get(item.equipment_id) ?? 0) + Math.floor(item.quantity));
    }
    for (const [equipment_id, quantity] of merged.entries()) {
      db.kit_items.push({ id: randomUUID(), kit_id: kitId, equipment_id, quantity });
    }
    writeDb(db);
    return this.listKits().find((k) => k.id === kitId)!;
  },

  processCheckout(
    actor: Profile,
    input: {
      event_name: string;
      venue: string;
      responsible_name: string;
      checkout_at: string;
      expected_return_at: string;
      notes?: string | null;
      items: { equipment_id: string; quantity: number }[];
    }
  ): string {
    const db = readDb();
    const checkoutMs = new Date(input.checkout_at).getTime();
    const expectedMs = new Date(input.expected_return_at).getTime();
    if (Number.isNaN(checkoutMs) || Number.isNaN(expectedMs)) {
      throw new Error("Las fechas de egreso e ingreso estimado no son válidas.");
    }
    if (expectedMs < checkoutMs) {
      throw new Error("La fecha estimada de ingreso no puede ser anterior a la fecha de egreso.");
    }
    if (!input.items.length) {
      throw new Error("Debes seleccionar al menos un equipo para egresar.");
    }

    // Consolidar cantidades por equipment_id
    const totals = new Map<string, number>();
    for (const item of input.items) {
      const qty = Math.floor(item.quantity);
      if (qty <= 0) throw new Error("Todas las cantidades de egreso deben ser mayores a cero.");
      totals.set(item.equipment_id, (totals.get(item.equipment_id) ?? 0) + qty);
    }

    // Validar stock antes de mutar (atomicidad)
    for (const [eqId, qty] of totals.entries()) {
      const eq = db.equipment_items.find((e) => e.id === eqId);
      if (!eq) throw new Error(`Equipo no encontrado: ${eqId}`);
      if (!eq.is_active) {
        throw new Error(
          `El equipo "${eq.name}" (${eq.sku_or_code}) está archivado y no puede egresarse.`
        );
      }
      if (eq.qty_available < qty) {
        throw new Error(
          `Stock insuficiente para "${eq.name}" (${eq.sku_or_code}). Disponible: ${eq.qty_available}, solicitado: ${qty}.`
        );
      }
    }

    const now = new Date().toISOString();
    const showId = randomUUID();
    const remitoNumber = db.next_remito++;

    db.shows.push({
      id: showId,
      remito_number: remitoNumber,
      event_name: input.event_name.trim(),
      venue: input.venue.trim(),
      responsible_name: input.responsible_name.trim(),
      checkout_at: new Date(checkoutMs).toISOString(),
      expected_return_at: new Date(expectedMs).toISOString(),
      actual_return_at: null,
      status: "en_curso",
      notes: input.notes?.trim() || null,
      created_by: actor.id,
      created_by_name: actor.full_name,
      created_at: now,
      updated_at: now,
    });

    for (const [eqId, qty] of totals.entries()) {
      const eq = db.equipment_items.find((e) => e.id === eqId)!;
      eq.qty_available -= qty;
      eq.qty_out += qty;
      eq.updated_at = now;

      db.show_items.push({
        id: randomUUID(),
        show_id: showId,
        equipment_id: eqId,
        qty_out: qty,
        qty_returned_ok: 0,
        qty_returned_damaged: 0,
        damage_notes: null,
      });

      db.stock_movements.push({
        id: randomUUID(),
        equipment_id: eqId,
        show_id: showId,
        movement_type: "EGRESO",
        quantity: qty,
        notes: `Egreso a show "${input.event_name.trim()}" (${input.venue.trim()}) - Retira: ${input.responsible_name.trim()}`,
        created_by: actor.id,
        created_by_name: actor.full_name,
        created_at: now,
      });
    }

    writeDb(db);
    return showId;
  },

  processCheckin(
    actor: Profile,
    input: {
      show_id: string;
      items: {
        show_item_id: string;
        add_returned_ok: number;
        add_returned_damaged: number;
        damage_notes?: string | null;
      }[];
      close_with_missing?: boolean;
      notes?: string | null;
      actual_return_at?: string | null;
    }
  ): { status: Show["status"]; pending_units: number; missing_closed_units: number; actual_return_at: string } {
    const db = readDb();
    const show = db.shows.find((s) => s.id === input.show_id);
    if (!show) throw new Error("Show no encontrado.");
    if (show.status !== "en_curso" && show.status !== "devolucion_parcial") {
      throw new Error("Este show ya se encuentra cerrado.");
    }

    // Validación previa completa (atomicidad)
    let hasChanges = false;
    for (const item of input.items) {
      const addOk = Math.floor(item.add_returned_ok || 0);
      const addDmg = Math.floor(item.add_returned_damaged || 0);
      if (addOk < 0 || addDmg < 0) throw new Error("Las cantidades devueltas no pueden ser negativas.");
      if (addOk === 0 && addDmg === 0) continue;
      hasChanges = true;

      const si = db.show_items.find((x) => x.id === item.show_item_id && x.show_id === show.id);
      if (!si) throw new Error("Ítem inválido para este remito.");
      const eq = db.equipment_items.find((e) => e.id === si.equipment_id)!;
      if (si.qty_returned_ok + addOk + si.qty_returned_damaged + addDmg > si.qty_out) {
        throw new Error(`La devolución de "${eq.name}" excede la cantidad egresada (${si.qty_out} u.).`);
      }
      if (addDmg > 0 && !item.damage_notes?.trim()) {
        throw new Error(`Debes ingresar una nota de falla obligatoria para "${eq.name}".`);
      }
    }

    if (!hasChanges && !input.close_with_missing) {
      throw new Error("Debes registrar al menos una unidad devuelta o cerrar el show con faltantes.");
    }

    const now = new Date().toISOString();
    const pushMovement = (
      equipment_id: string,
      movement_type: MovementType,
      quantity: number,
      notes: string
    ) => {
      db.stock_movements.push({
        id: randomUUID(),
        equipment_id,
        show_id: show.id,
        movement_type,
        quantity,
        notes,
        created_by: actor.id,
        created_by_name: actor.full_name,
        created_at: now,
      });
    };

    for (const item of input.items) {
      const addOk = Math.floor(item.add_returned_ok || 0);
      const addDmg = Math.floor(item.add_returned_damaged || 0);
      if (addOk === 0 && addDmg === 0) continue;

      const si = db.show_items.find((x) => x.id === item.show_item_id && x.show_id === show.id)!;
      const eq = db.equipment_items.find((e) => e.id === si.equipment_id)!;
      const dmgNote = item.damage_notes?.trim() || "";

      si.qty_returned_ok += addOk;
      si.qty_returned_damaged += addDmg;
      if (addDmg > 0 && dmgNote) {
        si.damage_notes = si.damage_notes ? `${si.damage_notes} | ${dmgNote}` : dmgNote;
      }

      eq.qty_out -= addOk + addDmg;
      eq.qty_available += addOk;
      eq.qty_damaged += addDmg;
      eq.updated_at = now;

      if (addOk > 0) {
        pushMovement(eq.id, "INGRESO_OK", addOk, input.notes?.trim() || `Devolución OK desde show "${show.event_name}"`);
      }
      if (addDmg > 0) {
        pushMovement(eq.id, "INGRESO_ROTO", addDmg, `Falla reportada en "${show.event_name}": ${dmgNote}`);
      }
    }

    const showItems = db.show_items.filter((x) => x.show_id === show.id);
    const pending = showItems.reduce(
      (acc, x) => acc + (x.qty_out - x.qty_returned_ok - x.qty_returned_damaged),
      0
    );

    let newStatus: Show["status"];
    let missingClosed = 0;

    if (pending === 0) {
      newStatus = "cerrado_ok";
    } else if (input.close_with_missing) {
      newStatus = "cerrado_faltantes";
      missingClosed = pending;
      for (const si of showItems) {
        const missing = si.qty_out - si.qty_returned_ok - si.qty_returned_damaged;
        if (missing > 0) {
          const eq = db.equipment_items.find((e) => e.id === si.equipment_id)!;
          eq.qty_out -= missing;
          eq.qty_total -= missing;
          eq.updated_at = now;
          pushMovement(
            eq.id,
            "FALTANTE",
            missing,
            input.notes?.trim() || `Cierre con faltante en show "${show.event_name}"`
          );
        }
      }
    } else {
      newStatus = "devolucion_parcial";
    }

    let actualReturnIso = now;
    if (input.actual_return_at) {
      const parsedReturnMs = new Date(input.actual_return_at).getTime();
      if (Number.isNaN(parsedReturnMs)) {
        throw new Error("La fecha de ingreso no es válida.");
      }
      if (parsedReturnMs < new Date(show.checkout_at).getTime()) {
        throw new Error("La fecha de ingreso no puede ser anterior a la fecha de egreso.");
      }
      actualReturnIso = new Date(parsedReturnMs).toISOString();
    }

    show.status = newStatus;
    show.actual_return_at = actualReturnIso;
    show.updated_at = now;
    if (input.notes?.trim()) {
      show.notes = show.notes ? `${show.notes}\n${input.notes.trim()}` : input.notes.trim();
    }

    writeDb(db);
    return {
      status: newStatus,
      pending_units: input.close_with_missing ? 0 : pending,
      missing_closed_units: missingClosed,
      actual_return_at: actualReturnIso,
    };
  },

  updateShowDates(
    showId: string,
    checkoutAt: string,
    expectedReturnAt: string
  ): Show {
    const db = readDb();
    const show = db.shows.find((s) => s.id === showId);
    if (!show) throw new Error("Evento no encontrado.");

    const checkoutMs = new Date(checkoutAt).getTime();
    const expectedMs = new Date(expectedReturnAt).getTime();
    if (Number.isNaN(checkoutMs) || Number.isNaN(expectedMs)) {
      throw new Error("Las fechas de egreso e ingreso no son válidas.");
    }
    if (expectedMs < checkoutMs) {
      throw new Error(
        "La fecha estimada de ingreso no puede ser anterior a la fecha de egreso."
      );
    }

    show.checkout_at = new Date(checkoutMs).toISOString();
    show.expected_return_at = new Date(expectedMs).toISOString();
    show.updated_at = new Date().toISOString();
    writeDb(db);
    return this.getShowById(showId)!;
  },

  resolveRepair(actor: Profile, equipmentId: string, quantity: number, notes?: string | null) {
    const db = readDb();
    const qty = Math.floor(quantity);
    if (qty <= 0) throw new Error("La cantidad reparada debe ser mayor a cero.");
    const eq = db.equipment_items.find((e) => e.id === equipmentId);
    if (!eq) throw new Error("Equipo no encontrado.");
    if (eq.qty_damaged < qty) {
      throw new Error(`No puedes reparar ${qty} u. de "${eq.name}" porque solo hay ${eq.qty_damaged} u. en taller.`);
    }
    const now = new Date().toISOString();
    eq.qty_damaged -= qty;
    eq.qty_available += qty;
    eq.updated_at = now;

    db.stock_movements.push({
      id: randomUUID(),
      equipment_id: eq.id,
      show_id: null,
      movement_type: "REPARADO",
      quantity: qty,
      notes: notes?.trim() || "Reparado y reincorporado a depósito",
      created_by: actor.id,
      created_by_name: actor.full_name,
      created_at: now,
    });

    writeDb(db);
    return { qty_available: eq.qty_available, qty_damaged: eq.qty_damaged };
  },
};

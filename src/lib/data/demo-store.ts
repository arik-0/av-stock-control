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

function hoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

function createInitialDb(): DemoDb {
  const adminId = "11111111-1111-4111-8111-111111111111";
  const operId = "22222222-2222-4222-8222-222222222222";
  const nowIso = new Date().toISOString();

  const eq = (
    id: string,
    name: string,
    category: EquipmentCategory,
    sku_or_code: string,
    tracking_type: TrackingType,
    qty_total: number,
    qty_available: number,
    qty_out: number,
    qty_damaged: number,
    extra: { batch_code?: string | null; serial_number?: string | null; notes?: string | null } = {}
  ): EquipmentItem => ({
    id,
    name,
    category,
    sku_or_code,
    batch_code: extra.batch_code ?? null,
    serial_number: extra.serial_number ?? null,
    tracking_type,
    qty_total,
    qty_available,
    qty_out,
    qty_damaged,
    notes: extra.notes ?? null,
    is_active: true,
    created_at: hoursFromNow(-24 * 60),
    updated_at: nowIso,
  });

  const ids = {
    ledP39: "a1000001-0000-4000-8000-000000000001",
    ledP26: "a1000001-0000-4000-8000-000000000002",
    novastar: "a1000001-0000-4000-8000-000000000003",
    vx1000: "a1000001-0000-4000-8000-000000000004",
    atem: "a1000001-0000-4000-8000-000000000005",
    resolume: "a1000001-0000-4000-8000-000000000006",
    sdiConv: "a1000001-0000-4000-8000-000000000007",
    topK2: "a1000001-0000-4000-8000-000000000008",
    monQsc: "a1000001-0000-4000-8000-000000000009",
    sub1: "a1000001-0000-4000-8000-000000000010",
    sub2: "a1000001-0000-4000-8000-000000000011",
    evEtx: "a1000001-0000-4000-8000-000000000012",
    wing: "a1000001-0000-4000-8000-000000000013",
    yamaha: "a1000001-0000-4000-8000-000000000014",
    powersoft: "a1000001-0000-4000-8000-000000000015",
    bumper: "a1000001-0000-4000-8000-000000000016",
    clamps: "a1000001-0000-4000-8000-000000000017",
    eslingas: "a1000001-0000-4000-8000-000000000018",
    pwrcon: "a1000001-0000-4000-8000-000000000019",
    speakon: "a1000001-0000-4000-8000-000000000020",
    xlr: "a1000001-0000-4000-8000-000000000021",
    caseLed: "a1000001-0000-4000-8000-000000000022",
  };

  const showLate = "c3000001-0000-4000-8000-000000000001";
  const showToday = "c3000001-0000-4000-8000-000000000002";
  const showOkTime = "c3000001-0000-4000-8000-000000000003";
  const showClosed = "c3000001-0000-4000-8000-000000000004";

  // Asegurar que "Vence Hoy" quede dentro del mismo día calendario actual
  const todayTarget = new Date();
  if (todayTarget.getHours() >= 22) {
    todayTarget.setHours(23, 55, 0, 0);
  } else {
    todayTarget.setHours(todayTarget.getHours() + 2, 30, 0, 0);
  }

  return {
    next_remito: 1005,
    users: [
      {
        id: adminId,
        full_name: "Martín Gómez",
        email: "admin@avdeposito.com",
        role: "admin",
        created_at: hoursFromNow(-24 * 60),
        last_sign_in_at: hoursFromNow(-1),
        password_hash: hashPassword("AdminAV2026!"),
      },
      {
        id: operId,
        full_name: "David Markiewicz",
        email: "david@avdeposito.com",
        role: "operador",
        created_at: hoursFromNow(-24 * 30),
        last_sign_in_at: hoursFromNow(-4),
        password_hash: hashPassword("OperadorAV2026!"),
      },
    ],
    equipment_items: [
      eq(ids.ledP39, "Gabinete LED P3.91 Outdoor 50x100cm", "paneles_led", "LED-P391-OUT", "bulk", 48, 25, 22, 1, { batch_code: "BATCH-2025-A", notes: "Calibración NovaLCT Lote A - SMD1921 IP65" }),
      eq(ids.ledP26, "Gabinete LED P2.60 Indoor 50x50cm", "paneles_led", "LED-P260-IN", "bulk", 32, 24, 8, 0, { batch_code: "BATCH-2026-C", notes: "Curvable +/-5° para escenografía corporativa" }),
      eq(ids.novastar, "Procesador Video NovaStar VX400 #01", "video", "VID-VX400-01", "unit", 1, 0, 1, 0, { serial_number: "NV-400-88321", notes: "Firmware v1.4.2 - Incluye rack ears" }),
      eq(ids.vx1000, "Procesador Video NovaStar VX1000 #02", "video", "VID-VX1000-02", "unit", 1, 1, 0, 0, { serial_number: "NV-1000-99104", notes: "Hasta 6.5M píxeles - 10 puertos Ethernet" }),
      eq(ids.atem, "Switcher Blackmagic ATEM Television Studio HD8", "video", "VID-ATEM-HD8", "unit", 1, 1, 0, 0, { serial_number: "BM-HD8-55012", notes: "En flight case con monitor de previo" }),
      eq(ids.resolume, "Media Server Resolume Arena Rack #01", "video", "VID-RES-01", "unit", 1, 0, 1, 0, { serial_number: "RES-RTX4080-01", notes: "RTX 4080 + 2x SDI DeckLink 8K" }),
      eq(ids.sdiConv, "Conversor Micro SDI a HDMI 3G", "video", "VID-CONV-SDI", "bulk", 10, 8, 2, 0, { notes: "Con fuente USB-C incluida" }),
      eq(ids.topK2, "Parlante Activo RCF HDL 20-A Line Array", "audio_parlantes", "AUD-RCF-HDL20", "bulk", 12, 8, 4, 0, { notes: "Cajas de 2 en dolly" }),
      eq(ids.monQsc, "Monitor de Piso Activo QSC K12.2 #01", "audio_parlantes", "AUD-QSCK12-01", "unit", 1, 1, 0, 0, { serial_number: "QSC-K12-44019", notes: "Incluye funda acolchada" }),
      eq(ids.sub1, "Subwoofer Activo JBL SRX828SP #01", "audio_parlantes", "AUD-SUB-828-01", "unit", 1, 0, 1, 0, { serial_number: "JBL-828-71001", notes: "Doble 18 pulgadas - Con ruedas" }),
      eq(ids.sub2, "Subwoofer Activo JBL SRX828SP #02", "audio_parlantes", "AUD-SUB-828-02", "unit", 1, 0, 1, 0, { serial_number: "JBL-828-71002", notes: "Doble 18 pulgadas - Con ruedas" }),
      eq(ids.evEtx, "Parlante Activo Electro-Voice ETX-15P", "audio_parlantes", "AUD-EV-ETX15", "bulk", 6, 4, 2, 0, { notes: "Ideal refuerzo lateral o DJ booth" }),
      eq(ids.wing, "Consola Digital Behringer Wing #01", "consolas_potencias", "CON-WING-01", "unit", 1, 0, 1, 0, { serial_number: "BH-WNG-20411", notes: "Con stagebox S32 y cable Cat6 50m" }),
      eq(ids.yamaha, "Consola Digital Yamaha QL5 #01", "consolas_potencias", "CON-QL5-01", "unit", 1, 1, 0, 0, { serial_number: "YM-QL5-11982", notes: "Con Dante Card configurada" }),
      eq(ids.powersoft, "Potencia Powersoft X4 Dante #01", "consolas_potencias", "POT-PSX4-01", "unit", 1, 1, 0, 0, { serial_number: "PS-X4-30918", notes: "4 canales DSP" }),
      eq(ids.bumper, "Bumper de Colgado LED 50cm Single", "rigging", "RIG-BMP-LED50", "bulk", 16, 10, 6, 0, { batch_code: "RIG-2025", notes: "Certificación carga 500kg" }),
      eq(ids.clamps, "Clamp Trigger Aliscaf 50mm Negro", "rigging", "RIG-CLMP-50", "bulk", 60, 44, 16, 0, { notes: "En cajón plástico azul" }),
      eq(ids.eslingas, "Eslinga de Acero Seguridad 3mm x 1m", "rigging", "RIG-ESL-1M", "bulk", 40, 32, 8, 0, { notes: "Mosquetón con rosca" }),
      eq(ids.pwrcon, "Cable PowerCON Azul/Blanco 10m Link", "cableado", "CAB-PWC-10M", "bulk", 50, 33, 16, 1, { notes: "Sección 3x2.5mm - Taller: 1 ficha quebrada" }),
      eq(ids.speakon, "Cable Speakon Neutrik NL4 15m", "cableado", "CAB-SPK-15M", "bulk", 30, 22, 8, 0, { notes: "Manguera taller 4x2.5mm" }),
      eq(ids.xlr, "Cable XLR Canon-Canon 10m", "cableado", "CAB-XLR-10M", "bulk", 60, 42, 18, 0, { notes: "Neutrik original" }),
      eq(ids.caseLed, "Flight Case LED x6 Gabinetes 50x100", "flight_cases", "FC-LED-6X", "bulk", 8, 4, 4, 0, { notes: "Con ruedas giratorias con freno" }),
    ],
    kits: [
      {
        id: "b2000001-0000-4000-8000-000000000001",
        name: "Kit Pantalla LED 4x2m P3.91",
        description: "8 gabinetes 50x100cm, 4 bumpers, 8 links PowerCON y 1 flight case.",
        created_at: hoursFromNow(-24 * 45),
      },
      {
        id: "b2000001-0000-4000-8000-000000000002",
        name: "Kit Audio PA Mediano",
        description: "4 tops line array HDL 20-A, 2 subs JBL 828, 6 cables Speakon y 10 XLR.",
        created_at: hoursFromNow(-24 * 40),
      },
      {
        id: "b2000001-0000-4000-8000-000000000003",
        name: "Kit Control & Switching Video",
        description: "Switcher ATEM HD8, 2 conversores SDI-HDMI y 4 cables XLR audio embebido.",
        created_at: hoursFromNow(-24 * 20),
      },
    ],
    kit_items: [
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000001", equipment_id: ids.ledP39, quantity: 8 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000001", equipment_id: ids.bumper, quantity: 4 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000001", equipment_id: ids.pwrcon, quantity: 8 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000001", equipment_id: ids.caseLed, quantity: 1 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000002", equipment_id: ids.topK2, quantity: 4 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000002", equipment_id: ids.sub1, quantity: 1 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000002", equipment_id: ids.sub2, quantity: 1 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000002", equipment_id: ids.speakon, quantity: 6 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000002", equipment_id: ids.xlr, quantity: 10 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000003", equipment_id: ids.atem, quantity: 1 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000003", equipment_id: ids.sdiConv, quantity: 2 },
      { id: randomUUID(), kit_id: "b2000001-0000-4000-8000-000000000003", equipment_id: ids.xlr, quantity: 4 },
    ],
    shows: [
      {
        id: showLate,
        remito_number: 1002,
        event_name: "Festival Río Electrónico",
        venue: "Costanera Norte - Escenario B",
        responsible_name: "Diego Morales",
        checkout_at: hoursFromNow(-72),
        expected_return_at: hoursFromNow(-28),
        actual_return_at: null,
        status: "en_curso",
        notes: "Retiro en camión Iveco patente AG-441-KD. Llamar a producción antes de descargar.",
        created_by: adminId,
        created_by_name: "Martín Gómez",
        created_at: hoursFromNow(-72),
        updated_at: hoursFromNow(-72),
      },
      {
        id: showToday,
        remito_number: 1003,
        event_name: "Convención Anual FinTech",
        venue: "Hotel Hilton Puerto Madero",
        responsible_name: "Sofía Herrera",
        checkout_at: hoursFromNow(-20),
        expected_return_at: todayTarget.toISOString(),
        actual_return_at: null,
        status: "en_curso",
        notes: "Desarme pactado al finalizar el cierre.",
        created_by: operId,
        created_by_name: "David Markiewicz",
        created_at: hoursFromNow(-20),
        updated_at: hoursFromNow(-20),
      },
      {
        id: showOkTime,
        remito_number: 1004,
        event_name: "Gala Deportiva Nocturna",
        venue: "Estadio Obras Sanitarias",
        responsible_name: "Tomás Vega",
        checkout_at: hoursFromNow(-24),
        expected_return_at: hoursFromNow(72),
        actual_return_at: hoursFromNow(-2),
        status: "devolucion_parcial",
        notes: "Ya volvió el refuerzo lateral de monitores. Resta retirar pantalla y rigging.",
        created_by: operId,
        created_by_name: "David Markiewicz",
        created_at: hoursFromNow(-24),
        updated_at: hoursFromNow(-2),
      },
      {
        id: showClosed,
        remito_number: 1001,
        event_name: "Lanzamiento Producto Aura",
        venue: "Usina del Arte",
        responsible_name: "Nicolás Benítez",
        checkout_at: hoursFromNow(-240),
        expected_return_at: hoursFromNow(-192),
        actual_return_at: hoursFromNow(-191),
        status: "cerrado_ok",
        notes: "Devolución completa. Un gabinete LED y un PowerCON ingresaron a taller.",
        created_by: adminId,
        created_by_name: "Martín Gómez",
        created_at: hoursFromNow(-240),
        updated_at: hoursFromNow(-191),
      },
    ],
    show_items: [
      // Show Atrasado
      { id: randomUUID(), show_id: showLate, equipment_id: ids.ledP39, qty_out: 16, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showLate, equipment_id: ids.novastar, qty_out: 1, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showLate, equipment_id: ids.bumper, qty_out: 4, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showLate, equipment_id: ids.pwrcon, qty_out: 10, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showLate, equipment_id: ids.caseLed, qty_out: 3, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showLate, equipment_id: ids.clamps, qty_out: 10, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      // Show Vence Hoy
      { id: randomUUID(), show_id: showToday, equipment_id: ids.ledP26, qty_out: 8, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showToday, equipment_id: ids.resolume, qty_out: 1, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showToday, equipment_id: ids.sdiConv, qty_out: 2, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showToday, equipment_id: ids.wing, qty_out: 1, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showToday, equipment_id: ids.topK2, qty_out: 4, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showToday, equipment_id: ids.sub1, qty_out: 1, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showToday, equipment_id: ids.sub2, qty_out: 1, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showToday, equipment_id: ids.speakon, qty_out: 6, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showToday, equipment_id: ids.xlr, qty_out: 12, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      // Show En Tiempo (Devolución Parcial)
      { id: randomUUID(), show_id: showOkTime, equipment_id: ids.ledP39, qty_out: 6, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showOkTime, equipment_id: ids.bumper, qty_out: 2, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showOkTime, equipment_id: ids.clamps, qty_out: 6, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showOkTime, equipment_id: ids.eslingas, qty_out: 8, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showOkTime, equipment_id: ids.pwrcon, qty_out: 6, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showOkTime, equipment_id: ids.caseLed, qty_out: 1, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showOkTime, equipment_id: ids.speakon, qty_out: 2, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showOkTime, equipment_id: ids.xlr, qty_out: 6, qty_returned_ok: 0, qty_returned_damaged: 0, damage_notes: null },
      { id: randomUUID(), show_id: showOkTime, equipment_id: ids.evEtx, qty_out: 4, qty_returned_ok: 2, qty_returned_damaged: 0, damage_notes: null },
      // Show Cerrado OK
      { id: randomUUID(), show_id: showClosed, equipment_id: ids.ledP39, qty_out: 8, qty_returned_ok: 7, qty_returned_damaged: 1, damage_notes: "Módulo LED esquina inferior quemado" },
      { id: randomUUID(), show_id: showClosed, equipment_id: ids.pwrcon, qty_out: 8, qty_returned_ok: 7, qty_returned_damaged: 1, damage_notes: "Ficha PowerCON chasis quebrada" },
    ],
    stock_movements: [
      {
        id: randomUUID(), equipment_id: ids.ledP39, show_id: showClosed, movement_type: "EGRESO", quantity: 8,
        notes: 'Egreso a show "Lanzamiento Producto Aura"', created_by: adminId, created_by_name: "Martín Gómez", created_at: hoursFromNow(-240),
      },
      {
        id: randomUUID(), equipment_id: ids.ledP39, show_id: showClosed, movement_type: "INGRESO_OK", quantity: 7,
        notes: "Devolución OK desde Usina del Arte", created_by: adminId, created_by_name: "Martín Gómez", created_at: hoursFromNow(-191),
      },
      {
        id: randomUUID(), equipment_id: ids.ledP39, show_id: showClosed, movement_type: "INGRESO_ROTO", quantity: 1,
        notes: 'Falla reportada en "Lanzamiento Producto Aura": Módulo LED esquina inferior quemado', created_by: adminId, created_by_name: "Martín Gómez", created_at: hoursFromNow(-191),
      },
      {
        id: randomUUID(), equipment_id: ids.pwrcon, show_id: showClosed, movement_type: "INGRESO_ROTO", quantity: 1,
        notes: 'Falla reportada en "Lanzamiento Producto Aura": Ficha PowerCON chasis quebrada', created_by: adminId, created_by_name: "Martín Gómez", created_at: hoursFromNow(-191),
      },
      {
        id: randomUUID(), equipment_id: ids.ledP39, show_id: showLate, movement_type: "EGRESO", quantity: 16,
        notes: 'Egreso a show "Festival Río Electrónico" - Retira: Diego Morales', created_by: adminId, created_by_name: "Martín Gómez", created_at: hoursFromNow(-72),
      },
      {
        id: randomUUID(), equipment_id: ids.novastar, show_id: showLate, movement_type: "EGRESO", quantity: 1,
        notes: 'Egreso a show "Festival Río Electrónico" - Retira: Diego Morales', created_by: adminId, created_by_name: "Martín Gómez", created_at: hoursFromNow(-72),
      },
      {
        id: randomUUID(), equipment_id: ids.wing, show_id: showToday, movement_type: "EGRESO", quantity: 1,
        notes: 'Egreso a show "Convención Anual FinTech" - Retira: Sofía Herrera', created_by: operId, created_by_name: "David Markiewicz", created_at: hoursFromNow(-20),
      },
      {
        id: randomUUID(), equipment_id: ids.topK2, show_id: showToday, movement_type: "EGRESO", quantity: 4,
        notes: 'Egreso a show "Convención Anual FinTech" - Retira: Sofía Herrera', created_by: operId, created_by_name: "David Markiewicz", created_at: hoursFromNow(-20),
      },
      {
        id: randomUUID(), equipment_id: ids.evEtx, show_id: showOkTime, movement_type: "INGRESO_OK", quantity: 2,
        notes: "Devolución parcial desde Estadio Obras Sanitarias", created_by: operId, created_by_name: "David Markiewicz", created_at: hoursFromNow(-2),
      },
    ],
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

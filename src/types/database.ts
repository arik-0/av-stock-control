export type UserRole = "admin" | "operador";

export type EquipmentCategory =
  | "paneles_led"
  | "video"
  | "audio_parlantes"
  | "consolas_potencias"
  | "rigging"
  | "cableado"
  | "flight_cases";

export type TrackingType = "bulk" | "unit";

export type ShowStatus =
  | "en_curso"
  | "devolucion_parcial"
  | "cerrado_ok"
  | "cerrado_faltantes";

export type MovementType =
  | "EGRESO"
  | "INGRESO_OK"
  | "INGRESO_ROTO"
  | "REPARADO"
  | "FALTANTE"
  | "AJUSTE_STOCK";

export type PunctualityStatus = "en_tiempo" | "vence_hoy" | "atrasado" | "cerrado";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  created_at: string;
  last_sign_in_at?: string | null;
}

export interface EquipmentItem {
  id: string;
  name: string;
  category: EquipmentCategory;
  sku_or_code: string;
  batch_code: string | null;
  serial_number: string | null;
  tracking_type: TrackingType;
  qty_total: number;
  qty_available: number;
  qty_out: number;
  qty_damaged: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface KitItem {
  id: string;
  kit_id: string;
  equipment_id: string;
  quantity: number;
  equipment?: EquipmentItem;
}

export interface Kit {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  items: KitItem[];
}

export interface ShowItem {
  id: string;
  show_id: string;
  equipment_id: string;
  qty_out: number;
  qty_returned_ok: number;
  qty_returned_damaged: number;
  damage_notes: string | null;
  equipment?: EquipmentItem;
}

export interface Show {
  id: string;
  remito_number: number;
  event_name: string;
  venue: string;
  responsible_name: string;
  checkout_at: string;
  expected_return_at: string;
  actual_return_at: string | null;
  status: ShowStatus;
  notes: string | null;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  items?: ShowItem[];
}

export interface StockMovement {
  id: string;
  equipment_id: string;
  show_id: string | null;
  movement_type: MovementType;
  quantity: number;
  notes: string | null;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
  equipment_name?: string;
  equipment_sku?: string;
  show_event_name?: string | null;
  show_remito_number?: number | null;
}

export interface EquipmentAllocation {
  show_id: string;
  remito_number: number;
  event_name: string;
  venue: string;
  responsible_name: string;
  expected_return_at: string;
  status: ShowStatus;
  qty_pending: number;
}

export interface EquipmentWithAllocations extends EquipmentItem {
  allocations: EquipmentAllocation[];
  last_damage_note?: string | null;
}

export interface PunctualityInfo {
  status: PunctualityStatus;
  label: string;
  detail: string;
  overdueMs: number;
}

export interface ActionResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export const CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  paneles_led: "Paneles LED",
  video: "Video",
  audio_parlantes: "Audio / Parlantes",
  consolas_potencias: "Consolas / Potencias",
  rigging: "Rigging",
  cableado: "Cableado",
  flight_cases: "Flight Cases",
};

export const CATEGORY_LIST: { value: EquipmentCategory; label: string }[] = [
  { value: "paneles_led", label: "Paneles LED" },
  { value: "video", label: "Video" },
  { value: "audio_parlantes", label: "Audio / Parlantes" },
  { value: "consolas_potencias", label: "Consolas / Potencias" },
  { value: "rigging", label: "Rigging" },
  { value: "cableado", label: "Cableado" },
  { value: "flight_cases", label: "Flight Cases" },
];

export const SHOW_STATUS_LABELS: Record<ShowStatus, string> = {
  en_curso: "En Curso",
  devolucion_parcial: "Devolución Parcial",
  cerrado_ok: "Cerrado OK",
  cerrado_faltantes: "Cerrado con Faltantes",
};

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  EGRESO: "Egreso",
  INGRESO_OK: "Ingreso OK",
  INGRESO_ROTO: "Ingreso Roto",
  REPARADO: "Reparado",
  FALTANTE: "Faltante",
  AJUSTE_STOCK: "Ajuste Stock",
};

export const QUICK_DAMAGE_NOTES = [
  "Módulo LED quemado",
  "Parlante desconado",
  "Ficha PowerCON rota",
  "Golpe en chasis",
  "Falla de fuente",
  "Cable cortado",
  "Rueda de case dañada",
];

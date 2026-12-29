import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRemito(num: number): string {
  return `REM-${String(num).padStart(5, "0")}`;
}

export function buildWhatsAppSummary(params: {
  remitoNumber: number;
  eventName: string;
  venue: string;
  responsibleName: string;
  checkoutAt: string;
  expectedReturnAt: string;
  items: { name: string; sku: string; qty: number }[];
  notes?: string | null;
}): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const lines = [
    `*MARTI GRUPO S.R.L — REMITO ${formatRemito(params.remitoNumber)}*`,
    `Show: ${params.eventName}`,
    `Venue: ${params.venue}`,
    `Retira: ${params.responsibleName}`,
    `Egreso: ${fmt(params.checkoutAt)}`,
    `Est. Ingreso: ${fmt(params.expectedReturnAt)}`,
    "",
    "*Equipos egresados:*",
    ...params.items.map((item) => `• ${item.qty}x ${item.name} (${item.sku})`),
  ];

  if (params.notes?.trim()) {
    lines.push("", `Notas: ${params.notes.trim()}`);
  }

  return lines.join("\n");
}

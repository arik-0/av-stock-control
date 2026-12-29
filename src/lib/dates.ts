import type { PunctualityInfo, ShowStatus } from "@/types/database";

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(1, Math.floor(ms / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

export function getPunctualityInfo(
  expectedReturnAt: string,
  status: ShowStatus,
  nowInput?: Date
): PunctualityInfo {
  if (status === "cerrado_ok" || status === "cerrado_faltantes") {
    return {
      status: "cerrado",
      label: status === "cerrado_ok" ? "Cerrado OK" : "Con Faltantes",
      detail: "",
      overdueMs: 0,
    };
  }

  const now = nowInput ?? new Date();
  const expected = new Date(expectedReturnAt);
  const diffMs = now.getTime() - expected.getTime();

  if (diffMs > 0) {
    const dur = formatDuration(diffMs);
    return {
      status: "atrasado",
      label: "Atrasado",
      detail: `Atrasado ${dur}`,
      overdueMs: diffMs,
    };
  }

  if (sameLocalDay(now, expected)) {
    const remaining = formatDuration(Math.abs(diffMs));
    return {
      status: "vence_hoy",
      label: "Vence Hoy",
      detail: `En ${remaining}`,
      overdueMs: 0,
    };
  }

  const remaining = formatDuration(Math.abs(diffMs));
  return {
    status: "en_tiempo",
    label: "En Tiempo",
    detail: `Faltan ${remaining}`,
    overdueMs: 0,
  };
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function parseLocalDateTimeInput(value: string): string {
  const d = new Date(value);
  return d.toISOString();
}

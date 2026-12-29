"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  History,
  Loader2,
  Search,
  Wrench,
} from "lucide-react";
import { resolveRepairAction } from "@/actions/stock-actions";
import { formatDateTime } from "@/lib/dates";
import { formatRemito } from "@/lib/utils";
import {
  CATEGORY_LABELS,
  MOVEMENT_TYPE_LABELS,
  type EquipmentWithAllocations,
  type MovementType,
  type StockMovement,
} from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";

function movementVariant(type: MovementType) {
  switch (type) {
    case "EGRESO":
      return "info";
    case "INGRESO_OK":
    case "REPARADO":
      return "success";
    case "INGRESO_ROTO":
    case "FALTANTE":
      return "danger";
    case "AJUSTE_STOCK":
      return "purple";
  }
}

export function WorkshopClient({
  damagedItems,
  movements,
}: {
  damagedItems: EquipmentWithAllocations[];
  movements: StockMovement[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"taller" | "historial">("taller");

  // Estado reparación por equipo
  const [repairQty, setRepairQty] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const eq of damagedItems) map[eq.id] = 1;
    return map;
  });
  const [repairNotes, setRepairNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Filtros historial
  const [search, setSearch] = useState("");
  const [userFilter, setUserFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const uniqueUsers = useMemo(() => {
    const set = new Set<string>();
    for (const m of movements) set.add(m.created_by_name);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [movements]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toMs = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : null;

    return movements.filter((m) => {
      if (userFilter !== "all" && m.created_by_name !== userFilter) return false;
      if (typeFilter !== "all" && m.movement_type !== typeFilter) return false;
      const ms = new Date(m.created_at).getTime();
      if (fromMs !== null && ms < fromMs) return false;
      if (toMs !== null && ms > toMs) return false;
      if (!q) return true;
      return (
        (m.equipment_name ?? "").toLowerCase().includes(q) ||
        (m.equipment_sku ?? "").toLowerCase().includes(q) ||
        (m.notes ?? "").toLowerCase().includes(q) ||
        m.created_by_name.toLowerCase().includes(q)
      );
    });
  }, [movements, search, userFilter, typeFilter, dateFrom, dateTo]);

  async function handleResolve(eq: EquipmentWithAllocations) {
    setFeedback(null);
    const qty = Math.min(eq.qty_damaged, Math.max(1, repairQty[eq.id] ?? 1));
    setBusyId(eq.id);
    const res = await resolveRepairAction({
      equipment_id: eq.id,
      quantity: qty,
      notes: repairNotes[eq.id] || "Reparado y reincorporado a depósito",
    });
    setBusyId(null);

    if (!res.ok) {
      setFeedback({ type: "err", text: res.error ?? "No se pudo registrar la reparación." });
      return;
    }

    setFeedback({
      type: "ok",
      text: `${qty} u. de "${eq.name}" marcadas como reparadas y devueltas a depósito.`,
    });
    setRepairNotes((prev) => ({ ...prev, [eq.id]: "" }));
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Taller e Historial de Movimientos
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Equipos bloqueados por falla y log cronológico auditable de cada operación.
          </p>
        </div>

        <div className="flex rounded-md border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setTab("taller")}
            className={`flex items-center gap-2 rounded px-4 py-2 text-sm font-semibold transition-colors ${
              tab === "taller"
                ? "bg-zinc-800 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Wrench className="h-4 w-4 text-red-400" />
            Taller ({damagedItems.reduce((s, e) => s + e.qty_damaged, 0)})
          </button>
          <button
            type="button"
            onClick={() => setTab("historial")}
            className={`flex items-center gap-2 rounded px-4 py-2 text-sm font-semibold transition-colors ${
              tab === "historial"
                ? "bg-zinc-800 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <History className="h-4 w-4 text-primary" />
            Historial ({movements.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
              : "border-red-500/45 bg-red-500/15 text-red-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === "taller" ? (
        <div className="space-y-3">
          {damagedItems.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
                <CheckCircle2 className="h-10 w-10 text-emerald-400" />
                <p className="text-base font-semibold">Taller vacío</p>
                <p className="text-sm text-muted-foreground">
                  No hay equipos rotos ni bloqueados por reparación.
                </p>
              </CardContent>
            </Card>
          ) : (
            damagedItems.map((eq) => (
              <Card key={eq.id} className="border-l-4 border-l-red-500">
                <CardContent className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="danger" className="font-mono font-bold">
                        {eq.qty_damaged} u. en taller
                      </Badge>
                      <span className="font-mono text-xs text-muted-foreground">
                        {eq.sku_or_code}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {CATEGORY_LABELS[eq.category]}
                      </Badge>
                    </div>
                    <h3 className="text-lg font-bold text-foreground">{eq.name}</h3>
                    {eq.last_damage_note && (
                      <p className="text-xs text-red-200/90">
                        Última falla: {eq.last_damage_note}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end lg:w-[460px] shrink-0">
                    <div className="space-y-1 w-24 shrink-0">
                      <Label>Cant.</Label>
                      <Input
                        type="number"
                        min={1}
                        max={eq.qty_damaged}
                        value={repairQty[eq.id] ?? 1}
                        onChange={(e) =>
                          setRepairQty((prev) => ({
                            ...prev,
                            [eq.id]: Math.min(eq.qty_damaged, Math.max(1, Number(e.target.value))),
                          }))
                        }
                        className="font-mono text-center"
                      />
                    </div>
                    <div className="space-y-1 flex-1">
                      <Label>Nota reparación (opc.)</Label>
                      <Input
                        value={repairNotes[eq.id] ?? ""}
                        onChange={(e) =>
                          setRepairNotes((prev) => ({ ...prev, [eq.id]: e.target.value }))
                        }
                      />
                    </div>
                    <Button
                      type="button"
                      size="touch"
                      disabled={busyId === eq.id}
                      onClick={() => handleResolve(eq)}
                      className="shrink-0"
                    >
                      {busyId === eq.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Marcar reparado
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
              <div className="space-y-1 md:col-span-4">
                <Label>Buscar</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label>Tipo</Label>
                <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="all">Todos</option>
                  <option value="EGRESO">Egreso</option>
                  <option value="INGRESO_OK">Ingreso OK</option>
                  <option value="INGRESO_ROTO">Ingreso Roto</option>
                  <option value="REPARADO">Reparado</option>
                  <option value="FALTANTE">Faltante</option>
                  <option value="AJUSTE_STOCK">Ajuste Stock</option>
                </Select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label>Usuario</Label>
                <Select value={userFilter} onChange={(e) => setUserFilter(e.target.value)}>
                  <option value="all">Todos</option>
                  {uniqueUsers.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label>Desde</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label>Hasta</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">
                {filteredMovements.length} movimientos registrados
              </CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-y border-border bg-zinc-950 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Fecha</th>
                    <th className="px-4 py-3 font-semibold">Tipo</th>
                    <th className="px-4 py-3 font-semibold">Equipo</th>
                    <th className="px-4 py-3 text-center font-semibold">Cant.</th>
                    <th className="px-4 py-3 font-semibold">Usuario</th>
                    <th className="px-4 py-3 font-semibold">Detalle / Remito</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {filteredMovements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                        No hay movimientos registrados.
                      </td>
                    </tr>
                  ) : (
                  filteredMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-accent/35">
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(m.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={movementVariant(m.movement_type)}>
                          {MOVEMENT_TYPE_LABELS[m.movement_type]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">{m.equipment_name}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {m.equipment_sku}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-bold">{m.quantity}</td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-medium text-foreground">{m.created_by_name}</span>
                        {!m.created_by && (
                          <span className="ml-1 text-[10px] text-muted-foreground">(baja)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {m.show_remito_number && (
                          <span className="mr-2 font-mono text-orange-300">
                            {formatRemito(m.show_remito_number)}
                          </span>
                        )}
                        {m.notes ?? "—"}
                      </td>
                    </tr>
                  ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

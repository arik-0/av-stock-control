"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  Boxes,
  CheckCircle2,
  Layers,
  Loader2,
  PackagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import {
  createEquipmentAction,
  createKitAction,
  deleteEquipmentAction,
  deleteKitAction,
  restoreEquipmentAction,
  updateEquipmentAction,
  updateKitAction,
} from "@/actions/inventory-actions";
import {
  CATEGORY_LABELS,
  CATEGORY_LIST,
  type EquipmentCategory,
  type EquipmentWithAllocations,
  type Kit,
  type TrackingType,
  type UserRole,
} from "@/types/database";
import { formatDateTime } from "@/lib/dates";
import { formatRemito } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PunctualityBadge } from "@/components/layout/punctuality-badge";

const EMPTY_EQ_FORM = {
  name: "",
  category: "paneles_led" as EquipmentCategory,
  sku_or_code: "",
  batch_code: "",
  serial_number: "",
  tracking_type: "bulk" as TrackingType,
  qty_total: 1,
  notes: "",
};

export function InventoryClient({
  initialItems,
  initialKits,
  userRole,
}: {
  initialItems: EquipmentWithAllocations[];
  initialKits: Kit[];
  userRole: UserRole;
}) {
  const router = useRouter();
  const isAdmin = userRole === "admin";

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [selectedItem, setSelectedItem] = useState<EquipmentWithAllocations | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Modal Nuevo / Editar Equipo (admin)
  const [eqOpen, setEqOpen] = useState(false);
  const [editingEq, setEditingEq] = useState<EquipmentWithAllocations | null>(null);
  const [eqSubmitting, setEqSubmitting] = useState(false);
  const [eqError, setEqError] = useState<string | null>(null);
  const [eqForm, setEqForm] = useState(EMPTY_EQ_FORM);

  // Modal Confirmar Baja / Archivado Equipo (admin)
  const [deleteEqTarget, setDeleteEqTarget] = useState<EquipmentWithAllocations | null>(null);
  const [deleteEqBusy, setDeleteEqBusy] = useState(false);
  const [deleteEqError, setDeleteEqError] = useState<string | null>(null);

  // Reactivar Equipo
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Modal Nuevo / Editar Kit (admin)
  const activeItems = useMemo(
    () => initialItems.filter((i) => i.is_active),
    [initialItems]
  );
  const archivedCount = initialItems.length - activeItems.length;

  const [kitOpen, setKitOpen] = useState(false);
  const [editingKit, setEditingKit] = useState<Kit | null>(null);
  const [kitSubmitting, setKitSubmitting] = useState(false);
  const [kitError, setKitError] = useState<string | null>(null);
  const [kitName, setKitName] = useState("");
  const [kitDesc, setKitDesc] = useState("");
  const [kitDraftItems, setKitDraftItems] = useState<{ equipment_id: string; quantity: number }[]>(
    []
  );
  const [kitPickId, setKitPickId] = useState(activeItems[0]?.id ?? "");

  // Modal Eliminar Kit (admin)
  const [deleteKitTarget, setDeleteKitTarget] = useState<Kit | null>(null);
  const [deleteKitBusy, setDeleteKitBusy] = useState(false);
  const [deleteKitError, setDeleteKitError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialItems.filter((item) => {
      if (!isAdmin && !item.is_active) return false;
      if (isAdmin && !showArchived && !item.is_active) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku_or_code.toLowerCase().includes(q) ||
        (item.batch_code ?? "").toLowerCase().includes(q) ||
        (item.serial_number ?? "").toLowerCase().includes(q)
      );
    });
  }, [initialItems, search, categoryFilter, isAdmin, showArchived]);

  // KPIs contabilizan equipos activos
  const totals = useMemo(() => {
    return activeItems.reduce(
      (acc, i) => ({
        total: acc.total + i.qty_total,
        avail: acc.avail + i.qty_available,
        out: acc.out + i.qty_out,
        dmg: acc.dmg + i.qty_damaged,
      }),
      { total: 0, avail: 0, out: 0, dmg: 0 }
    );
  }, [activeItems]);

  const committedForEdit = editingEq ? editingEq.qty_out + editingEq.qty_damaged : 0;
  const previewAvailable = editingEq
    ? (eqForm.tracking_type === "unit" ? Math.min(1, eqForm.qty_total) : eqForm.qty_total) -
      committedForEdit
    : 0;

  function openCreateEquipment() {
    setEditingEq(null);
    setEqError(null);
    setEqForm(EMPTY_EQ_FORM);
    setEqOpen(true);
  }

  function openEditEquipment(item: EquipmentWithAllocations) {
    setEditingEq(item);
    setEqError(null);
    setEqForm({
      name: item.name,
      category: item.category,
      sku_or_code: item.sku_or_code,
      batch_code: item.batch_code ?? "",
      serial_number: item.serial_number ?? "",
      tracking_type: item.tracking_type,
      qty_total: item.qty_total,
      notes: item.notes ?? "",
    });
    setEqOpen(true);
  }

  async function handleSaveEquipment(e: React.FormEvent) {
    e.preventDefault();
    setEqError(null);
    setFeedback(null);

    if (editingEq) {
      const nextTotal =
        eqForm.tracking_type === "unit" ? Math.min(1, eqForm.qty_total) : eqForm.qty_total;
      if (nextTotal < committedForEdit) {
        setEqError(
          `La cantidad total (${nextTotal}) no puede ser menor a las unidades comprometidas (En Show: ${editingEq.qty_out}, En Taller: ${editingEq.qty_damaged}).`
        );
        return;
      }

      setEqSubmitting(true);
      const res = await updateEquipmentAction({
        id: editingEq.id,
        ...eqForm,
        qty_total: nextTotal,
        is_active: editingEq.is_active,
      });
      setEqSubmitting(false);

      if (!res.ok) {
        setEqError(res.error ?? "No se pudo actualizar el equipo.");
        return;
      }

      setEqOpen(false);
      setEditingEq(null);
      setFeedback({ type: "ok", text: `Equipo "${eqForm.name}" actualizado correctamente.` });
      router.refresh();
      return;
    }

    setEqSubmitting(true);
    const res = await createEquipmentAction(eqForm);
    setEqSubmitting(false);
    if (!res.ok) {
      setEqError(res.error ?? "No se pudo crear el equipo.");
      return;
    }
    setEqOpen(false);
    setEqForm(EMPTY_EQ_FORM);
    setFeedback({ type: "ok", text: `Equipo "${eqForm.name}" agregado al inventario.` });
    router.refresh();
  }

  async function handleConfirmDeleteEquipment() {
    if (!deleteEqTarget) return;
    setDeleteEqError(null);
    setFeedback(null);
    setDeleteEqBusy(true);
    const res = await deleteEquipmentAction(deleteEqTarget.id);
    setDeleteEqBusy(false);

    if (!res.ok) {
      setDeleteEqError(res.error ?? "No se pudo dar de baja el equipo.");
      return;
    }

    const name = deleteEqTarget.name;
    setDeleteEqTarget(null);
    setFeedback({
      type: "ok",
      text:
        res.data?.mode === "archived"
          ? `Equipo "${name}" archivado. Su historial de movimientos y shows se conserva intacto.`
          : `Equipo "${name}" eliminado definitivamente (no registraba historial).`,
    });
    router.refresh();
  }

  async function handleRestoreEquipment(item: EquipmentWithAllocations) {
    setFeedback(null);
    setRestoringId(item.id);
    const res = await restoreEquipmentAction(item.id);
    setRestoringId(null);

    if (!res.ok) {
      setFeedback({ type: "err", text: res.error ?? "No se pudo reactivar el equipo." });
      return;
    }

    setFeedback({ type: "ok", text: `Equipo "${item.name}" reactivado en el inventario.` });
    router.refresh();
  }

  function openCreateKit() {
    setEditingKit(null);
    setKitError(null);
    setKitName("");
    setKitDesc("");
    setKitDraftItems([]);
    setKitPickId(activeItems[0]?.id ?? "");
    setKitOpen(true);
  }

  function openEditKit(kit: Kit) {
    setEditingKit(kit);
    setKitError(null);
    setKitName(kit.name);
    setKitDesc(kit.description ?? "");
    setKitDraftItems(
      kit.items.map((ki) => ({ equipment_id: ki.equipment_id, quantity: ki.quantity }))
    );
    setKitPickId(activeItems[0]?.id ?? "");
    setKitOpen(true);
  }

  async function handleSaveKit(e: React.FormEvent) {
    e.preventDefault();
    setKitError(null);
    setFeedback(null);
    if (!kitDraftItems.length) {
      setKitError("Agregá al menos un equipo al kit.");
      return;
    }

    setKitSubmitting(true);
    const res = editingKit
      ? await updateKitAction({
          id: editingKit.id,
          name: kitName,
          description: kitDesc,
          items: kitDraftItems,
        })
      : await createKitAction({
          name: kitName,
          description: kitDesc,
          items: kitDraftItems,
        });
    setKitSubmitting(false);

    if (!res.ok) {
      setKitError(res.error ?? "No se pudo guardar el kit.");
      return;
    }

    setKitOpen(false);
    setFeedback({
      type: "ok",
      text: editingKit
        ? `Kit "${kitName}" actualizado correctamente.`
        : `Kit "${kitName}" creado correctamente.`,
    });
    setEditingKit(null);
    setKitName("");
    setKitDesc("");
    setKitDraftItems([]);
    router.refresh();
  }

  async function handleConfirmDeleteKit() {
    if (!deleteKitTarget) return;
    setDeleteKitError(null);
    setFeedback(null);
    setDeleteKitBusy(true);
    const res = await deleteKitAction(deleteKitTarget.id);
    setDeleteKitBusy(false);

    if (!res.ok) {
      setDeleteKitError(res.error ?? "No se pudo eliminar el kit.");
      return;
    }

    const name = deleteKitTarget.name;
    setDeleteKitTarget(null);
    setFeedback({ type: "ok", text: `Kit "${name}" eliminado correctamente.` });
    router.refresh();
  }

  function addEquipmentToKitDraft() {
    if (!kitPickId) return;
    setKitDraftItems((prev) => {
      const idx = prev.findIndex((x) => x.equipment_id === kitPickId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { equipment_id: kitPickId, quantity: 1 }];
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Inventario</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeItems.length} ítems activos
            {isAdmin && archivedCount > 0 ? ` · ${archivedCount} archivado(s)` : ""} · Tocá{" "}
            <span className="font-semibold text-primary">En Evento</span> para ver en qué evento
            está cada equipo.
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={openCreateKit}
              disabled={activeItems.length === 0}
              title={activeItems.length === 0 ? "Primero cargá al menos un equipo" : undefined}
            >
              <Layers className="h-4 w-4" />
              + Nuevo Kit
            </Button>
            <Button onClick={openCreateEquipment}>
              <PackagePlus className="h-4 w-4" />
              + Nuevo Equipo
            </Button>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
              : "border-red-500/45 bg-red-500/15 text-red-200"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Resumen de contadores (activos) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{totals.total}</p>
          </CardContent>
        </Card>
        <Card className="border-l-2 border-l-white">
          <CardContent className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              En Depósito
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-white">{totals.avail}</p>
          </CardContent>
        </Card>
        <Card className="border-l-2 border-l-primary">
          <CardContent className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">En Evento</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-primary">{totals.out}</p>
          </CardContent>
        </Card>
        <Card className="border-l-2 border-l-red-500">
          <CardContent className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              En Taller
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-400">{totals.dmg}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Buscar equipo"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="sm:w-56"
        >
          <option value="all">Todas las categorías</option>
          {CATEGORY_LIST.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.label}
            </option>
          ))}
        </Select>
        {isAdmin && (
          <Button
            type="button"
            variant={showArchived ? "warning" : "outline"}
            onClick={() => setShowArchived((v) => !v)}
            className="h-11 shrink-0"
          >
            <Archive className="h-4 w-4" />
            Mostrar archivados ({archivedCount})
          </Button>
        )}
      </div>

      {/* Tabla Desktop */}
      <Card className="hidden md:block overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-zinc-950 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Equipo / Identificación</th>
                <th className="px-4 py-3 font-semibold">Categoría</th>
                <th className="px-4 py-3 text-center font-semibold">Total</th>
                <th className="px-4 py-3 text-center font-semibold text-white">
                  En Depósito
                </th>
                <th className="px-4 py-3 text-center font-semibold text-primary">En Evento</th>
                <th className="px-4 py-3 text-center font-semibold text-red-400">En Taller</th>
                {isAdmin && <th className="px-4 py-3 text-right font-semibold">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 6}
                    className="px-4 py-10 text-center text-muted-foreground"
                  >
                    No se encontraron equipos con ese filtro.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-accent/40 ${
                      !item.is_active ? "opacity-65 bg-zinc-950/50" : ""
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-foreground">{item.name}</p>
                        {!item.is_active && (
                          <Badge variant="warning" className="py-0 text-[10px]">
                            <Archive className="h-3 w-3" />
                            Archivado
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-mono text-muted-foreground">{item.sku_or_code}</span>
                        <Badge variant="outline" className="py-0 text-[10px]">
                          {item.tracking_type === "unit" ? "Unidad / Serie" : "Lote"}
                        </Badge>
                        {item.batch_code && (
                          <Badge variant="purple" className="py-0 text-[10px] font-mono">
                            {item.batch_code}
                          </Badge>
                        )}
                        {item.serial_number && (
                          <span className="font-mono text-[11px] text-slate-400">
                            S/N: {item.serial_number}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {CATEGORY_LABELS[item.category]}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-base font-bold tabular-nums">
                      {item.qty_total}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge
                        variant={item.qty_available > 0 ? "success" : "outline"}
                        className="font-mono text-sm px-3"
                      >
                        {item.qty_available}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {item.qty_out > 0 ? (
                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          className="inline-flex items-center gap-1 rounded border border-primary/50 bg-primary/15 px-3 py-0.5 font-mono text-sm font-bold text-primary transition-colors hover:bg-primary/25"
                        >
                          {item.qty_out}
                        </button>
                      ) : (
                        <span className="font-mono text-sm text-muted-foreground">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {item.qty_damaged > 0 ? (
                        <Link
                          href="/taller"
                          title={item.last_damage_note ?? "Ver en taller"}
                          className="inline-flex items-center gap-1 rounded-full border border-red-500/50 bg-red-500/20 px-3 py-0.5 font-mono text-sm font-bold text-red-200 hover:bg-red-500/35"
                        >
                          <Wrench className="h-3 w-3" />
                          {item.qty_damaged}
                        </Link>
                      ) : (
                        <span className="font-mono text-sm text-muted-foreground">0</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditEquipment(item)}
                            title="Editar equipo"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Editar
                          </Button>
                          {item.is_active ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={item.qty_out > 0}
                              title={
                                item.qty_out > 0
                                  ? "No se puede dar de baja con unidades En Show"
                                  : "Dar de baja equipo"
                              }
                              onClick={() => {
                                setDeleteEqError(null);
                                setDeleteEqTarget(item);
                              }}
                              className="border-red-500/40 text-red-300 hover:bg-red-500/15 hover:text-red-200 disabled:border-border disabled:text-muted-foreground"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Baja
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={restoringId === item.id}
                              onClick={() => handleRestoreEquipment(item)}
                              className="border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15"
                            >
                              {restoringId === item.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" />
                              )}
                              Reactivar
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Tarjetas Mobile */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              {initialItems.length === 0
                ? "Aún no hay equipos cargados en el inventario."
                : "No se encontraron equipos con ese filtro."}
            </CardContent>
          </Card>
        ) : (
          filtered.map((item) => (
          <Card key={item.id} className={!item.is_active ? "opacity-75 border-amber-500/35" : ""}>
            <CardContent className="p-4 space-y-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="font-semibold text-foreground">{item.name}</p>
                    {!item.is_active && (
                      <Badge variant="warning" className="py-0 text-[10px]">
                        <Archive className="h-3 w-3" />
                        Archivado
                      </Badge>
                    )}
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {CATEGORY_LABELS[item.category]}
                  </Badge>
                </div>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                  {item.sku_or_code}
                  {item.batch_code ? ` · ${item.batch_code}` : ""}
                  {item.serial_number ? ` · S/N ${item.serial_number}` : ""}
                </p>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded bg-zinc-950 py-2">
                  <p className="text-[10px] text-muted-foreground">Total</p>
                  <p className="font-mono text-base font-bold">{item.qty_total}</p>
                </div>
                <div className="rounded-lg bg-emerald-500/10 py-2">
                  <p className="text-[10px] text-emerald-300">Depósito</p>
                  <p className="font-mono text-base font-bold text-emerald-300">
                    {item.qty_available}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={item.qty_out === 0}
                  onClick={() => item.qty_out > 0 && setSelectedItem(item)}
                  className={`rounded py-2 ${
                    item.qty_out > 0
                      ? "bg-primary/15 ring-1 ring-primary/40"
                      : "bg-black"
                  }`}
                >
                  <p className="text-[10px] text-primary">En Evento</p>
                  <p className="font-mono text-base font-bold text-primary">{item.qty_out}</p>
                </button>
                <div
                  className={`rounded py-2 ${
                    item.qty_damaged > 0 ? "bg-red-500/15" : "bg-zinc-950"
                  }`}
                >
                  <p className="text-[10px] text-red-300">Taller</p>
                  <p className="font-mono text-base font-bold text-red-300">{item.qty_damaged}</p>
                </div>
              </div>
              {isAdmin && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openEditEquipment(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </Button>
                  {item.is_active ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={item.qty_out > 0}
                      onClick={() => {
                        setDeleteEqError(null);
                        setDeleteEqTarget(item);
                      }}
                      className="border-red-500/40 text-red-300 hover:bg-red-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {item.qty_out > 0 ? "En Show" : "Dar de baja"}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={restoringId === item.id}
                      onClick={() => handleRestoreEquipment(item)}
                      className="border-emerald-500/40 text-emerald-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reactivar
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ))
        )}
      </div>

      {/* Kits Prearmados */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Boxes className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold tracking-tight">
            Kits prearmados ({initialKits.length})
          </h2>
        </div>
        {initialKits.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Aún no hay kits prearmados.
            </CardContent>
          </Card>
        ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {initialKits.map((kit) => (
            <Card key={kit.id}>
              <CardContent className="flex h-full flex-col justify-between gap-3 p-4">
                <div className="space-y-2.5">
                  <p className="font-bold text-foreground">{kit.name}</p>
                  {kit.description && (
                    <p className="text-xs text-muted-foreground">{kit.description}</p>
                  )}
                  <ul className="space-y-1 border-t border-border/60 pt-2 text-xs">
                    {kit.items.map((ki) => (
                      <li key={ki.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-foreground/90">
                          {ki.equipment?.name ?? "Equipo"}
                        </span>
                        <span className="font-mono font-semibold text-emerald-300 shrink-0">
                          x{ki.quantity}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {isAdmin && (
                  <div className="flex gap-2 border-t border-border/60 pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => openEditKit(kit)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setDeleteKitError(null);
                        setDeleteKitTarget(kit);
                      }}
                      className="border-red-500/40 text-red-300 hover:bg-red-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
        )}
      </div>

      {/* Modal: Detalle En Show */}
      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem ? `${selectedItem.name}` : ""}
        description={
          selectedItem
            ? `Distribución actual en calle (${selectedItem.qty_out} u. en show)`
            : undefined
        }
      >
        {selectedItem && (
          <div className="space-y-3">
            {selectedItem.allocations.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No hay shows activos con este equipamiento.
              </p>
            ) : (
              selectedItem.allocations.map((alloc) => (
                <div
                  key={alloc.show_id}
                  className="rounded-md border border-border bg-zinc-950 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {formatRemito(alloc.remito_number)}
                    </span>
                    <PunctualityBadge
                      expectedReturnAt={alloc.expected_return_at}
                      status={alloc.status}
                    />
                  </div>
                  <p className="font-bold text-foreground">{alloc.event_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {alloc.venue} · Retira: {alloc.responsible_name}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                    <span className="text-xs text-muted-foreground">
                      Est. ingreso:{" "}
                      <span className="font-mono font-semibold text-foreground">
                        {formatDateTime(alloc.expected_return_at)}
                      </span>
                    </span>
                    <Badge variant="info" className="font-mono">
                      {alloc.qty_pending} u. afuera
                    </Badge>
                  </div>
                  <div className="pt-1">
                    <Link href={`/shows/${alloc.show_id}`}>
                      <Button variant="outline" size="sm" className="w-full">
                        Abrir show / remito
                      </Button>
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>

      {/* Modal: Nuevo / Editar Equipo (Admin) */}
      <Modal
        open={eqOpen}
        onClose={() => {
          setEqOpen(false);
          setEditingEq(null);
        }}
        title={editingEq ? "Editar equipo" : "Agregar nuevo equipo"}
        description={
          editingEq
            ? "Modificá los datos del equipo o ajustá el stock total respetando las unidades comprometidas."
            : "Registrá un lote por cantidad o una unidad identificada por serie."
        }
      >
        <form onSubmit={handleSaveEquipment} className="space-y-4">
          {editingEq && (
            <div className="rounded-md border border-border bg-zinc-950 p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  Comprometido ahora:{" "}
                  <strong className="text-primary">En Evento: {editingEq.qty_out}</strong> ·{" "}
                  <strong className="text-red-300">En Taller: {editingEq.qty_damaged}</strong>
                </span>
                <Badge variant="outline" className="font-mono">
                  Mínimo total: {committedForEdit} u.
                </Badge>
              </div>
              <p className="text-muted-foreground">
                Nuevo <strong className="text-emerald-300">En Depósito</strong>:{" "}
                <span
                  className={`font-mono font-bold ${
                    previewAvailable < 0 ? "text-red-400" : "text-emerald-300"
                  }`}
                >
                  {previewAvailable} u.
                </span>
                {eqForm.qty_total !== editingEq.qty_total && previewAvailable >= 0 && (
                  <span className="ml-2 text-[11px] text-orange-300">
                    (Se registrará movimiento AJUSTE_STOCK)
                  </span>
                )}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="eq-name">Nombre del equipo</Label>
            <Input
              id="eq-name"
              value={eqForm.name}
              onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="eq-cat">Categoría</Label>
              <Select
                id="eq-cat"
                value={eqForm.category}
                onChange={(e) =>
                  setEqForm({ ...eqForm, category: e.target.value as EquipmentCategory })
                }
              >
                {CATEGORY_LIST.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eq-sku">SKU / Código interno</Label>
              <Input
                id="eq-sku"
                value={eqForm.sku_or_code}
                onChange={(e) => setEqForm({ ...eqForm, sku_or_code: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="eq-track">Tipo de control</Label>
              <Select
                id="eq-track"
                value={eqForm.tracking_type}
                onChange={(e) => {
                  const t = e.target.value as TrackingType;
                  setEqForm({
                    ...eqForm,
                    tracking_type: t,
                    qty_total: t === "unit" ? 1 : Math.max(committedForEdit || 1, eqForm.qty_total),
                  });
                }}
              >
                <option value="bulk">Por cantidad / lote</option>
                <option value="unit">Unidad identificada (serie)</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eq-qty">Cantidad total</Label>
              <Input
                id="eq-qty"
                type="number"
                min={editingEq ? committedForEdit : 1}
                disabled={eqForm.tracking_type === "unit"}
                value={eqForm.tracking_type === "unit" ? 1 : eqForm.qty_total}
                onChange={(e) => setEqForm({ ...eqForm, qty_total: Number(e.target.value) })}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="eq-batch">Batch / Calibración (opc.)</Label>
              <Input
                id="eq-batch"
                value={eqForm.batch_code}
                onChange={(e) => setEqForm({ ...eqForm, batch_code: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eq-serial">Número de serie (opc.)</Label>
              <Input
                id="eq-serial"
                value={eqForm.serial_number}
                onChange={(e) => setEqForm({ ...eqForm, serial_number: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="eq-notes">Notas</Label>
            <Textarea
              id="eq-notes"
              value={eqForm.notes}
              onChange={(e) => setEqForm({ ...eqForm, notes: e.target.value })}
            />
          </div>

          {eqError && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-sm text-red-200">
              {eqError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEqOpen(false);
                setEditingEq(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={eqSubmitting || (Boolean(editingEq) && previewAvailable < 0)}
            >
              {eqSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingEq ? "Guardar cambios" : "Guardar equipo"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Confirmar Baja / Archivado de Equipo */}
      <Modal
        open={Boolean(deleteEqTarget)}
        onClose={() => setDeleteEqTarget(null)}
        title="Confirmar baja de equipo"
      >
        {deleteEqTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-md border border-red-500/40 bg-red-950/20 p-4 text-sm text-red-200">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Vas a dar de baja &ldquo;{deleteEqTarget.name}&rdquo; ({deleteEqTarget.sku_or_code}).
                </p>
                <p className="text-xs text-red-200/85">
                  Si el equipo ya tiene historial en shows o movimientos, se{" "}
                  <strong>archivará</strong> (oculto para nuevos egresos y quitado de kits)
                  conservando intacta toda la auditoría. Si nunca tuvo movimientos, se{" "}
                  <strong>eliminará definitivamente</strong>.
                </p>
              </div>
            </div>

            {deleteEqError && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-sm text-red-200">
                {deleteEqError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeleteEqTarget(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleteEqBusy}
                onClick={handleConfirmDeleteEquipment}
              >
                {deleteEqBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirmar baja
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Nuevo / Editar Kit (Admin) */}
      <Modal
        open={kitOpen}
        onClose={() => {
          setKitOpen(false);
          setEditingKit(null);
        }}
        title={editingKit ? "Editar kit prearmado" : "Crear kit prearmado"}
        description="Agrupá equipos activos frecuentes para cargarlos en un solo toque durante el egreso."
      >
        <form onSubmit={handleSaveKit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="kit-name">Nombre del kit</Label>
            <Input
              id="kit-name"
              value={kitName}
              onChange={(e) => setKitName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="kit-desc">Descripción</Label>
            <Textarea
              id="kit-desc"
              value={kitDesc}
              onChange={(e) => setKitDesc(e.target.value)}
            />
          </div>

          <div className="space-y-2 rounded-md border border-border bg-zinc-950 p-3">
            <Label>Agregar equipos al kit</Label>
            <div className="flex gap-2">
              <Select
                value={kitPickId}
                onChange={(e) => setKitPickId(e.target.value)}
                className="flex-1"
              >
                {activeItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.sku_or_code})
                  </option>
                ))}
              </Select>
              <Button type="button" variant="secondary" onClick={addEquipmentToKitDraft}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            {kitDraftItems.length > 0 && (
              <div className="space-y-2 pt-2">
                {kitDraftItems.map((row) => {
                  const eq = initialItems.find((i) => i.id === row.equipment_id);
                  return (
                    <div
                      key={row.equipment_id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium">{eq?.name ?? "Equipo"}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <Input
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={(e) =>
                            setKitDraftItems((prev) =>
                              prev.map((x) =>
                                x.equipment_id === row.equipment_id
                                  ? { ...x, quantity: Math.max(1, Number(e.target.value)) }
                                  : x
                              )
                            )
                          }
                          className="h-8 w-16 text-center font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setKitDraftItems((prev) =>
                              prev.filter((x) => x.equipment_id !== row.equipment_id)
                            )
                          }
                          className="text-red-400 hover:text-red-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {kitError && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-sm text-red-200">
              {kitError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setKitOpen(false);
                setEditingKit(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={kitSubmitting}>
              {kitSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingKit ? "Guardar cambios" : "Crear kit"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Confirmar Eliminación de Kit */}
      <Modal
        open={Boolean(deleteKitTarget)}
        onClose={() => setDeleteKitTarget(null)}
        title="Eliminar kit prearmado"
      >
        {deleteKitTarget && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              ¿Confirmás eliminar el kit <strong className="text-foreground">{deleteKitTarget.name}</strong>? Los equipos que lo integran seguirán intactos en el inventario.
            </p>
            {deleteKitError && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-sm text-red-200">
                {deleteKitError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeleteKitTarget(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleteKitBusy}
                onClick={handleConfirmDeleteKit}
              >
                {deleteKitBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Eliminar kit
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

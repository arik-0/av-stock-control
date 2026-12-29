"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpFromLine,
  Camera,
  CheckCircle2,
  Layers,
  Loader2,
  Minus,
  Plus,
  ScanLine,
  Search,
  Trash2,
} from "lucide-react";
import { processCheckoutAction } from "@/actions/stock-actions";
import { toLocalDateTimeInput } from "@/lib/dates";
import {
  CATEGORY_LABELS,
  CATEGORY_LIST,
  type EquipmentItem,
  type Kit,
} from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

interface CartEntry {
  equipment_id: string;
  quantity: number;
}

export function CheckoutClient({
  equipment,
  kits,
}: {
  equipment: EquipmentItem[];
  kits: Kit[];
}) {
  const router = useRouter();
  const [eventName, setEventName] = useState("");
  const [venue, setVenue] = useState("");
  const [responsibleName, setResponsibleName] = useState("");
  const [checkoutAt, setCheckoutAt] = useState(() => toLocalDateTimeInput(new Date()));
  const [expectedReturnAt, setExpectedReturnAt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return toLocalDateTimeInput(d);
  });
  const [notes, setNotes] = useState("");

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [scanCode, setScanCode] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "warn" | "error"; text: string } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  // Cámara escáner QR/Barcode (usa BarcodeDetector cuando el navegador lo soporta)
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMessage, setScannerMessage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const eqMap = useMemo(() => new Map(equipment.map((e) => [e.id, e])), [equipment]);

  const dateInvalid = useMemo(() => {
    if (!checkoutAt || !expectedReturnAt) return false;
    return new Date(expectedReturnAt).getTime() < new Date(checkoutAt).getTime();
  }, [checkoutAt, expectedReturnAt]);

  const filteredEquipment = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku_or_code.toLowerCase().includes(q) ||
        (item.batch_code ?? "").toLowerCase().includes(q) ||
        (item.serial_number ?? "").toLowerCase().includes(q)
      );
    });
  }, [equipment, search, categoryFilter]);

  function getCartQty(equipmentId: string): number {
    return cart.find((c) => c.equipment_id === equipmentId)?.quantity ?? 0;
  }

  function addItem(equipmentId: string, delta = 1): boolean {
    const eq = eqMap.get(equipmentId);
    if (!eq) return false;
    if (eq.qty_available <= 0) {
      setFeedback({ type: "warn", text: `"${eq.name}" no tiene stock disponible en depósito.` });
      return false;
    }

    let added = false;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.equipment_id === equipmentId);
      const current = idx >= 0 ? prev[idx].quantity : 0;
      const target = Math.min(eq.qty_available, current + delta);
      if (target <= current) {
        setFeedback({
          type: "warn",
          text: `Stock máximo alcanzado para "${eq.name}" (${eq.qty_available} u. disponibles).`,
        });
        return prev;
      }
      added = true;
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: target };
        return next;
      }
      return [...prev, { equipment_id: equipmentId, quantity: target }];
    });
    return added;
  }

  function setItemQty(equipmentId: string, qty: number) {
    const eq = eqMap.get(equipmentId);
    if (!eq) return;
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.equipment_id !== equipmentId));
      return;
    }
    const clamped = Math.min(eq.qty_available, Math.floor(qty));
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.equipment_id === equipmentId);
      if (idx === -1) return [...prev, { equipment_id: equipmentId, quantity: clamped }];
      const next = [...prev];
      next[idx] = { ...next[idx], quantity: clamped };
      return next;
    });
  }

  function applyKit(kit: Kit) {
    const shortages: string[] = [];
    let addedCount = 0;

    setCart((prev) => {
      const map = new Map(prev.map((c) => [c.equipment_id, c.quantity]));
      for (const ki of kit.items) {
        const eq = eqMap.get(ki.equipment_id);
        if (!eq) continue;
        const current = map.get(eq.id) ?? 0;
        const desired = current + ki.quantity;
        const allowed = Math.min(eq.qty_available, desired);
        if (allowed > current) {
          map.set(eq.id, allowed);
          addedCount += allowed - current;
        }
        if (allowed < desired) {
          shortages.push(`${eq.name} (disp: ${eq.qty_available})`);
        }
      }
      return Array.from(map.entries()).map(([equipment_id, quantity]) => ({
        equipment_id,
        quantity,
      }));
    });

    if (shortages.length > 0) {
      setFeedback({
        type: "warn",
        text: `Kit "${kit.name}" cargado parcialmente. Sin stock suficiente en: ${shortages.join(", ")}.`,
      });
    } else {
      setFeedback({
        type: "ok",
        text: `Kit "${kit.name}" agregado (+${addedCount} u.).`,
      });
    }
  }

  function handleBarcodeSubmit(raw: string) {
    const code = raw.trim().toLowerCase();
    if (!code) return;
    const match = equipment.find(
      (e) =>
        e.sku_or_code.toLowerCase() === code ||
        (e.serial_number ?? "").toLowerCase() === code ||
        (e.batch_code ?? "").toLowerCase() === code
    );
    if (!match) {
      setFeedback({ type: "error", text: `No se encontró ningún equipo con código "${raw.trim()}".` });
      return;
    }
    const ok = addItem(match.id, 1);
    if (ok) {
      setFeedback({ type: "ok", text: `Escaneado y sumado: +1 ${match.name}` });
    }
    setScanCode("");
  }

  // Manejo de cámara para QR/Barcode
  useEffect(() => {
    if (!scannerOpen) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    async function startCamera() {
      setScannerMessage(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setScannerMessage("Tu navegador no permite acceso a la cámara. Usá el campo de código.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
            };
          }
        ).BarcodeDetector;

        if (!BarcodeDetectorCtor) {
          setScannerMessage(
            "Este navegador no incluye detección nativa de QR/barras. Usá un lector USB/Bluetooth o ingresá el SKU manualmente."
          );
          return;
        }

        const detector = new BarcodeDetectorCtor({
          formats: ["qr_code", "code_128", "code_39", "ean_13"],
        });

        timer = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              handleBarcodeSubmit(codes[0].rawValue);
              setScannerOpen(false);
            }
          } catch {
            // Ignorar frames sin lectura válida
          }
        }, 450);
      } catch {
        setScannerMessage("No se pudo abrir la cámara. Revisá permisos del dispositivo.");
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerOpen]);

  const totalUnits = cart.reduce((sum, c) => sum + c.quantity, 0);

  async function handleConfirmCheckout(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (dateInvalid) {
      setFeedback({
        type: "error",
        text: "La fecha estimada de ingreso no puede ser anterior a la fecha de egreso.",
      });
      return;
    }

    if (cart.length === 0) {
      setFeedback({
        type: "error",
        text: "Agregá al menos un equipo o kit para generar el remito de salida.",
      });
      return;
    }

    setSubmitting(true);
    const res = await processCheckoutAction({
      event_name: eventName,
      venue,
      responsible_name: responsibleName,
      checkout_at: new Date(checkoutAt).toISOString(),
      expected_return_at: new Date(expectedReturnAt).toISOString(),
      notes,
      items: cart,
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.showId) {
      setFeedback({ type: "error", text: res.error ?? "No se pudo confirmar el egreso." });
      return;
    }

    router.push(`/shows/${res.data.showId}?nuevo=1`);
    router.refresh();
  }

  return (
    <form onSubmit={handleConfirmCheckout} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-white">
          Agregar Evento
        </h1>
        <p className="mt-1 text-sm text-neutral-400">
          Registrá el evento, fechas de salida/regreso y los equipos asignados.
        </p>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
              : feedback.type === "warn"
              ? "border-amber-500/45 bg-amber-500/15 text-amber-200"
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

      {/* Cabecera del Remito + Control Estricto de Fechas */}
      <Card>
        <CardHeader>
          <CardTitle>Datos del evento y fechas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="ev-name">Nombre del Evento *</Label>
              <Input
                id="ev-name"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-venue">Lugar / Venue *</Label>
              <Input
                id="ev-venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-resp">Técnico / Responsable *</Label>
              <Input
                id="ev-resp"
                value={responsibleName}
                onChange={(e) => setResponsibleName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ev-checkout">Fecha y hora de Egreso *</Label>
              <Input
                id="ev-checkout"
                type="datetime-local"
                value={checkoutAt}
                onChange={(e) => setCheckoutAt(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-expected">Fecha y hora estimada de Ingreso *</Label>
              <Input
                id="ev-expected"
                type="datetime-local"
                value={expectedReturnAt}
                min={checkoutAt}
                onChange={(e) => setExpectedReturnAt(e.target.value)}
                className={dateInvalid ? "border-red-500 ring-1 ring-red-500" : ""}
                required
              />
              {dateInvalid && (
                <p className="text-xs font-medium text-red-400">
                  La fecha estimada de ingreso debe ser igual o posterior a la fecha de egreso.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-notes">Notas / Patente camión (opcional)</Label>
            <Textarea
              id="ev-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Layout de 2 columnas en desktop: Selector / Carrito */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {/* Kits prearmados */}
          {kits.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Layers className="h-4 w-4 text-primary" />
                  Kits prearmados (carga rápida)
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {kits.map((kit) => (
                  <Button
                    key={kit.id}
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => applyKit(kit)}
                    className="h-10 border-border hover:border-primary/45 hover:bg-zinc-800 hover:text-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {kit.name}
                  </Button>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Escáner QR / Código de barras */}
          <Card>
            <CardContent className="p-4">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
                  <Input
                    aria-label="Código QR, barras o SKU"
                    value={scanCode}
                    onChange={(e) => setScanCode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleBarcodeSubmit(scanCode);
                      }
                    }}
                    className="pl-9 font-mono"
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => handleBarcodeSubmit(scanCode)}
                  >
                    Sumar SKU
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setScannerOpen(true)}
                  >
                    <Camera className="h-4 w-4" />
                    Cámara
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Buscador y catálogo */}
          <div className="flex flex-col gap-2 sm:flex-row">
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
              className="sm:w-48"
            >
              <option value="all">Todas las categorías</option>
              {CATEGORY_LIST.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {equipment.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
                  <p className="text-sm text-neutral-400">
                    Todavía no hay equipos cargados en el inventario.
                  </p>
                  <Link href="/inventario">
                    <Button type="button" variant="secondary" size="sm">
                      Ir a Inventario
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ) : (
            filteredEquipment.map((item) => {
              const inCart = getCartQty(item.id);
              const outOfStock = item.qty_available <= 0;
              const atMax = inCart >= item.qty_available;

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                    inCart > 0
                      ? "border-primary/50 bg-zinc-900"
                      : outOfStock
                      ? "border-border/50 bg-zinc-950/50 opacity-60"
                      : "border-border bg-card"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{item.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-mono text-muted-foreground">{item.sku_or_code}</span>
                      <span className="text-muted-foreground">· {CATEGORY_LABELS[item.category]}</span>
                      {item.batch_code && (
                        <Badge variant="purple" className="py-0 text-[10px] font-mono">
                          {item.batch_code}
                        </Badge>
                      )}
                      <Badge variant={outOfStock ? "danger" : "success"} className="py-0 text-[10px]">
                        Disp: {item.qty_available}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {inCart > 0 ? (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="touch"
                          className="px-2.5"
                          onClick={() => setItemQty(item.id, inCart - 1)}
                          aria-label="Restar"
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <span className="w-8 text-center font-mono text-base font-bold text-emerald-300">
                          {inCart}
                        </span>
                        <Button
                          type="button"
                          variant="default"
                          size="touch"
                          className="px-2.5"
                          disabled={atMax}
                          onClick={() => addItem(item.id, 1)}
                          aria-label="Sumar"
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant={outOfStock ? "outline" : "secondary"}
                        size="touch"
                        disabled={outOfStock}
                        onClick={() => addItem(item.id, 1)}
                        className="text-sm"
                      >
                        <Plus className="h-4 w-4" />
                        Agregar
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
            )}
          </div>
        </div>

        {/* Resumen del remito (sticky desktop) */}
        <div className="lg:col-span-5">
          <Card className="lg:sticky lg:top-6 border-border">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Equipos del evento</CardTitle>
                <Badge variant="info" className="font-mono">
                  {totalUnits} u. / {cart.length} ítems
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {cart.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                  Todavía no agregaste equipos. Buscá ítems, cargá un kit o escaneá un código.
                </div>
              ) : (
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {cart.map((entry) => {
                    const eq = eqMap.get(entry.equipment_id);
                    if (!eq) return null;
                    return (
                      <div
                        key={entry.equipment_id}
                        className="flex items-center justify-between gap-2 rounded-md border border-neutral-800 bg-black p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{eq.name}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {eq.sku_or_code} · Disp: {eq.qty_available}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Input
                            type="number"
                            min={1}
                            max={eq.qty_available}
                            value={entry.quantity}
                            onChange={(e) => setItemQty(entry.equipment_id, Number(e.target.value))}
                            className="h-10 w-16 text-center font-mono font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => setItemQty(entry.equipment_id, 0)}
                            aria-label="Quitar"
                            className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-red-400 hover:bg-red-500/15"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full h-14 text-base"
                disabled={submitting || cart.length === 0 || dateInvalid}
              >
                {submitting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Plus className="h-5 w-5" />
                )}
                Crear Evento ({totalUnits} u.)
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Modal Escáner Cámara */}
      <Modal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Escanear QR / Código de barras"
        description="Apuntá la cámara al código del flight case o equipo."
      >
        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-border bg-black aspect-video flex items-center justify-center">
            <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
          </div>
          {scannerMessage && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              {scannerMessage}
            </div>
          )}
          <div className="flex justify-end">
            <Button type="button" variant="outline" onClick={() => setScannerOpen(false)}>
              Cerrar
            </Button>
          </div>
        </div>
      </Modal>
    </form>
  );
}

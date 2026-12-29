"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Eye,
  FileText,
  Search,
} from "lucide-react";
import { formatDateTime, getPunctualityInfo } from "@/lib/dates";
import { formatRemito } from "@/lib/utils";
import type { Show } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { PunctualityBadge, ShowStatusBadge } from "@/components/layout/punctuality-badge";

type StatusFilter =
  | "all"
  | "en_curso"
  | "atrasado"
  | "devolucion_parcial"
  | "cerrado_ok"
  | "cerrado_faltantes";

export function ShowsClient({ shows }: { shows: Show[] }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toMs = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : null;

    return shows.filter((show) => {
      const pInfo = getPunctualityInfo(show.expected_return_at, show.status);
      if (statusFilter === "atrasado") {
        if (pInfo.status !== "atrasado") return false;
      } else if (statusFilter !== "all" && show.status !== statusFilter) {
        return false;
      }

      const checkoutMs = new Date(show.checkout_at).getTime();
      if (fromMs !== null && checkoutMs < fromMs) return false;
      if (toMs !== null && checkoutMs > toMs) return false;

      if (!q) return true;
      return (
        show.event_name.toLowerCase().includes(q) ||
        show.venue.toLowerCase().includes(q) ||
        show.responsible_name.toLowerCase().includes(q) ||
        formatRemito(show.remito_number).toLowerCase().includes(q)
      );
    });
  }, [shows, search, statusFilter, dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Shows Activos e Historial
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Control de las tres fechas clave: Egreso, Estimada de Ingreso e Ingreso Real.
          </p>
        </div>
        <Link href="/egresos/nuevo">
          <Button size="lg" className="w-full sm:w-auto">
            <ArrowUpFromLine className="h-4 w-4" />
            + Nuevo Egreso
          </Button>
        </Link>
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
          <div className="space-y-1 md:col-span-4">
            <Label>Buscar</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Show, venue, responsable o remito..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-1 md:col-span-3">
            <Label>Estado</Label>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            >
              <option value="all">Todos los estados</option>
              <option value="atrasado">Atrasado</option>
              <option value="en_curso">En Curso</option>
              <option value="devolucion_parcial">Devolución Parcial</option>
              <option value="cerrado_ok">Cerrado OK</option>
              <option value="cerrado_faltantes">Cerrado con Faltantes</option>
            </Select>
          </div>
          <div className="space-y-1 md:col-span-2">
            <Label>Egreso desde</Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1 md:col-span-2">
            <Label>Hasta</Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          <div className="flex items-end md:col-span-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-11 w-full"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
                setDateFrom("");
                setDateTo("");
              }}
            >
              Limpiar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Lista de tarjetas */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No hay shows que coincidan con los filtros seleccionados.
            </CardContent>
          </Card>
        ) : (
          filtered.map((show) => {
            const isOpen = show.status === "en_curso" || show.status === "devolucion_parcial";
            const pInfo = getPunctualityInfo(show.expected_return_at, show.status);
            const isLate = pInfo.status === "atrasado";
            const isToday = pInfo.status === "vence_hoy";
            const totalOut = (show.items ?? []).reduce((a, b) => a + b.qty_out, 0);
            const totalReturned = (show.items ?? []).reduce(
              (a, b) => a + b.qty_returned_ok + b.qty_returned_damaged,
              0
            );
            const pending = totalOut - totalReturned;

            return (
              <Card
                key={show.id}
                className={
                  isLate
                    ? "border-red-500/60 bg-red-950/20"
                    : isToday
                    ? "border-amber-500/45 bg-amber-950/10"
                    : ""
                }
              >
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-muted-foreground">
                          {formatRemito(show.remito_number)}
                        </span>
                        <ShowStatusBadge status={show.status} />
                        {isOpen && (
                          <PunctualityBadge
                            expectedReturnAt={show.expected_return_at}
                            status={show.status}
                          />
                        )}
                      </div>
                      <h2 className="text-lg font-bold text-foreground">{show.event_name}</h2>
                      <p className="text-xs text-muted-foreground">
                        {show.venue} · Retira:{" "}
                        <span className="font-medium text-foreground/90">{show.responsible_name}</span>{" "}
                        · Registró: <span className="text-foreground/80">{show.created_by_name}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link href={`/shows/${show.id}`}>
                        <Button variant="secondary" size="sm" className="h-10">
                          <Eye className="h-4 w-4" />
                          Detalle
                        </Button>
                      </Link>
                      <Link href={`/shows/${show.id}/remito`}>
                        <Button variant="outline" size="sm" className="h-10">
                          <FileText className="h-4 w-4" />
                          PDF
                        </Button>
                      </Link>
                      {isOpen && (
                        <Link href={`/shows/${show.id}/ingreso`}>
                          <Button
                            variant={isLate ? "destructive" : isToday ? "warning" : "info"}
                            size="sm"
                            className="h-10"
                          >
                            <ArrowDownToLine className="h-4 w-4" />
                            Ingreso ({pending} u.)
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Las 3 fechas en grilla clara */}
                  <div className="grid grid-cols-1 gap-2 rounded-xl border border-border/70 bg-slate-950/50 p-3 text-xs sm:grid-cols-3">
                    <div>
                      <span className="uppercase tracking-wider text-[10px] text-muted-foreground">
                        Fecha de Egreso
                      </span>
                      <p className="mt-0.5 font-mono font-semibold text-foreground">
                        {formatDateTime(show.checkout_at)}
                      </p>
                    </div>
                    <div>
                      <span className="uppercase tracking-wider text-[10px] text-muted-foreground">
                        Est. de Ingreso
                      </span>
                      <p
                        className={`mt-0.5 font-mono font-semibold ${
                          isLate ? "text-red-300" : isToday ? "text-amber-300" : "text-foreground"
                        }`}
                      >
                        {formatDateTime(show.expected_return_at)}
                      </p>
                    </div>
                    <div>
                      <span className="uppercase tracking-wider text-[10px] text-muted-foreground">
                        Ingreso Real
                      </span>
                      <p className="mt-0.5 font-mono font-semibold text-emerald-300">
                        {formatDateTime(show.actual_return_at)}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

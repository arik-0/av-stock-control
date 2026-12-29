"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Eye,
  FileText,
  Plus,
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
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-white">
            Eventos
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            Salida y regreso de equipos unificados por evento.
          </p>
        </div>
        <Link href="/eventos/nuevo">
          <Button size="lg" className="w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            Agregar Evento
          </Button>
        </Link>
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
          <div className="space-y-1 md:col-span-4">
            <Label>Buscar</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <Input
                placeholder="Evento, venue, responsable o remito..."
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
            <CardContent className="py-12 text-center text-sm text-neutral-400">
              No hay eventos que coincidan con los filtros seleccionados.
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
                    ? "border-l-4 border-l-red-500"
                    : isToday
                    ? "border-l-4 border-l-primary"
                    : isOpen
                    ? "border-l-4 border-l-white/40"
                    : ""
                }
              >
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">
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
                      <h2 className="text-lg font-bold text-white">{show.event_name}</h2>
                      <p className="text-xs text-neutral-400">
                        {show.venue} · Responsable:{" "}
                        <span className="font-medium text-white">{show.responsible_name}</span>{" "}
                        · Registró: <span className="text-neutral-200">{show.created_by_name}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link href={`/shows/${show.id}/remito`}>
                        <Button variant="outline" size="sm" className="h-10">
                          <FileText className="h-4 w-4" />
                          PDF
                        </Button>
                      </Link>
                      <Link href={`/shows/${show.id}`}>
                        <Button
                          variant={
                            isOpen
                              ? isLate
                                ? "destructive"
                                : isToday
                                ? "default"
                                : "info"
                              : "secondary"
                          }
                          size="sm"
                          className="h-10"
                        >
                          {isOpen ? (
                            <>
                              Gestionar Evento ({pending} u.)
                              <ArrowRight className="h-4 w-4" />
                            </>
                          ) : (
                            <>
                              <Eye className="h-4 w-4" />
                              Ver Evento
                            </>
                          )}
                        </Button>
                      </Link>
                    </div>
                  </div>

                  {/* Las 3 fechas en grilla clara */}
                  <div className="grid grid-cols-1 gap-2 rounded-md border border-neutral-800 bg-black p-3 text-xs sm:grid-cols-3">
                    <div>
                      <span className="uppercase tracking-wider text-[10px] text-neutral-400">
                        Fecha de Egreso
                      </span>
                      <p className="mt-0.5 font-mono font-semibold text-white">
                        {formatDateTime(show.checkout_at)}
                      </p>
                    </div>
                    <div>
                      <span className="uppercase tracking-wider text-[10px] text-neutral-400">
                        Fecha Est. de Ingreso
                      </span>
                      <p
                        className={`mt-0.5 font-mono font-semibold ${
                          isLate ? "text-red-400" : isToday ? "text-primary" : "text-white"
                        }`}
                      >
                        {formatDateTime(show.expected_return_at)}
                      </p>
                    </div>
                    <div>
                      <span className="uppercase tracking-wider text-[10px] text-neutral-400">
                        Fecha Real de Ingreso
                      </span>
                      <p className="mt-0.5 font-mono font-semibold text-white">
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

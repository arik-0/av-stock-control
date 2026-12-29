import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getPunctualityInfo } from "@/lib/dates";
import type { ShowStatus } from "@/types/database";

export function PunctualityBadge({
  expectedReturnAt,
  status,
  showDetail = true,
}: {
  expectedReturnAt: string;
  status: ShowStatus;
  showDetail?: boolean;
}) {
  const info = getPunctualityInfo(expectedReturnAt, status);

  if (info.status === "atrasado") {
    return (
      <Badge variant="danger" className="gap-1.5 font-bold">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        {showDetail ? info.detail : info.label}
      </Badge>
    );
  }

  if (info.status === "vence_hoy") {
    return (
      <Badge variant="warning" className="gap-1.5 font-bold">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        {showDetail ? `${info.label} · ${info.detail}` : info.label}
      </Badge>
    );
  }

  if (info.status === "en_tiempo") {
    return (
      <Badge variant="success" className="gap-1.5">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        {showDetail ? info.label : info.label}
      </Badge>
    );
  }

  if (status === "cerrado_faltantes") {
    return <Badge variant="danger">Cerrado con Faltantes</Badge>;
  }

  return <Badge variant="success">Cerrado OK</Badge>;
}

export function ShowStatusBadge({ status }: { status: ShowStatus }) {
  switch (status) {
    case "en_curso":
      return <Badge variant="info">En Curso</Badge>;
    case "devolucion_parcial":
      return <Badge variant="warning">Devolución Parcial</Badge>;
    case "cerrado_ok":
      return <Badge variant="success">Cerrado OK</Badge>;
    case "cerrado_faltantes":
      return <Badge variant="danger">Cerrado con Faltantes</Badge>;
  }
}

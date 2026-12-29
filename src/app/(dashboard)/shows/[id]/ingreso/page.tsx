import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { getShowById } from "@/lib/data/repository";
import { CheckinClient } from "@/components/checkin/checkin-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function ShowIngresoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const show = await getShowById(id);
  if (!show) notFound();

  if (show.status !== "en_curso" && show.status !== "devolucion_parcial") {
    return (
      <Card className="mx-auto max-w-lg">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-400" />
          <h1 className="text-xl font-bold">Este show ya está cerrado</h1>
          <p className="text-sm text-muted-foreground">
            El remito de <strong>{show.event_name}</strong> no tiene ítems pendientes de ingreso.
          </p>
          <Link href={`/shows/${show.id}`}>
            <Button>Ver detalle del show</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return <CheckinClient show={show} />;
}

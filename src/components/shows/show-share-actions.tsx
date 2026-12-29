"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle, Printer } from "lucide-react";
import { buildWhatsAppSummary } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function ShowShareActions({
  remitoNumber,
  eventName,
  venue,
  responsibleName,
  checkoutAt,
  expectedReturnAt,
  items,
  notes,
}: {
  remitoNumber: number;
  eventName: string;
  venue: string;
  responsibleName: string;
  checkoutAt: string;
  expectedReturnAt: string;
  items: { name: string; sku: string; qty: number }[];
  notes?: string | null;
}) {
  const [copied, setCopied] = useState(false);

  const summary = buildWhatsAppSummary({
    remitoNumber,
    eventName,
    venue,
    responsibleName,
    checkoutAt,
    expectedReturnAt,
    items,
    notes,
  });

  async function copyText() {
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="secondary" size="sm" className="h-10" onClick={copyText}>
        {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
        {copied ? "Copiado" : "Copiar resumen"}
      </Button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(summary)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Button type="button" variant="outline" size="sm" className="h-10 border-primary/50 text-primary hover:bg-primary/15 hover:text-primary">
          <MessageCircle className="h-4 w-4" />
          WhatsApp
        </Button>
      </a>
    </div>
  );
}

export function PrintRemitoButton() {
  return (
    <Button type="button" size="lg" onClick={() => window.print()}>
      <Printer className="h-5 w-5" />
      Imprimir / Guardar PDF
    </Button>
  );
}

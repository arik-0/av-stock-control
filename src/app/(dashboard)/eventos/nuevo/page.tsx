import { getEquipmentList, getKits } from "@/lib/data/repository";
import { CheckoutClient } from "@/components/checkout/checkout-client";

export const dynamic = "force-dynamic";

export default async function NuevoEventoPage() {
  const [equipment, kits] = await Promise.all([getEquipmentList(), getKits()]);
  return <CheckoutClient equipment={equipment} kits={kits} />;
}

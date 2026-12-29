import { getEquipmentWithAllocations, getMovements } from "@/lib/data/repository";
import { WorkshopClient } from "@/components/workshop/workshop-client";

export const dynamic = "force-dynamic";

export default async function TallerPage() {
  const [equipment, movements] = await Promise.all([
    getEquipmentWithAllocations(),
    getMovements(),
  ]);

  const damagedItems = equipment.filter((e) => e.qty_damaged > 0);
  return <WorkshopClient damagedItems={damagedItems} movements={movements} />;
}

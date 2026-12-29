import { getShows } from "@/lib/data/repository";
import { ShowsClient } from "@/components/shows/shows-client";

export const dynamic = "force-dynamic";

export default async function ShowsPage() {
  const shows = await getShows();
  return <ShowsClient shows={shows} />;
}

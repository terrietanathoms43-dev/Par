import { publicTrack } from "@/lib/dal";
import { TrackingPage } from "@/components/tracking";
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ tracking?: string }>;
}) {
  const { tracking } = await searchParams;
  const lookup =
    typeof tracking === "string" ? tracking.trim().slice(0, 100) : "";
  return (
    <TrackingPage
      lookup={lookup}
      result={lookup ? await publicTrack(lookup) : null}
    />
  );
}

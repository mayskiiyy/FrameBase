import { DiscoverWorkspace } from "@/components/search/DiscoverWorkspace";

export default async function HomePage({
  searchParams
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  return <DiscoverWorkspace initialQuery={params.q || ""} />;
}

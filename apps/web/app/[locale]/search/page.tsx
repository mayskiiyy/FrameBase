import { DiscoverWorkspace } from "@/components/search/DiscoverWorkspace";

export default async function SearchPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  return <DiscoverWorkspace initialQuery={params.q || ""} />;
}

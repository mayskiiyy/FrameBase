import { AuthorProfileView } from "@/components/author-profile/AuthorProfileView";

export default async function ExternalAuthorPage({
  params
}: {
  params: Promise<{ provider: string; id: string }>;
}) {
  const { provider, id } = await params;
  return (
    <AuthorProfileView
      authorKey={`${decodeURIComponent(provider)}:${decodeURIComponent(id)}`}
    />
  );
}

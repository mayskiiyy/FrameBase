import { AuthorProfileView } from "@/components/author-profile/AuthorProfileView";

export default async function NativeAuthorPage({
  params
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return <AuthorProfileView authorKey={`native:${decodeURIComponent(username)}`} />;
}

import Link from "next/link";
import { AppShell } from "@/components/navigation/AppShell";

const EXPLORE_TOPICS = [
  "architecture",
  "nature",
  "nebula",
  "botany",
  "portrait",
  "sculpture",
  "minimalism",
  "ocean",
  "typography",
  "astronomy"
];

export default async function ExplorePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  return (
    <AppShell>
      <h1 className="mb-4 text-2xl font-semibold">Explore</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {EXPLORE_TOPICS.map((topic) => (
          <Link
            key={topic}
            href={`/${locale}/search?q=${encodeURIComponent(topic)}`}
            className="flex h-28 items-end rounded-2xl border p-4 text-sm font-semibold capitalize transition-colors duration-150"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            {topic}
          </Link>
        ))}
      </div>
    </AppShell>
  );
}

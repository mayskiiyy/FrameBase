import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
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
] as const;

export default async function ExplorePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "explore" });

  return (
    <AppShell>
      <h1 className="mb-4 text-2xl font-semibold">{t("title")}</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {EXPLORE_TOPICS.map((topic) => (
          <Link
            key={topic}
            href={`/${locale}/search?q=${encodeURIComponent(topic)}`}
            className="fb-fade-up flex h-28 items-end rounded-2xl border p-4 text-sm font-semibold transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--fb-outline)] hover:bg-[var(--fb-elevated-surface)] hover:shadow-md active:scale-[0.98]"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            {t(`topics.${topic}`)}
          </Link>
        ))}
      </div>
    </AppShell>
  );
}

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { SearchResponse } from "@framebase/shared-types";
import { AppShell } from "@/components/navigation/AppShell";

export const revalidate = 3600;

const backendBase = (process.env.INTERNAL_API_URL || "http://127.0.0.1:8080").replace(/\/$/, "");

const LOCAL_COVERS: Record<string, string> = {
  architecture: "/categories/architecture.jpg",
  nature: "/categories/nature.jpg",
  sculpture: "/categories/sculpture.jpg"
};

const TOPIC_GRADIENTS: Record<string, string> = {
  architecture: "linear-gradient(155deg, #2d333b 0%, #5a402a 55%, #16181a 100%)",
  nature: "linear-gradient(155deg, #1d2c28 0%, #3d4736 55%, #111614 100%)",
  nebula: "linear-gradient(155deg, #18141c 0%, #6b3518 55%, #0d0d10 100%)",
  botany: "linear-gradient(155deg, #202822 0%, #4d4a34 55%, #121512 100%)",
  portrait: "linear-gradient(155deg, #2c2624 0%, #583c2c 55%, #141312 100%)",
  sculpture: "linear-gradient(155deg, #2c2c2c 0%, #4f4840 55%, #141414 100%)",
  minimalism: "linear-gradient(155deg, #32312e 0%, #595047 55%, #191817 100%)",
  ocean: "linear-gradient(155deg, #16242c 0%, #2a4654 55%, #0d1317 100%)",
  typography: "linear-gradient(155deg, #26211d 0%, #593b21 55%, #131110 100%)",
  astronomy: "linear-gradient(155deg, #11141c 0%, #3b3024 55%, #090a0e 100%)"
};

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

const MOOD_PRESETS = [
  { key: "monochrome", query: "black and white" },
  { key: "goldenHour", query: "golden hour" },
  { key: "macro", query: "macro photography" },
  { key: "vintage", query: "vintage archive" },
  { key: "street", query: "street photography" },
  { key: "desert", query: "desert dunes" },
  { key: "forest", query: "misty forest" },
  { key: "painting", query: "oil painting" },
  { key: "map", query: "antique map" },
  { key: "sketch", query: "pencil sketch" },
  { key: "night", query: "night sky" },
  { key: "interior", query: "minimalist interior" }
] as const;

async function fetchTopicCover(topic: string): Promise<string | null> {
  if (LOCAL_COVERS[topic]) return LOCAL_COVERS[topic]!;
  try {
    const res = await fetch(
      `${backendBase}/api/v1/search?q=${encodeURIComponent(topic)}&limit=10&safeSearch=true`,
      {
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(3000)
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as SearchResponse;
    const candidates = (data.items || []).filter(
      (item) => Boolean(item.thumbnailUrl || item.previewUrl)
    );
    const preferred =
      candidates.find((item) => {
        const r = item.aspectRatio;
        return item.provider !== "cleveland" && (!r || (r >= 0.55 && r <= 1.6));
      }) ||
      candidates.find((item) => item.provider !== "cleveland") ||
      candidates[0];
    return preferred ? preferred.thumbnailUrl || preferred.previewUrl : null;
  } catch {
    return null;
  }
}

export default async function ExplorePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "explore" });

  const coverEntries = await Promise.all(
    EXPLORE_TOPICS.map(async (topic) => [topic, await fetchTopicCover(topic)] as const)
  );
  const covers = Object.fromEntries(coverEntries) as Record<string, string | null>;

  return (
    <AppShell>
      <div className="mb-6 flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="max-w-2xl text-sm" style={{ color: "var(--fb-text-secondary)" }}>
          {t("subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {EXPLORE_TOPICS.map((topic, idx) => {
          const coverUrl = covers[topic] ?? null;
          return (
            <Link
              key={topic}
              href={`/${locale}/search?q=${encodeURIComponent(topic)}`}
              className="fb-fade-up group relative flex aspect-[3/4] overflow-hidden rounded-2xl border transition-shadow duration-200 hover:border-[var(--fb-primary)] hover:shadow-xl active:scale-[0.99]"
              style={{
                background: TOPIC_GRADIENTS[topic] ?? "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              {coverUrl && (
                <img
                  src={coverUrl}
                  alt={t(`topics.${topic}`)}
                  loading={idx < 5 ? "eager" : "lazy"}
                  decoding="async"
                  fetchPriority={idx === 0 ? "high" : "auto"}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/10 transition-opacity duration-200 group-hover:from-black/90" />
              <div className="relative z-10 flex w-full flex-col justify-between p-4">
                <div className="flex justify-end">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/40 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-semibold leading-tight text-white">
                    {t(`topics.${topic}`)}
                  </h2>
                  <p className="mt-1 text-xs leading-snug text-white/75">
                    {t(`topicMeta.${topic}`)}
                  </p>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      <section className="mt-8 border-t pt-6" style={{ borderColor: "var(--fb-elevated-surface)" }}>
        <h2 className="mb-4 text-base font-semibold tracking-tight">{t("quickTitle")}</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {MOOD_PRESETS.map(({ key, query }) => (
            <Link
              key={key}
              href={`/${locale}/search?q=${encodeURIComponent(query)}`}
              className="group flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-xs font-medium transition-colors duration-150 hover:border-[var(--fb-primary)] hover:bg-[var(--fb-surface-container)]"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)",
                color: "var(--fb-text-primary)"
              }}
            >
              <span className="truncate">{t(`moods.${key}`)}</span>
              <ArrowUpRight
                className="h-3.5 w-3.5 shrink-0 opacity-45 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                style={{ color: "var(--fb-primary)" }}
              />
            </Link>
          ))}
        </div>
      </section>
    </AppShell>
  );
}

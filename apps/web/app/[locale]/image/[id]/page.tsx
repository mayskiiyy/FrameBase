import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/navigation/AppShell";
import type { ImageAsset } from "@framebase/shared-types";

const backendBase = (process.env.INTERNAL_API_URL || "http://127.0.0.1:8080").replace(/\/$/, "");

async function loadAsset(id: string): Promise<ImageAsset | null> {
  try {
    const res = await fetch(`${backendBase}/api/v1/assets/${encodeURIComponent(id)}`, {
      cache: "no-store"
    });
    if (!res.ok) return null;
    return (await res.json()) as ImageAsset;
  } catch {
    return null;
  }
}

export default async function ImageDetailPage({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const decodedId = decodeURIComponent(id);
  const asset = await loadAsset(decodedId);

  if (!asset) {
    notFound();
  }

  const title = asset.title || asset.altText || "Untitled";
  const author = asset.authorName || asset.originalSource;

  return (
    <AppShell>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div
          className="flex items-center justify-center rounded-3xl p-4"
          style={{ backgroundColor: "var(--fb-surface-container)" }}
        >
          <img
            src={asset.previewUrl || asset.originalUrl}
            alt={asset.altText || title}
            className="max-h-[75vh] rounded-2xl object-contain"
          />
        </div>
        <aside
          className="space-y-4 rounded-3xl border p-5"
          style={{
            backgroundColor: "var(--fb-surface)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <div>
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
              {author} · {asset.originalSource}
            </p>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--fb-text-secondary)" }}>
            {asset.description || "Original source did not provide a description."}
          </p>
          <div className="rounded-2xl p-3 text-xs" style={{ backgroundColor: "var(--fb-surface-container)" }}>
            <div className="font-semibold">License</div>
            <div className="mt-1">{asset.license.name}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={asset.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl px-4 py-2 text-xs font-medium"
              style={{
                backgroundColor: "var(--fb-primary)",
                color: "var(--fb-on-primary)"
              }}
            >
              Download
            </a>
            <a
              href={asset.sourcePageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border px-4 py-2 text-xs font-medium"
              style={{ borderColor: "var(--fb-elevated-surface)" }}
            >
              Source
            </a>
            <Link
              href={`/${locale}`}
              className="rounded-xl border px-4 py-2 text-xs font-medium"
              style={{ borderColor: "var(--fb-elevated-surface)" }}
            >
              Discover
            </Link>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}

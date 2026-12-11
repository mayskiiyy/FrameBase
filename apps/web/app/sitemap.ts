import type { MetadataRoute } from "next";

const baseUrl = (process.env.PUBLIC_BASE_URL || "https://framebase.mayskiy.pp.ua").replace(/\/$/, "");
const locales = ["en", "ru", "uk", "pl"] as const;
const routes = ["", "/explore", "/sources", "/licenses", "/tools"] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  const now = new Date();

  for (const route of routes) {
    for (const locale of locales) {
      entries.push({
        url: `${baseUrl}/${locale}${route}`,
        lastModified: now,
        changeFrequency: route === "" || route === "/explore" ? "daily" : "weekly",
        priority: route === "" ? 1.0 : 0.7
      });
    }
  }

  return entries;
}

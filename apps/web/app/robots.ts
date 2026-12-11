import type { MetadataRoute } from "next";

const baseUrl = (process.env.PUBLIC_BASE_URL || "https://framebase.mayskiy.pp.ua").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/*/admin", "/*/studio", "/*/settings", "/*/verify-email"]
      }
    ],
    sitemap: `${baseUrl}/sitemap.xml`
  };
}

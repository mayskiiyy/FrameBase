import type { Metadata } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { routing } from "@/i18n/routing";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { ThemeScript } from "@/components/theme/ThemeScript";
import "../globals.css";

const baseUrl = (process.env.PUBLIC_BASE_URL || "https://framebase.mayskiy.pp.ua").replace(/\/$/, "");

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const safeLocale = hasLocale(routing.locales, locale) ? locale : "en";
  const t = await getTranslations({ locale: safeLocale, namespace: "seo" });

  const title = t("title");
  const description = t("description");

  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: title,
      template: "%s — Framebase"
    },
    description,
    applicationName: "Framebase",
    keywords: [
      "Framebase",
      "open photography",
      "public domain images",
      "CC0",
      "NASA images",
      "Wikimedia Commons",
      "museum archives",
      "visual search"
    ],
    alternates: {
      canonical: `/${safeLocale}`,
      languages: {
        en: "/en",
        ru: "/ru",
        uk: "/uk",
        pl: "/pl"
      }
    },
    openGraph: {
      type: "website",
      siteName: "Framebase",
      locale: safeLocale,
      url: `${baseUrl}/${safeLocale}`,
      title,
      description
    },
    twitter: {
      card: "summary_large_image",
      title,
      description
    },
    robots: {
      index: true,
      follow: true
    }
  };
}

export default async function LocaleLayout({
  children,
  params
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  const messages = await getMessages();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Framebase",
    url: `${baseUrl}/${locale}`,
    potentialAction: {
      "@type": "SearchAction",
      target: `${baseUrl}/${locale}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string"
    }
  };

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <ThemeScript />
        <link rel="preconnect" href="https://openaccess-cdn.clevelandart.org" />
        <link rel="preconnect" href="https://thumb.wikimedia.org" />
        <link rel="preconnect" href="https://images.metmuseum.org" />
        <link rel="preconnect" href="https://images-assets.nasa.gov" />
        <link rel="dns-prefetch" href="https://api.openverse.org" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body>
        <NextIntlClientProvider messages={messages}>
          <QueryProvider>
            <AuthProvider>{children}</AuthProvider>
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

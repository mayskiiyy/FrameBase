import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppShell } from "@/components/navigation/AppShell";

export default async function LicensesPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "licenses" });

  const licenses = [
    { code: "CC0", summary: t("cc0") },
    { code: t("publicDomainName"), summary: t("publicDomain") },
    { code: "CC BY 4.0", summary: t("ccBy") },
    { code: "CC BY-SA 4.0", summary: t("ccBySa") },
    { code: "CC BY-NC 4.0", summary: t("ccByNc") },
    { code: t("nasaName"), summary: t("nasa") },
    { code: t("allRightsReservedName"), summary: t("allRightsReserved") }
  ];

  return (
    <AppShell>
      <h1 className="mb-4 text-2xl font-semibold">{t("title")}</h1>
      <div className="grid gap-3 md:grid-cols-2">
        {licenses.map((item) => (
          <div
            key={item.code}
            className="fb-fade-up rounded-2xl border p-4 transition-all duration-150 hover:border-[var(--fb-outline)]"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <h2 className="text-sm font-semibold">{item.code}</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
              {item.summary}
            </p>
          </div>
        ))}
      </div>
    </AppShell>
  );
}

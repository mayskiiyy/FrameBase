import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppShell } from "@/components/navigation/AppShell";
import { AuthGate } from "@/components/auth/AuthGate";

export default async function ToolsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "tools" });

  return (
    <AppShell>
      <AuthGate>
        <h1 className="mb-2 text-2xl font-semibold">{t("title")}</h1>
        <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
          {t("subtitle")}
        </p>
      </AuthGate>
    </AppShell>
  );
}

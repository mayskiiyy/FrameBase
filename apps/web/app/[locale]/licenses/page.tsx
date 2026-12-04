import { AppShell } from "@/components/navigation/AppShell";

const LICENSES = [
  { code: "CC0", summary: "Public domain dedication. Commercial use and modifications permitted." },
  { code: "Public Domain", summary: "Free of known copyright restrictions. Verify per-asset provenance." },
  { code: "CC BY 4.0", summary: "Commercial use and modifications permitted with author attribution." },
  { code: "CC BY-SA 4.0", summary: "Attribution required; adaptations must share the same license." },
  { code: "CC BY-NC 4.0", summary: "Non-commercial use only with attribution." },
  { code: "NASA Media Guidelines", summary: "Generally non-commercial/educational; no implied NASA endorsement." },
  { code: "All Rights Reserved", summary: "Viewing only on Framebase; third-party reuse requires permission." }
];

export default function LicensesPage() {
  return (
    <AppShell>
      <h1 className="mb-4 text-2xl font-semibold">Licenses</h1>
      <div className="grid gap-3 md:grid-cols-2">
        {LICENSES.map((item) => (
          <div
            key={item.code}
            className="rounded-2xl border p-4"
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

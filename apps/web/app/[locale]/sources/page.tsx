import { AppShell } from "@/components/navigation/AppShell";

const backendBase = (process.env.INTERNAL_API_URL || "http://127.0.0.1:8080").replace(/\/$/, "");

interface ProviderItem {
  id: string;
  name: string;
  enabled: boolean;
  approved: boolean;
  weight: number;
}

async function fetchProviders(): Promise<ProviderItem[]> {
  try {
    const res = await fetch(`${backendBase}/api/v1/providers`, { cache: "no-store" });
    if (!res.ok) return [];
    const data = (await res.json()) as { providers?: ProviderItem[] };
    return data.providers || [];
  } catch {
    return [];
  }
}

export default async function SourcesPage() {
  const providers = await fetchProviders();

  return (
    <AppShell>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold">Image Sources</h1>
        <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
          Live provider registry status from Framebase API.
        </p>
      </div>

      {providers.length === 0 ? (
        <div
          className="rounded-3xl border p-6 text-sm"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          Provider registry unavailable while backend API is offline.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {providers.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">{p.name}</h2>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor:
                      p.enabled && p.approved
                        ? "var(--fb-primary-container)"
                        : "var(--fb-surface-container)",
                    color:
                      p.enabled && p.approved
                        ? "var(--fb-on-primary-container)"
                        : "var(--fb-text-secondary)"
                  }}
                >
                  {p.enabled && p.approved ? "Active" : !p.approved ? "Approval Locked" : "Disabled"}
                </span>
              </div>
              <p className="mt-2 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                ID: {p.id} · Weight: {p.weight}
              </p>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}

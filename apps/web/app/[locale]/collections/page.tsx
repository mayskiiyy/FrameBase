import { AppShell } from "@/components/navigation/AppShell";

export default function CollectionsPage() {
  return (
    <AppShell>
      <h1 className="mb-2 text-2xl font-semibold">Collections</h1>
      <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
        Private and public curated image collections (Phase 9 Personal Library).
      </p>
    </AppShell>
  );
}

import { AppShell } from "@/components/navigation/AppShell";

export default function HistoryPage() {
  return (
    <AppShell>
      <h1 className="mb-2 text-2xl font-semibold">History</h1>
      <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
        Search, view, and download history controls (Phase 9 Personal Library).
      </p>
    </AppShell>
  );
}

import { AppShell } from "@/components/navigation/AppShell";

export default function ToolsPage() {
  return (
    <AppShell>
      <h1 className="mb-2 text-2xl font-semibold">Designer Tools</h1>
      <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
        Browser-based Convert, Compress, Palette, Background Removal, and Visual Search (Phase 11–12).
      </p>
    </AppShell>
  );
}

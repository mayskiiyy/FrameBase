"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  Activity,
  CheckCircle,
  ClipboardList,
  Database,
  Flag,
  HardDrive,
  Image as ImageIcon,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle
} from "lucide-react";
import type {
  AdminAuditEntry,
  AdminOverview,
  AdminReportItem
} from "@framebase/shared-types";
import { useAuth } from "@/components/auth/AuthProvider";
import { AdminUsersTab } from "@/components/admin/AdminUsersTab";
import { RoleBadge } from "@/components/admin/RoleBadge";

type TabId = "users" | "overview" | "moderation" | "reports" | "audit";

interface QueueItem {
  id: string;
  title: string;
  altText: string;
  previewUrl: string;
  licenseCode: string;
  username: string;
  displayName: string;
  tags: string;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

export function AdminConsole() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const { user, loading: authLoading, apiFetch } = useAuth();

  const isStaff = Boolean(
    user && (user.role === "moderator" || user.role === "admin" || user.role === "root")
  );
  const isAdmin = Boolean(user && (user.role === "admin" || user.role === "root"));

  const [tab, setTab] = useState<TabId>("overview");
  const [initializedTab, setInitializedTab] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  useEffect(() => {
    if (!authLoading && !initializedTab && user) {
      setTab(isAdmin ? "users" : "moderation");
      setInitializedTab(true);
    }
  }, [authLoading, initializedTab, isAdmin, user]);

  const loadOverview = useCallback(async () => {
    const res = await apiFetch("/api/v1/admin/overview");
    if (res.ok) {
      setOverview((await res.json()) as AdminOverview);
    }
  }, [apiFetch]);

  const loadQueue = useCallback(async () => {
    const res = await apiFetch("/api/v1/admin/moderation/queue");
    if (res.ok) {
      const data = (await res.json()) as { items?: QueueItem[] };
      setQueue(data.items || []);
    }
  }, [apiFetch]);

  const loadReports = useCallback(async () => {
    const res = await apiFetch("/api/v1/admin/reports");
    if (res.ok) {
      const data = (await res.json()) as { reports?: AdminReportItem[] };
      setReports(data.reports || []);
    }
  }, [apiFetch]);

  const loadAudit = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAudit(true);
    try {
      const res = await apiFetch("/api/v1/admin/audit?limit=100");
      if (res.ok) {
        const data = (await res.json()) as { items?: AdminAuditEntry[] };
        setAuditLogs(data.items || []);
      }
    } finally {
      setLoadingAudit(false);
    }
  }, [apiFetch, isAdmin]);

  useEffect(() => {
    if (!isStaff) return;
    void loadOverview();
    void loadQueue();
    void loadReports();
    if (isAdmin) void loadAudit();
  }, [isStaff, isAdmin, loadOverview, loadQueue, loadReports, loadAudit]);

  async function approveAsset(id: string) {
    const res = await apiFetch(`/api/v1/admin/moderation/${encodeURIComponent(id)}/approve`, {
      method: "POST"
    });
    if (res.ok) {
      await Promise.all([loadQueue(), loadOverview()]);
    }
  }

  async function rejectAsset(id: string) {
    const res = await apiFetch(`/api/v1/admin/moderation/${encodeURIComponent(id)}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason: rejectReasons[id] || t("defaultRejectReason") })
    });
    if (res.ok) {
      await Promise.all([loadQueue(), loadOverview()]);
    }
  }

  async function updateReport(id: string, status: "resolved" | "dismissed" | "open") {
    const res = await apiFetch(`/api/v1/admin/reports/${encodeURIComponent(id)}/resolve`, {
      method: "POST",
      body: JSON.stringify({ status, resolutionNote: reportNotes[id] || "" })
    });
    if (res.ok) {
      await Promise.all([loadReports(), loadOverview()]);
    }
  }

  if (!isStaff) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <div
          className="rounded-3xl border p-8 text-sm"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          {t("roleRequired")}
        </div>
      </div>
    );
  }

  const allTabs: Array<{ id: TabId; label: string; Icon: typeof Users; badge?: number; adminOnly?: boolean }> = [
    { id: "users", label: t("tabUsers"), Icon: Users, badge: overview?.totalUsers, adminOnly: true },
    { id: "overview", label: t("tabOverview"), Icon: LayoutDashboard },
    { id: "moderation", label: t("tabModeration"), Icon: ShieldCheck, badge: overview?.pendingModeration },
    { id: "reports", label: t("tabReports"), Icon: Flag, badge: overview?.openReports },
    { id: "audit", label: t("tabAudit"), Icon: ClipboardList, adminOnly: true }
  ];
  const tabs = allTabs.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold">{t("title")}</h1>
            {user && <RoleBadge role={user.role} />}
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            {t("subtitle")}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map(({ id, label, Icon, badge }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="inline-flex items-center gap-2 rounded-2xl border px-4 py-2 text-xs font-medium transition-all duration-150"
              style={{
                backgroundColor: active ? "var(--fb-primary)" : "var(--fb-surface)",
                borderColor: active ? "var(--fb-primary)" : "var(--fb-elevated-surface)",
                color: active ? "var(--fb-on-primary)" : "var(--fb-text-primary)"
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              {typeof badge === "number" && badge > 0 && (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: active ? "rgba(255,255,255,0.22)" : "var(--fb-surface-container)",
                    color: active ? "var(--fb-on-primary)" : "var(--fb-text-secondary)"
                  }}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tab === "users" && isAdmin && user && (
        <AdminUsersTab
          actorId={user.id}
          actorRole={user.role}
          apiFetch={apiFetch}
          onMutated={async () => {
            await Promise.all([loadOverview(), loadAudit()]);
          }}
        />
      )}

      {tab === "overview" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              title: t("statUsers"),
              value: overview?.totalUsers ?? "—",
              meta: overview
                ? t("statUsersMeta", { verified: overview.verifiedUsers, blocked: overview.blockedUsers })
                : "",
              Icon: Users
            },
            {
              title: t("statStaff"),
              value: overview ? overview.rootCount + overview.adminCount + overview.moderatorCount : "—",
              meta: overview
                ? t("statStaffMeta", {
                    root: overview.rootCount,
                    admin: overview.adminCount,
                    mod: overview.moderatorCount
                  })
                : "",
              Icon: ShieldCheck
            },
            {
              title: t("statModeration"),
              value: overview?.pendingModeration ?? "—",
              meta: overview ? t("statModerationMeta", { reports: overview.openReports }) : "",
              Icon: Flag
            },
            {
              title: t("statAssets"),
              value: overview?.publishedAssets ?? "—",
              meta: overview
                ? t("statAssetsMeta", {
                    total: overview.totalAssets,
                    collections: overview.totalCollections
                  })
                : "",
              Icon: ImageIcon
            },
            {
              title: t("statSessions"),
              value: overview?.activeSessions ?? "—",
              meta: t("statSessionsMeta"),
              Icon: Activity
            },
            {
              title: t("statStorage"),
              value: overview ? formatBytes(overview.totalStorageBytes) : "—",
              meta: overview
                ? t("statStorageMeta", {
                    used: formatBytes(overview.totalStorageBytes),
                    quota: formatBytes(overview.globalQuotaBytes)
                  })
                : "",
              Icon: HardDrive
            }
          ].map(({ title, value, meta, Icon }) => (
            <div
              key={title}
              className="rounded-3xl border p-5"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium" style={{ color: "var(--fb-text-secondary)" }}>
                  {title}
                </span>
                <Icon className="h-4 w-4" style={{ color: "var(--fb-primary)" }} />
              </div>
              <div className="mt-2 text-2xl font-semibold tracking-tight">{value}</div>
              {meta && (
                <div className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                  {meta}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "moderation" &&
        (queue.length === 0 ? (
          <div
            className="rounded-3xl border p-8 text-center text-xs"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)",
              color: "var(--fb-text-secondary)"
            }}
          >
            {t("emptyQueue")}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {queue.map((item) => (
              <div
                key={item.id}
                className="overflow-hidden rounded-3xl border"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <img
                  src={item.previewUrl}
                  alt={item.altText}
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="space-y-3 p-4 text-xs">
                  <div>
                    <h2 className="text-base font-semibold">{item.title}</h2>
                    <p style={{ color: "var(--fb-text-secondary)" }}>
                      @{item.username} · {item.licenseCode} · {item.tags}
                    </p>
                  </div>
                  <input
                    type="text"
                    placeholder={t("rejectPlaceholder")}
                    value={rejectReasons[item.id] || ""}
                    onChange={(e) =>
                      setRejectReasons((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    className="fb-input"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void approveAsset(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-medium"
                      style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
                    >
                      <CheckCircle className="h-4 w-4" />
                      <span>{t("approve")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void rejectAsset(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                      style={{ borderColor: "var(--fb-elevated-surface)", color: "var(--fb-error)" }}
                    >
                      <XCircle className="h-4 w-4" />
                      <span>{t("reject")}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}

      {tab === "reports" &&
        (reports.length === 0 ? (
          <div
            className="rounded-3xl border p-8 text-center text-xs"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)",
              color: "var(--fb-text-secondary)"
            }}
          >
            {t("emptyReports")}
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="space-y-3 rounded-3xl border p-4 text-xs"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{rep.reason}</span>
                    <Link
                      href={`/${locale}/image/${encodeURIComponent(rep.assetId)}`}
                      className="underline"
                      style={{ color: "var(--fb-primary)" }}
                    >
                      {rep.assetId}
                    </Link>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      rep.status === "open"
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                        : rep.status === "resolved"
                          ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                          : "bg-neutral-500/15 text-neutral-700 dark:text-neutral-300"
                    }`}
                  >
                    {rep.status === "open"
                      ? t("reportOpen")
                      : rep.status === "resolved"
                        ? t("reportResolved")
                        : t("reportDismissed")}
                  </span>
                </div>
                {rep.details && <p style={{ color: "var(--fb-text-secondary)" }}>{rep.details}</p>}
                {rep.resolutionNote && (
                  <p className="italic" style={{ color: "var(--fb-text-secondary)" }}>
                    {rep.resolutionNote}
                  </p>
                )}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    placeholder={t("reportNotePlaceholder")}
                    value={reportNotes[rep.id] || ""}
                    onChange={(e) =>
                      setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                    }
                    className="fb-input flex-1"
                  />
                  <div className="flex flex-wrap gap-2">
                    {rep.status !== "resolved" && (
                      <button
                        type="button"
                        onClick={() => void updateReport(rep.id, "resolved")}
                        className="rounded-xl px-3.5 py-2 font-medium"
                        style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
                      >
                        {t("resolveReport")}
                      </button>
                    )}
                    {rep.status !== "dismissed" && (
                      <button
                        type="button"
                        onClick={() => void updateReport(rep.id, "dismissed")}
                        className="rounded-xl border px-3.5 py-2 font-medium"
                        style={{ borderColor: "var(--fb-elevated-surface)" }}
                      >
                        {t("dismissReport")}
                      </button>
                    )}
                    {rep.status !== "open" && (
                      <button
                        type="button"
                        onClick={() => void updateReport(rep.id, "open")}
                        className="rounded-xl border px-3.5 py-2 font-medium"
                        style={{ borderColor: "var(--fb-elevated-surface)" }}
                      >
                        {t("reopenReport")}
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
                  {formatDateTime(rep.createdAt)}
                </div>
              </div>
            ))}
          </div>
        ))}

      {tab === "audit" && isAdmin && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void loadAudit()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium"
              style={{ borderColor: "var(--fb-elevated-surface)" }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingAudit ? "animate-spin" : ""}`} />
              <span>{t("refresh")}</span>
            </button>
          </div>
          {auditLogs.length === 0 ? (
            <div
              className="rounded-3xl border p-8 text-center text-xs"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)",
                color: "var(--fb-text-secondary)"
              }}
            >
              {t("noAudit")}
            </div>
          ) : (
            <div
              className="overflow-hidden rounded-3xl border"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead>
                    <tr
                      className="border-b text-[11px] font-semibold uppercase tracking-wide"
                      style={{
                        borderColor: "var(--fb-elevated-surface)",
                        color: "var(--fb-text-secondary)"
                      }}
                    >
                      <th className="px-4 py-3">{t("auditTime")}</th>
                      <th className="px-4 py-3">{t("auditActor")}</th>
                      <th className="px-4 py-3">{t("auditAction")}</th>
                      <th className="px-4 py-3">{t("auditTarget")}</th>
                      <th className="px-4 py-3">{t("auditDetails")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((entry) => (
                      <tr
                        key={entry.id}
                        className="border-b last:border-b-0"
                        style={{ borderColor: "var(--fb-elevated-surface)" }}
                      >
                        <td className="whitespace-nowrap px-4 py-3" style={{ color: "var(--fb-text-secondary)" }}>
                          {formatDateTime(entry.createdAt)}
                        </td>
                        <td className="px-4 py-3 font-medium">@{entry.actorUsername}</td>
                        <td className="px-4 py-3 font-mono text-[11px]">{entry.action}</td>
                        <td className="px-4 py-3 font-mono text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
                          {entry.targetType}:{entry.targetId.slice(0, 12)}
                        </td>
                        <td className="max-w-sm truncate px-4 py-3 font-mono text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
                          <span className="inline-flex items-center gap-1">
                            <Database className="h-3 w-3 shrink-0" />
                            <span>{JSON.stringify(entry.details)}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

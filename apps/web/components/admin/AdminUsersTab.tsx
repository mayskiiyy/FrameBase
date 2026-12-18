"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Settings2
} from "lucide-react";
import type { AdminUsersListResponse, AdminUserSummary } from "@framebase/shared-types";
import { RoleBadge } from "@/components/admin/RoleBadge";
import { AdminUserDrawer } from "@/components/admin/AdminUserDrawer";
import { CustomSelect } from "@/components/ui/CustomSelect";

interface AdminUsersTabProps {
  actorId: string;
  actorRole: string;
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onMutated: () => Promise<void>;
}

const PAGE_SIZE = 25;

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString();
}

export function AdminUsersTab({ actorId, actorRole, apiFetch, onMutated }: AdminUsersTabProps) {
  const t = useTranslations("admin");
  const locale = useLocale();

  const [queryInput, setQueryInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<AdminUserSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (appliedQuery.trim()) params.set("q", appliedQuery.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String(page * PAGE_SIZE));
      const res = await apiFetch(`/api/v1/admin/users?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as AdminUsersListResponse;
      setItems(data.items || []);
      setTotal(data.total || 0);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, appliedQuery, roleFilter, statusFilter, page]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPage(0);
    setAppliedQuery(queryInput);
  }

  return (
    <div className="space-y-4">
      <div
        className="flex flex-col gap-3 rounded-3xl border p-4 lg:flex-row lg:items-center lg:justify-between"
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: "var(--fb-elevated-surface)"
        }}
      >
        <form onSubmit={handleSearchSubmit} className="flex flex-1 items-center gap-2">
          <div
            className="flex flex-1 items-center gap-2 rounded-xl border px-3 py-2"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <Search className="h-4 w-4 shrink-0" style={{ color: "var(--fb-text-secondary)" }} />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => {
                setQueryInput(e.target.value);
                if (e.target.value === "" && appliedQuery !== "") {
                  setPage(0);
                  setAppliedQuery("");
                }
              }}
              placeholder={t("searchUsersPlaceholder")}
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
          <button
            type="submit"
            className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-medium"
            style={{
              backgroundColor: "var(--fb-primary)",
              color: "var(--fb-on-primary)"
            }}
          >
            <Search className="h-4 w-4" />
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <CustomSelect
            ariaLabel={t("colRole")}
            value={roleFilter}
            onChange={(v) => {
              setPage(0);
              setRoleFilter(v);
            }}
            options={[
              { value: "", label: t("filterAllRoles") },
              { value: "root", label: t("roleRoot") },
              { value: "admin", label: t("roleAdmin") },
              { value: "moderator", label: t("roleModerator") },
              { value: "user", label: t("roleUser") }
            ]}
          />
          <CustomSelect
            ariaLabel={t("colStatus")}
            value={statusFilter}
            onChange={(v) => {
              setPage(0);
              setStatusFilter(v);
            }}
            options={[
              { value: "", label: t("filterAllStatuses") },
              { value: "active", label: t("statusActive") },
              { value: "blocked", label: t("statusBlocked") },
              { value: "verified", label: t("statusVerified") },
              { value: "unverified", label: t("statusUnverified") }
            ]}
          />
          <button
            type="button"
            onClick={() => void loadUsers()}
            aria-label={t("refresh")}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
            style={{ borderColor: "var(--fb-elevated-surface)" }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">{t("refresh")}</span>
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between px-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
        <span>{t("usersCount", { count: total })}</span>
        {totalPages > 1 && <span>{t("pageMeta", { page: page + 1, pages: totalPages })}</span>}
      </div>

      {items.length === 0 && !loading ? (
        <div
          className="rounded-3xl border p-8 text-center text-xs"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)",
            color: "var(--fb-text-secondary)"
          }}
        >
          {t("emptyUsers")}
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
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr
                  className="border-b text-[11px] font-semibold uppercase tracking-wide"
                  style={{
                    borderColor: "var(--fb-elevated-surface)",
                    color: "var(--fb-text-secondary)"
                  }}
                >
                  <th className="px-4 py-3">{t("colUser")}</th>
                  <th className="px-4 py-3">{t("colRole")}</th>
                  <th className="px-4 py-3">{t("colStatus")}</th>
                  <th className="px-4 py-3">{t("colActivity")}</th>
                  <th className="px-4 py-3">{t("colCreated")}</th>
                  <th className="px-4 py-3 text-right">{t("colActions")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((u) => (
                  <tr
                    key={u.id}
                    className="border-b transition-colors last:border-b-0 hover:bg-[var(--fb-surface-container)]/50"
                    style={{ borderColor: "var(--fb-elevated-surface)" }}
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/${locale}/@${u.username}`}
                            className="font-semibold hover:underline"
                          >
                            {u.displayName}
                          </Link>
                          {u.id === actorId && (
                            <span
                              className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: "var(--fb-surface-container)",
                                color: "var(--fb-text-secondary)"
                              }}
                            >
                              {t("youBadge")}
                            </span>
                          )}
                        </div>
                        <span style={{ color: "var(--fb-text-secondary)" }}>
                          @{u.username} · {u.email}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {u.isBlocked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-300">
                            <Ban className="h-3 w-3" />
                            {t("statusBlocked")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            {t("statusActive")}
                          </span>
                        )}
                        {!u.emailVerified && (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                            {t("statusUnverified")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3" style={{ color: "var(--fb-text-secondary)" }}>
                      {t("sessionsCount", { count: u.activeSessions })} ·{" "}
                      {t("photosCount", { count: u.photoCount })}
                    </td>
                    <td className="px-4 py-3" style={{ color: "var(--fb-text-secondary)" }}>
                      {formatShortDate(u.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedUserId(u.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                        style={{ borderColor: "var(--fb-elevated-surface)" }}
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        <span>{t("manage")}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={page <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium disabled:opacity-40"
            style={{ borderColor: "var(--fb-elevated-surface)" }}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>{t("prevPage")}</span>
          </button>
          <button
            type="button"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium disabled:opacity-40"
            style={{ borderColor: "var(--fb-elevated-surface)" }}
          >
            <span>{t("nextPage")}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {selectedUserId && (
        <AdminUserDrawer
          userId={selectedUserId}
          actorId={actorId}
          actorRole={actorRole}
          apiFetch={apiFetch}
          onClose={() => setSelectedUserId(null)}
          onUpdated={async () => {
            await loadUsers();
            await onMutated();
          }}
        />
      )}
    </div>
  );
}

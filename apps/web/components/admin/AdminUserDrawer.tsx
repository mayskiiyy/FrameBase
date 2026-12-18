"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Ban,
  CheckCircle2,
  KeyRound,
  LogOut,
  Trash2,
  X
} from "lucide-react";
import type {
  AdminAuditEntry,
  AdminUserDetailResponse,
  AdminUserSession,
  AdminUserSummary,
  UserRole
} from "@framebase/shared-types";
import { RoleBadge } from "@/components/admin/RoleBadge";
import { CustomSelect } from "@/components/ui/CustomSelect";

interface AdminUserDrawerProps {
  userId: string;
  actorId: string;
  actorRole: string;
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminUserDrawer({
  userId,
  actorId,
  actorRole,
  apiFetch,
  onClose,
  onUpdated
}: AdminUserDrawerProps) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<AdminUserSummary | null>(null);
  const [profile, setProfile] = useState({ bio: "", location: "", website: "" });
  const [sessions, setSessions] = useState<AdminUserSession[]>([]);
  const [audit, setAudit] = useState<AdminAuditEntry[]>([]);

  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<UserRole>("user");
  const [emailVerified, setEmailVerified] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(userId)}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setNotice({ kind: "err", text: t("actionFailed", { message: body?.error?.message || String(res.status) }) });
        return;
      }
      const data = (await res.json()) as AdminUserDetailResponse;
      setDetail(data.user);
      setProfile(data.profile || { bio: "", location: "", website: "" });
      setSessions(data.sessions || []);
      setAudit(data.audit || []);
      setDisplayName(data.user.displayName);
      setRole(data.user.role);
      setEmailVerified(data.user.emailVerified);
      setIsBlocked(data.user.isBlocked);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, t, userId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const isSelf = detail?.id === actorId;
  const actorIsRoot = actorRole === "root";
  const targetIsPrivileged = detail?.role === "admin" || detail?.role === "root";
  const canManage = Boolean(detail && (isSelf || actorIsRoot || !targetIsPrivileged));

  const roleOptions = actorIsRoot
    ? [
        { value: "user", label: t("roleUser") },
        { value: "moderator", label: t("roleModerator") },
        { value: "admin", label: t("roleAdmin") },
        { value: "root", label: t("roleRoot") }
      ]
    : [
        { value: "user", label: t("roleUser") },
        { value: "moderator", label: t("roleModerator") }
      ];

  async function extractError(res: Response) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    return body?.error?.message || String(res.status);
  }

  async function saveChanges(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        displayName: displayName.trim(),
        emailVerified
      };
      if (!isSelf && canManage) {
        payload.role = role;
        payload.isBlocked = isBlocked;
      }
      const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(detail.id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        setNotice({ kind: "err", text: t("actionFailed", { message: await extractError(res) }) });
        return;
      }
      setNotice({ kind: "ok", text: t("accountSaved") });
      await loadDetail();
      await onUpdated();
    } finally {
      setSaving(false);
    }
  }

  async function revokeSessions() {
    if (!detail) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(detail.id)}/revoke-sessions`, {
        method: "POST"
      });
      if (!res.ok) {
        setNotice({ kind: "err", text: t("actionFailed", { message: await extractError(res) }) });
        return;
      }
      setNotice({ kind: "ok", text: t("sessionsRevoked") });
      await loadDetail();
      await onUpdated();
    } finally {
      setSaving(false);
    }
  }

  async function resetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    if (newPassword.length < 8) {
      setNotice({ kind: "err", text: t("passwordTooShort") });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(detail.id)}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword })
      });
      if (!res.ok) {
        setNotice({ kind: "err", text: t("actionFailed", { message: await extractError(res) }) });
        return;
      }
      setNewPassword("");
      setNotice({ kind: "ok", text: t("passwordResetSuccess") });
      await loadDetail();
      await onUpdated();
    } finally {
      setSaving(false);
    }
  }

  async function deleteAccount() {
    if (!detail) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/v1/admin/users/${encodeURIComponent(detail.id)}`, {
        method: "DELETE"
      });
      if (!res.ok) {
        setNotice({ kind: "err", text: t("actionFailed", { message: await extractError(res) }) });
        setConfirmDelete(false);
        return;
      }
      await onUpdated();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("drawerTitle")}
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l shadow-2xl"
        style={{
          backgroundColor: "var(--fb-bg)",
          borderColor: "var(--fb-elevated-surface)"
        }}
      >
        <div
          className="sticky top-0 z-10 flex items-center justify-between border-b px-6 py-4 backdrop-blur-md"
          style={{
            backgroundColor: "color-mix(in srgb, var(--fb-surface) 92%, transparent)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">{t("drawerTitle")}</h2>
            {detail && (
              <p className="truncate text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                @{detail.username} · {detail.email}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors hover:bg-[var(--fb-surface-container)]"
            style={{ borderColor: "var(--fb-elevated-surface)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 p-6">
          {notice && (
            <div
              className={`rounded-2xl border px-4 py-3 text-xs font-medium ${
                notice.kind === "ok"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
              }`}
            >
              {notice.text}
            </div>
          )}

          {loading || !detail ? (
            <div className="py-12 text-center text-sm" style={{ color: "var(--fb-text-secondary)" }}>
              {tc("loading")}
            </div>
          ) : (
            <>
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{detail.displayName}</span>
                    <RoleBadge role={detail.role} />
                    {isSelf && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: "var(--fb-surface-container)",
                          color: "var(--fb-text-secondary)"
                        }}
                      >
                        {t("youBadge")}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                    <span>{t("photosCount", { count: detail.photoCount })}</span>
                    <span>{formatBytes(detail.storageBytes)}</span>
                    <span>{t("sessionsCount", { count: detail.activeSessions })}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {detail.emailVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      {t("statusVerified")}
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                      {t("statusUnverified")}
                    </span>
                  )}
                  {detail.isBlocked && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-300">
                      <Ban className="h-3 w-3" />
                      {t("statusBlocked")}
                    </span>
                  )}
                </div>
              </div>

              {(profile.bio || profile.location || profile.website) && (
                <div
                  className="grid gap-2 rounded-2xl border p-4 text-xs"
                  style={{
                    backgroundColor: "var(--fb-surface)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                >
                  {profile.bio && (
                    <div>
                      <span className="font-medium" style={{ color: "var(--fb-text-secondary)" }}>
                        {t("profileBio")}:{" "}
                      </span>
                      <span>{profile.bio}</span>
                    </div>
                  )}
                  {profile.location && (
                    <div>
                      <span className="font-medium" style={{ color: "var(--fb-text-secondary)" }}>
                        {t("profileLocation")}:{" "}
                      </span>
                      <span>{profile.location}</span>
                    </div>
                  )}
                  {profile.website && (
                    <div>
                      <span className="font-medium" style={{ color: "var(--fb-text-secondary)" }}>
                        {t("profileWebsite")}:{" "}
                      </span>
                      <a
                        href={profile.website}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                        style={{ color: "var(--fb-primary)" }}
                      >
                        {profile.website}
                      </a>
                    </div>
                  )}
                </div>
              )}

              <form
                onSubmit={(e) => void saveChanges(e)}
                className="space-y-4 rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <div className="space-y-1.5">
                  <label className="text-xs font-medium" style={{ color: "var(--fb-text-secondary)" }}>
                    {t("displayNameLabel")}
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    disabled={!canManage || saving}
                    className="fb-input"
                  />
                </div>

                {!isSelf && canManage && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium" style={{ color: "var(--fb-text-secondary)" }}>
                      {t("roleLabel")}
                    </label>
                    <div>
                      <CustomSelect
                        ariaLabel={t("roleLabel")}
                        value={role}
                        options={roleOptions}
                        onChange={(v) => setRole(v as UserRole)}
                      />
                    </div>
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  <label
                    className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--fb-surface-container)",
                      borderColor: "var(--fb-elevated-surface)"
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={emailVerified}
                      disabled={!canManage || saving}
                      onChange={(e) => setEmailVerified(e.target.checked)}
                      className="h-4 w-4 accent-[var(--fb-primary)]"
                    />
                    <span>{t("emailVerifiedLabel")}</span>
                  </label>

                  <label
                    className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--fb-surface-container)",
                      borderColor: "var(--fb-elevated-surface)"
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isBlocked}
                      disabled={isSelf || !canManage || saving}
                      onChange={(e) => setIsBlocked(e.target.checked)}
                      className="h-4 w-4 accent-[var(--fb-error)]"
                    />
                    <span>{t("blockedLabel")}</span>
                  </label>
                </div>

                {isSelf && (
                  <p className="text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
                    {t("selfProtectionHint")}
                  </p>
                )}
                {!isSelf && !canManage && (
                  <p className="text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
                    {t("rootOnlyHint")}
                  </p>
                )}

                {canManage && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold transition-all hover:brightness-110 disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--fb-primary)",
                      color: "var(--fb-on-primary)"
                    }}
                  >
                    {t("saveAccount")}
                  </button>
                )}
              </form>

              <div
                className="space-y-3 rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold">
                    {t("sessionsTitle", { count: sessions.length })}
                  </h3>
                  {canManage && sessions.length > 0 && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void revokeSessions()}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                      style={{
                        borderColor: "var(--fb-elevated-surface)",
                        color: "var(--fb-error)"
                      }}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{t("revokeAllSessions")}</span>
                    </button>
                  )}
                </div>
                {sessions.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                    {t("noSessions")}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sessions.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-xl px-3 py-2 text-[11px]"
                        style={{ backgroundColor: "var(--fb-surface-container)" }}
                      >
                        <div className="truncate font-medium">{s.userAgent || s.id}</div>
                        <div style={{ color: "var(--fb-text-secondary)" }}>
                          {formatDate(s.createdAt)} → {formatDate(s.expiresAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {canManage && (
                <form
                  onSubmit={(e) => void resetPassword(e)}
                  className="space-y-3 rounded-2xl border p-4"
                  style={{
                    backgroundColor: "var(--fb-surface)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                >
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>{t("resetPasswordTitle")}</span>
                  </h3>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t("resetPasswordPlaceholder")}
                      disabled={saving}
                      className="fb-input flex-1"
                    />
                    <button
                      type="submit"
                      disabled={saving || newPassword.length === 0}
                      className="shrink-0 rounded-xl border px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)] disabled:opacity-50"
                      style={{ borderColor: "var(--fb-elevated-surface)" }}
                    >
                      {t("resetPasswordButton")}
                    </button>
                  </div>
                </form>
              )}

              <div
                className="space-y-2.5 rounded-2xl border p-4"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <h3 className="text-xs font-semibold">{t("userAuditTitle")}</h3>
                {audit.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                    {t("noAudit")}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {audit.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl px-3 py-2 text-[11px]"
                        style={{ backgroundColor: "var(--fb-surface-container)" }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{entry.action}</span>
                          <span style={{ color: "var(--fb-text-secondary)" }}>
                            {formatDate(entry.createdAt)}
                          </span>
                        </div>
                        <div style={{ color: "var(--fb-text-secondary)" }}>
                          @{entry.actorUsername} · {JSON.stringify(entry.details)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {!isSelf && canManage && (
                <div className="space-y-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-4">
                  <h3 className="text-xs font-semibold text-red-700 dark:text-red-300">
                    {t("dangerZone")}
                  </h3>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 px-3.5 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-500/10 dark:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t("deleteAccount")}</span>
                    </button>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      <p className="text-red-700 dark:text-red-300">
                        {t("confirmDelete", { username: detail.username })}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void deleteAccount()}
                          className="rounded-xl bg-red-600 px-3.5 py-2 font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                        >
                          {tc("delete")}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmDelete(false)}
                          className="rounded-xl border px-3.5 py-2 font-medium"
                          style={{ borderColor: "var(--fb-elevated-surface)" }}
                        >
                          {tc("cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

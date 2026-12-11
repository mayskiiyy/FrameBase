"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { CheckCircle2, UploadCloud, X } from "lucide-react";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth } from "@/components/auth/AuthProvider";

interface UploadedDraft {
  uploadId: string;
  filename: string;
  previewUrl: string;
  width: number;
  height: number;
  palette: string[];
  title: string;
  altText: string;
  description: string;
  tags: string;
  licenseCode: string;
  rightsConfirmed: boolean;
}

const LICENSE_CODES = [
  { code: "cc-by", key: "ccBy" },
  { code: "cc0", key: "cc0" },
  { code: "cc-by-sa", key: "ccBySa" },
  { code: "cc-by-nc", key: "ccByNc" },
  { code: "all-rights-reserved", key: "allRightsReserved" }
] as const;

export default function UploadPage() {
  const locale = useLocale();
  const t = useTranslations("upload");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { user, loading, apiFetch } = useAuth();
  const [items, setItems] = useState<UploadedDraft[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || !user) return;
    setError("");
    const files = Array.from(fileList).slice(0, 10);
    setUploading(true);
    try {
      for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        const res = await apiFetch("/api/v1/uploads", {
          method: "POST",
          body: form
        });
        const data = (await res.json()) as {
          uploadId?: string;
          width?: number;
          height?: number;
          palette?: string[];
          variants?: { label: string; url: string }[];
          error?: { message?: string };
        };
        if (!res.ok || !data.uploadId) {
          setError(data.error?.message || t("uploadFailed", { name: file.name }));
          continue;
        }
        const preview =
          data.variants?.find((v) => v.label === "small")?.url ||
          data.variants?.find((v) => v.label === "thumb")?.url ||
          data.variants?.[0]?.url ||
          "";
        const baseName = file.name.replace(/\.[^.]+$/, "");
        setItems((prev) => [
          ...prev,
          {
            uploadId: data.uploadId!,
            filename: file.name,
            previewUrl: preview,
            width: data.width || 0,
            height: data.height || 0,
            palette: data.palette || [],
            title: baseName,
            altText: baseName,
            description: "",
            tags: "",
            licenseCode: "cc-by",
            rightsConfirmed: false
          }
        ]);
      }
    } finally {
      setUploading(false);
    }
  }

  async function saveOrSubmit(item: UploadedDraft, submit: boolean) {
    setError("");
    setSubmittingId(item.uploadId);
    try {
      const res = await apiFetch("/api/v1/photos", {
        method: "POST",
        body: JSON.stringify({
          uploadId: item.uploadId,
          title: item.title,
          altText: item.altText,
          description: item.description,
          tags: item.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          licenseCode: item.licenseCode,
          rightsConfirmed: item.rightsConfirmed,
          submit
        })
      });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setError(data.error?.message || t("publishFailed"));
        return;
      }
      setItems((prev) => prev.filter((x) => x.uploadId !== item.uploadId));
      router.push(`/${locale}/studio`);
    } finally {
      setSubmittingId(null);
    }
  }

  async function discardUpload(uploadId: string) {
    await apiFetch(`/api/v1/uploads/${encodeURIComponent(uploadId)}`, { method: "DELETE" });
    setItems((prev) => prev.filter((x) => x.uploadId !== uploadId));
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            {t("subtitle")}
          </p>
        </div>

        {loading ? null : !user ? (
          <div
            className="rounded-3xl border p-8 text-center"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <p className="text-sm font-medium">{t("signInPrompt")}</p>
            <Link
              href={`/${locale}/login`}
              className="mt-3 inline-block rounded-xl px-4 py-2 text-xs font-medium"
              style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
            >
              {tCommon("signIn")}
            </Link>
          </div>
        ) : (
          <>
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFiles(e.dataTransfer.files);
              }}
              className="flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-10 text-center transition-colors hover:border-[var(--fb-primary)]"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-outline)"
              }}
            >
              <UploadCloud className="mb-3 h-9 w-9" style={{ color: "var(--fb-primary)" }} />
              <span className="text-sm font-medium">
                {uploading ? t("processing") : t("dropzone")}
              </span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleFiles(e.target.files)}
              />
            </label>

            {error && (
              <p className="text-xs font-medium" style={{ color: "var(--fb-error)" }}>
                {error}
              </p>
            )}

            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.uploadId}
                  className="grid gap-5 rounded-3xl border p-5 md:grid-cols-[220px_1fr]"
                  style={{
                    backgroundColor: "var(--fb-surface)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                >
                  <div className="space-y-2">
                    <img
                      src={item.previewUrl}
                      alt={item.altText}
                      className="w-full rounded-2xl object-cover"
                    />
                    <p className="text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
                      {item.width} × {item.height}
                    </p>
                    <div className="flex gap-1">
                      {item.palette.map((hex) => (
                        <span
                          key={hex}
                          title={hex}
                          className="h-4 w-4 rounded-full border"
                          style={{ backgroundColor: hex, borderColor: "var(--fb-elevated-surface)" }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--fb-primary)" }}>
                        <CheckCircle2 className="h-4 w-4" />
                        {t("readyForDetails")}
                      </span>
                      <button
                        type="button"
                        onClick={() => void discardUpload(item.uploadId)}
                        className="rounded-lg p-1 transition-colors hover:bg-[var(--fb-surface-container)]"
                        aria-label={t("discard")}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium">{t("titleLabel")}</label>
                        <input
                          type="text"
                          maxLength={120}
                          value={item.title}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) => (x.uploadId === item.uploadId ? { ...x, title: e.target.value } : x))
                            )
                          }
                          className="fb-input text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">{t("altLabel")}</label>
                        <input
                          type="text"
                          maxLength={240}
                          value={item.altText}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) => (x.uploadId === item.uploadId ? { ...x, altText: e.target.value } : x))
                            )
                          }
                          className="fb-input text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium">{t("descriptionLabel")}</label>
                      <textarea
                        rows={2}
                        maxLength={3000}
                        value={item.description}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.uploadId === item.uploadId ? { ...x, description: e.target.value } : x
                            )
                          )
                        }
                        className="fb-input text-xs"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium">{t("tagsLabel")}</label>
                        <input
                          type="text"
                          value={item.tags}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) => (x.uploadId === item.uploadId ? { ...x, tags: e.target.value } : x))
                            )
                          }
                          placeholder={t("tagsPlaceholder")}
                          className="fb-input text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">{t("licenseLabel")}</label>
                        <select
                          value={item.licenseCode}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.uploadId === item.uploadId ? { ...x, licenseCode: e.target.value } : x
                              )
                            )
                          }
                          className="fb-input text-xs"
                        >
                          {LICENSE_CODES.map((l) => (
                            <option key={l.code} value={l.code}>
                              {t(`licenses.${l.key}`)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={item.rightsConfirmed}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.uploadId === item.uploadId ? { ...x, rightsConfirmed: e.target.checked } : x
                            )
                          )
                        }
                      />
                      <span>{t("rightsConfirm")}</span>
                    </label>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submittingId === item.uploadId}
                        onClick={() => void saveOrSubmit(item, false)}
                        className="rounded-xl border px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                        style={{ borderColor: "var(--fb-elevated-surface)" }}
                      >
                        {t("saveDraft")}
                      </button>
                      <button
                        type="button"
                        disabled={submittingId === item.uploadId}
                        onClick={() => void saveOrSubmit(item, true)}
                        className="rounded-xl px-4 py-2 text-xs font-medium transition-opacity hover:opacity-90"
                        style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
                      >
                        {t("submitModeration")}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

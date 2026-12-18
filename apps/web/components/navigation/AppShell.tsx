"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Bookmark,
  Compass,
  Database,
  FolderHeart,
  Grid,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  Users,
  Wrench
} from "lucide-react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LocaleSwitcher } from "@/components/navigation/LocaleSwitcher";
import { useAuth } from "@/components/auth/AuthProvider";
import { FramebaseLogo } from "@/components/brand/FramebaseLogo";
import {
  readStoredSidebarCollapsed,
  writeStoredSidebarCollapsed
} from "@/components/preferences/preferences";

interface AppShellProps {
  children: ReactNode;
  initialQuery?: string;
  onSearchSubmit?: (query: string) => void;
}

export function AppShell({ children, initialQuery = "", onSearchSubmit }: AppShellProps) {
  const t = useTranslations();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    setCollapsed(readStoredSidebarCollapsed());
  }, []);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      writeStoredSidebarCollapsed(next);
      return next;
    });
  }

  const navItems = [
    { href: `/${locale}`, label: t("nav.discover"), Icon: Compass, authOnly: false },
    { href: `/${locale}/explore`, label: t("nav.explore"), Icon: Grid, authOnly: false },
    { href: `/${locale}/following`, label: t("nav.following"), Icon: Users, authOnly: true },
    { href: `/${locale}/favorites`, label: t("nav.favorites"), Icon: Bookmark, authOnly: true },
    { href: `/${locale}/collections`, label: t("nav.collections"), Icon: FolderHeart, authOnly: true },
    { href: `/${locale}/history`, label: t("nav.history"), Icon: History, authOnly: true },
    { href: `/${locale}/tools`, label: t("nav.tools"), Icon: Wrench, authOnly: true }
  ].filter((item) => !item.authOnly || Boolean(user));

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit(query);
    } else {
      router.push(`/${locale}/search?q=${encodeURIComponent(query.trim())}`);
    }
  }

  return (
    <div className="flex min-h-screen">
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col overflow-y-auto border-r transition-[width] duration-150 md:flex ${
          collapsed ? "w-[72px]" : "w-[240px]"
        }`}
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: "var(--fb-elevated-surface)"
        }}
      >
        <div
          className={`flex items-center ${
            collapsed ? "flex-col gap-2 py-3" : "h-16 justify-between px-4"
          }`}
        >
          <Link
            href={`/${locale}`}
            title={t("brand.name")}
            className="group flex items-center gap-2.5 overflow-hidden"
          >
            <FramebaseLogo size={collapsed ? 32 : 36} className="group-hover:scale-105" />
            {!collapsed && (
              <span className="text-base font-semibold tracking-tight transition-colors group-hover:text-[var(--fb-primary)]">
                {t("brand.name")}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={t("nav.collapse")}
            title={t("nav.collapse")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-[var(--fb-surface-container)] hover:text-[var(--fb-text-primary)] active:scale-95"
            style={{ color: "var(--fb-text-secondary)" }}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-2.5 py-3">
          {navItems.map(({ href, label, Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                className={`group flex items-center rounded-xl py-2.5 text-sm font-medium transition-colors duration-150 hover:bg-[var(--fb-surface-container)] active:scale-[0.98] ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                }`}
                style={{
                  backgroundColor: active ? "var(--fb-primary-container)" : undefined,
                  color: active ? "var(--fb-on-primary-container)" : "var(--fb-text-primary)"
                }}
              >
                <Icon className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110" />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-1 border-t p-2.5 text-xs" style={{ borderColor: "var(--fb-elevated-surface)" }}>
          {user && (
            <>
              <Link
                href={`/${locale}/studio`}
                title={collapsed ? t("nav.studio") : undefined}
                className={`flex items-center rounded-xl py-2 transition-colors hover:bg-[var(--fb-surface-container)] ${
                  collapsed ? "justify-center px-0" : "gap-2.5 px-3"
                }`}
                style={{ color: "var(--fb-text-primary)" }}
              >
                <LayoutDashboard className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{t("nav.studio")}</span>}
              </Link>
              <Link
                href={`/${locale}/notifications`}
                title={collapsed ? t("nav.notifications") : undefined}
                className={`flex items-center rounded-xl py-2 transition-colors hover:bg-[var(--fb-surface-container)] ${
                  collapsed ? "justify-center px-0" : "gap-2.5 px-3"
                }`}
                style={{ color: "var(--fb-text-primary)" }}
              >
                <Bell className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{t("nav.notifications")}</span>}
              </Link>
              {(user.role === "moderator" || user.role === "admin" || user.role === "root") && (
                <Link
                  href={`/${locale}/admin`}
                  title={collapsed ? (user.role === "moderator" ? t("nav.moderation") : t("nav.admin")) : undefined}
                  className={`flex items-center rounded-xl py-2 transition-colors hover:bg-[var(--fb-surface-container)] ${
                    collapsed ? "justify-center px-0" : "gap-2.5 px-3"
                  }`}
                  style={{
                    backgroundColor: pathname === `/${locale}/admin` ? "var(--fb-primary-container)" : "transparent",
                    color: pathname === `/${locale}/admin` ? "var(--fb-on-primary-container)" : "var(--fb-primary)"
                  }}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{user.role === "moderator" ? t("nav.moderation") : t("nav.admin")}</span>}
                </Link>
              )}
            </>
          )}
          <Link
            href={`/${locale}/settings`}
            title={collapsed ? t("nav.settings") : undefined}
            className={`flex items-center rounded-xl py-2 transition-colors hover:bg-[var(--fb-surface-container)] ${
              collapsed ? "justify-center px-0" : "gap-2.5 px-3"
            }`}
            style={{
              backgroundColor: pathname === `/${locale}/settings` ? "var(--fb-primary-container)" : "transparent",
              color: pathname === `/${locale}/settings` ? "var(--fb-on-primary-container)" : "var(--fb-text-secondary)"
            }}
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{t("nav.settings")}</span>}
          </Link>
          <Link
            href={`/${locale}/sources`}
            title={collapsed ? t("nav.sources") : undefined}
            className={`flex items-center rounded-xl py-2 transition-colors hover:bg-[var(--fb-surface-container)] ${
              collapsed ? "justify-center px-0" : "gap-2.5 px-3"
            }`}
            style={{
              backgroundColor: pathname === `/${locale}/sources` ? "var(--fb-primary-container)" : "transparent",
              color: pathname === `/${locale}/sources` ? "var(--fb-on-primary-container)" : "var(--fb-text-secondary)"
            }}
          >
            <Database className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{t("nav.sources")}</span>}
          </Link>
          <Link
            href={`/${locale}/licenses`}
            title={collapsed ? t("nav.licenses") : undefined}
            className={`flex items-center rounded-xl py-2 transition-colors hover:bg-[var(--fb-surface-container)] ${
              collapsed ? "justify-center px-0" : "gap-2.5 px-3"
            }`}
            style={{
              backgroundColor: pathname === `/${locale}/licenses` ? "var(--fb-primary-container)" : "transparent",
              color: pathname === `/${locale}/licenses` ? "var(--fb-on-primary-container)" : "var(--fb-text-secondary)"
            }}
          >
            <Scale className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{t("nav.licenses")}</span>}
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <header
          className="sticky top-0 z-30 border-b px-4 py-3 backdrop-blur-md sm:px-6"
          style={{
            backgroundColor: "color-mix(in srgb, var(--fb-bg) 88%, transparent)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <div className="flex items-center gap-3">
            <form
              onSubmit={submitSearch}
              className="flex flex-1 items-center gap-2 rounded-2xl border px-3.5 py-2 transition-all duration-150 hover:border-[var(--fb-outline)] focus-within:border-[var(--fb-primary)] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--fb-primary)_16%,transparent)]"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <Search className="h-4 w-4 shrink-0" style={{ color: "var(--fb-text-secondary)" }} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("search.placeholder")}
                className="w-full bg-transparent text-sm outline-none"
              />
              {user && (
                <Link
                  href={`/${locale}/tools`}
                  aria-label={t("search.visualSearch")}
                  className="hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-medium transition-all duration-150 hover:brightness-110 active:scale-[0.97] sm:inline-flex"
                  style={{
                    backgroundColor: "var(--fb-primary-container)",
                    color: "var(--fb-on-primary-container)"
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{t("search.visualSearch")}</span>
                </Link>
              )}
            </form>

            <Link
              href={`/${locale}/upload`}
              className="hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-medium transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] sm:inline-flex"
              style={{
                backgroundColor: "var(--fb-primary)",
                color: "var(--fb-on-primary)"
              }}
            >
              <Upload className="h-4 w-4" />
              <span>{t("nav.upload")}</span>
            </Link>

            {user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href={`/${locale}/@${user.username}`}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--fb-surface)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                >
                  <User className="h-3.5 w-3.5" />
                  <span>@{user.username}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label={t("nav.logout")}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: "var(--fb-surface)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link
                href={`/${locale}/login`}
                className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium transition-all duration-150 hover:border-[var(--fb-outline)] hover:bg-[var(--fb-surface-container)] active:scale-[0.98] sm:inline-flex"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{t("nav.signIn")}</span>
              </Link>
            )}

            <LocaleSwitcher />
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-4 sm:px-6">{children}</main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t py-1.5 md:hidden"
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: "var(--fb-elevated-surface)"
        }}
      >
        {[
          { href: `/${locale}`, label: t("nav.discover"), Icon: Compass },
          { href: `/${locale}/search`, label: t("search.submit"), Icon: Search },
          user
            ? { href: `/${locale}/favorites`, label: t("nav.favorites"), Icon: Bookmark }
            : { href: `/${locale}/explore`, label: t("nav.explore"), Icon: Grid },
          {
            href: user ? `/${locale}/@${user.username}` : `/${locale}/login`,
            label: t("nav.profile"),
            Icon: User
          }
        ].map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px]"
            style={{ color: pathname === href ? "var(--fb-primary)" : "var(--fb-text-secondary)" }}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

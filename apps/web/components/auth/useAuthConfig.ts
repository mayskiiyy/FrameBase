"use client";

import { useQuery } from "@tanstack/react-query";

export interface AuthConfig {
  registrationEnabled: boolean;
  turnstileEnabled: boolean;
  turnstileSiteKey: string;
}

const FALLBACK_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

export function useAuthConfig() {
  return useQuery<AuthConfig>({
    queryKey: ["auth-config"],
    queryFn: async () => {
      const res = await fetch("/api/v1/auth/config", { cache: "no-store" });
      if (!res.ok) {
        return {
          registrationEnabled: true,
          turnstileEnabled: Boolean(FALLBACK_SITE_KEY),
          turnstileSiteKey: FALLBACK_SITE_KEY
        };
      }
      const data = (await res.json()) as Partial<AuthConfig>;
      const siteKey = data.turnstileSiteKey || FALLBACK_SITE_KEY;
      return {
        registrationEnabled: Boolean(data.registrationEnabled),
        turnstileEnabled: Boolean(data.turnstileEnabled && siteKey),
        turnstileSiteKey: siteKey
      };
    },
    staleTime: 5 * 60_000,
    retry: 1
  });
}

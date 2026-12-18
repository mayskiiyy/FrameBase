import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  htmlLimitedBots: /.*/,
  images: {
    unoptimized: true
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
    inlineCss: true
  }
};

export default withNextIntl(nextConfig);

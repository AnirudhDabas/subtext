import type { NextConfig } from "next";
const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: false,
  outputFileTracingExcludes: { "/*": ["./media-private/**/*", "./artifacts/**/*"] },
  outputFileTracingIncludes: { "/api/annotate": ["./spec/annotation-system.txt"] },
};
export default config;

export function configuration(env: Record<string, string | undefined> = process.env) {
  const {
    SUBTEXT_LIVE_MODE: mode,
    COHERE_API_KEY: key,
    SUBTEXT_SIGNING_SECRET: secret,
    SUBTEXT_ORIGIN: origin,
    UPSTASH_REDIS_REST_URL: url,
    UPSTASH_REDIS_REST_TOKEN: token,
  } = env;
  if (
    !key?.trim() ||
    !secret ||
    secret.trim().length < 32 ||
    !origin ||
    !URL.canParse(origin) ||
    new URL(origin).origin !== origin
  )
    return;
  const limits = [
    env.SUBTEXT_CALLS_PER_MINUTE ?? 12,
    env.SUBTEXT_CALLS_PER_DAY ?? 80,
    env.SUBTEXT_CALLS_PER_MONTH ?? 800,
  ].map(Number);
  if (!limits.every((n) => Number.isSafeInteger(n) && n > 0 && n <= 100000)) return;
  const common = { key, secret, origin, limits };
  if (mode === "local" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) && !env.VERCEL)
    return { ...common, redis: null };
  if (
    mode === "public" &&
    origin.startsWith("https://") &&
    env.SUBTEXT_PUBLIC_APPROVED === "true" &&
    url &&
    /^https:\/\/[a-z0-9.-]+\.upstash\.io$/.test(url) &&
    token?.trim()
  )
    return { ...common, redis: { url, token } };
}
export type Config = NonNullable<ReturnType<typeof configuration>>;

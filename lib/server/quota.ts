import { randomUUID } from "node:crypto";
import type { Config } from "./config";
import { Problem } from "./http";
const records = new Map<string, Map<string, number>>();
const windows = [60000, 86400000, 2592000000, 3600000, 60000, 1800000];
export const lua = `
local t=redis.call('TIME')
local now=t[1]*1000+math.floor(t[2]/1000)
for i,key in ipairs(KEYS) do
 redis.call('ZREMRANGEBYSCORE',key,'-inf',now-tonumber(ARGV[i+1]))
 if redis.call('ZCARD',key)>=tonumber(ARGV[i+7]) then return 0 end
end
for i,key in ipairs(KEYS) do
 redis.call('ZADD',key,now,ARGV[1])
 redis.call('PEXPIRE',key,ARGV[i+1])
end
return 1`;
async function command(redis: NonNullable<Config["redis"]>, args: (number | string)[]) {
  try {
    const r = await fetch(redis.url, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { Authorization: "Bearer " + redis.token, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(3000),
    });
    if (r.ok) {
      const data = await r.json();
      if (!data.error && [0, 1].includes(data.result)) return data.result;
    }
  } catch {
    // Treat connection failures like invalid responses and never expose provider details.
  }
  throw new Problem(503, "quota_service", "Processing limits unavailable. Try later.", true);
}
export async function reserve(config: Config, session: string, plan?: string) {
  const lease = randomUUID(),
    keys = [
      "minute",
      "day",
      "month",
      "session:" + session,
      "active:" + session,
      ...(plan ? ["plan:" + plan] : []),
    ].map((s) => "subtext:{calls}:" + s);
  const caps = [...config.limits, 6, 2, 2],
    redis = config.redis;
  const limit = new Problem(429, "quota", "Processing limit reached. Try later.", true);
  if (redis) {
    if (!(await command(redis, ["EVAL", lua, keys.length, ...keys, lease, ...windows, ...caps])))
      throw limit;
    return async () => {
      await command(redis, ["ZREM", keys[4], lease]).catch(() => {});
    };
  }
  const now = Date.now();
  for (const [key, set] of records) {
    for (const [id, until] of set) if (until <= now) set.delete(id);
    if (!set.size) records.delete(key);
  }
  if (keys.some((key, i) => (records.get(key)?.size ?? 0) >= caps[i])) throw limit;
  keys.forEach((key, i) => {
    const set = records.get(key) ?? new Map();
    set.set(lease, now + windows[i]);
    records.set(key, set);
  });
  return async () => {
    records.get(keys[4])?.delete(lease);
  };
}

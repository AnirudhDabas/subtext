import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { Memo } from "../lib/server/cohere";
import { Problem } from "../lib/server/http";
export function diskMemo(hash: string, root = "artifacts/cohere-cache", cacheOnly = false): Memo {
  return async (identity, run) => {
    const model = (identity as { model: string }).model;
    const path = join(
      root,
      createHash("sha256")
        .update(JSON.stringify([hash, identity]))
        .digest("hex") + ".json",
    );
    if (existsSync(path)) {
      if (statSync(path).size > 2 * 1024 * 1024) throw Error("Cache exceeds size bound.");
      console.log(model, "cache hit");
      const saved = JSON.parse(readFileSync(path, "utf8"));
      if (saved.hash !== hash || saved.model !== model) throw Error("Mismatched cache entry.");
      return saved.result;
    }
    if (cacheOnly) throw Error("No matching cached response. No request sent.");
    mkdirSync(root, { recursive: true });
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await run();
        const tmp = path + "." + randomUUID();
        writeFileSync(
          tmp,
          JSON.stringify({ model, hash, received: new Date().toISOString(), result }),
          { mode: 0o600 },
        );
        renameSync(tmp, path);
        console.log(model, "response cached");
        return result;
      } catch (err) {
        if (!(err instanceof Problem)) throw err;
        console.error(model, err.code, err.message, err.retryAfterSeconds ?? "");
        if (attempt || err.status !== 429 || (err.retryAfterSeconds ?? 0) > 60) throw err;
        await wait(1000 * Math.max(8, err.retryAfterSeconds ?? 30));
      }
    }
  };
}

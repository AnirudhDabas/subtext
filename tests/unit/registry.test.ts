import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { register, lookup } from "../../lib/server/registry";
import example from "../../examples/browser.project.json";

test("private approvals require matching media, versions and a loopback origin", async () => {
  const dir = await mkdtemp(join(tmpdir(), "subtext-"));
  const source = example.media;
  const get = (body: unknown = source, origin = "http://127.0.0.1:3000") =>
    lookup(
      new Request("http://127.0.0.1:3000/approved-project", {
        method: "POST",
        headers: { "content-type": "application/json", origin, host: "127.0.0.1:3000" },
        body: JSON.stringify(body),
      }),
      dir,
    );
  try {
    vi.stubEnv("SUBTEXT_LIVE_MODE", "disabled");
    vi.stubEnv("VERCEL", "");
    expect((await get()).status).toBe(204);
    await register(example, source, false, dir);
    await expect(register(example, source, false, dir)).rejects.toThrow("Already registered");
    await expect(register({ ...example, rendererVersion: 99 }, source, true, dir)).rejects.toThrow(
      "Unsupported",
    );
    await expect(register(example, { ...source, width: 1 }, true, dir)).rejects.toThrow(
      "Different video",
    );
    const restored = await get();
    expect(restored.headers.get("cache-control")).toContain("no-store");
    expect(await restored.json()).toEqual(example);
    expect((await get({ ...source, sha256: "0".repeat(64) })).status).toBe(204);
    expect((await get({ ...source, sha256: "../../private" })).status).toBe(400);
    expect((await get({ ...source, height: 1 })).status).toBe(409);
    expect((await get(source, "https://elsewhere.test")).status).toBe(403);
    await writeFile(
      join(dir, source.sha256 + ".json"),
      JSON.stringify({ ...example, version: 99 }),
    );
    expect((await get()).status).toBe(409);
    await register(example, source, true, dir);
    vi.stubEnv("SUBTEXT_LIVE_MODE", "public");
    expect((await get()).status).toBe(403);
  } finally {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  }
});

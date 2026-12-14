import { test, expect, vi } from "vitest";
import { rmSync, mkdtempSync } from "node:fs";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { diskMemo } from "../../scripts/memo";
import { compileScenes } from "../../lib/core/plan";
import { project, verify } from "../../lib/core/project";
import { reviewSchema } from "../../lib/core/review";
import { layout, drawOverlay } from "../../lib/render/overlay";
import { ASR, transcript } from "../../lib/core/transcript";
import example from "../../spec/annotation-example.json";
const t = transcript.parse({
  model: ASR,
  language: "en",
  version: 1,
  words: example.input.words,
  durationMs: 12000,
});
const media = { width: 1080, height: 1080, sha256: "a".repeat(64), durationMs: t.durationMs };
const shots = reviewSchema.parse({
  sha256: media.sha256,
  cuts: [3000, 7100],
  ends: [4, 10, 18, 22, 31],
  overlaps: [],
  placements: [
    { id: "room:2:height", purpose: "Show stated height", slot: "right" },
    { id: "room:24:exit", purpose: "Leave the room", slot: "left" },
  ],
});
test("review clamps at the next shot, suppresses other scenes and preserves the speaker", () => {
  const scenes = compileScenes(t, example.output, shots);
  expect(scenes.map((s) => [s.variant, s.sceneId, s.startMs, s.endMs])).toEqual([
    ["height", "room", 1280, 3000],
    ["exit", "room", 9000, 11260],
  ]);
  const p = project(media, t, "synthetic-fixture", [], scenes, "ready", shots);
  expect(verify(p, media)).toEqual(p);
  expect(() => verify({ ...p, review: { ...shots, cuts: [1500] } }, media)).toThrow();
  expect(() => verify({ ...p, review: { ...shots, sha256: "b".repeat(64) } }, media)).toThrow();
  expect(() =>
    verify({ ...p, scenes: [{ ...scenes[0], endMs: 3500 }, scenes[1]] }, media),
  ).toThrow();
  expect(p.cues.map((q) => q.startMs)).toEqual([0, 1600, 4300, 6620, 8400]);
});
test("reviewed layout keeps ink within safe regions at mobile and export sizes", () => {
  GlobalFonts.registerFromPath("public/fonts/inter.woff", "Inter");
  const p = project(
    media,
    t,
    "synthetic-fixture",
    [],
    compileScenes(t, example.output, shots),
    "ready",
    shots,
  );
  for (const size of [362, 1080]) {
    const c = createCanvas(size, size).getContext("2d") as unknown as CanvasRenderingContext2D;
    const cue = p.cues[1];
    const box = layout(c, p, cue, size, size, 2000, false);
    expect(box.width).toBeLessThan(size * 0.9);
    expect(box.lines.length).toBeLessThanOrEqual(2);
    const frame = (ms: number) => {
      drawOverlay(c, p, ms, size, size, "enhanced");
      return Buffer.from(c.getImageData(0, 0, size, Math.floor(size * 0.55)).data);
    };
    expect(frame(2000).some(Boolean)).toBe(true);
    expect(frame(3000).some(Boolean)).toBe(false);
    const still = frame(9980);
    frame(10500);
    expect(still.equals(frame(9980))).toBe(true);
  }
});
test("CLI memo reuses exact hash and settings only, and does not cache a rejection", async () => {
  const dir = mkdtempSync("test-cache-");
  try {
    const run = vi.fn(async () => ({ words: [] }));
    const settings = { model: ASR, language: "en" };
    const memo = diskMemo(media.sha256, dir);
    await expect(
      memo(settings, async () => {
        throw Error("failed");
      }),
    ).rejects.toThrow();
    await memo(settings, run);
    await diskMemo(media.sha256, dir)(settings, run);
    await diskMemo("b".repeat(64), dir)(settings, run);
    await memo({ ...settings, transcript_mode: "verbatim" }, run);
    await expect(diskMemo("missing", dir, true)(settings, run)).rejects.toThrow(
      "No matching cached response",
    );
    expect(run).toHaveBeenCalledTimes(3);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

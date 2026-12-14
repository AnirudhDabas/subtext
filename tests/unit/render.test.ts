import { test, expect } from "vitest";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { contained, layout, drawOverlay } from "../../lib/render/overlay";
import { project, type Mode } from "../../lib/core/project";
import { transcript, ASR } from "../../lib/core/transcript";
import { compileScenes } from "../../lib/core/plan";
import example from "../../spec/annotation-example.json";
GlobalFonts.registerFromPath("public/fonts/inter.woff", "Inter");
const t = transcript.parse({
  version: 1,
  language: "en",
  model: ASR,
  words: example.input.words,
  durationMs: 12000,
});
const p = project(
  { sha256: "0".repeat(64), width: 960, height: 540, durationMs: 12000 },
  t,
  "synthetic-fixture",
  [],
  compileScenes(t, example.output),
  "ready",
);
const canvas = createCanvas(960, 540);
const c = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
function frame(ms: number, mode: Mode = "enhanced", still = false) {
  drawOverlay(c, p, ms, 960, 540, mode, still);
  return canvas.toBuffer("image/png").toString("base64");
}
test("off, half-open intervals, replay and static scene", () => {
  expect(frame(2000, "off")).toBe(frame(12000));
  expect(frame(1279)).toBe(frame(1279, "standard"));
  const a = frame(1450);
  expect(a).not.toBe(frame(1450, "standard"));
  expect(a).not.toBe(frame(1530));
  expect(a).toBe(frame(1450));
  expect(frame(1450, "enhanced", true)).toBe(frame(1530, "enhanced", true));
});
test("contained geometry, lines and safe area", () => {
  expect(contained(1000, 600, 300, 600)).toEqual({ left: 350, top: 0, width: 300, height: 600 });
  for (const [w, h] of [
    [300, 600],
    [360, 203],
    [1920, 1080],
    [220, 500],
  ])
    for (const cue of p.cues) {
      const box = layout(c, p, cue, w, h, cue.startMs, true);
      expect(box.lines.length).toBeLessThanOrEqual(2);
      expect(box.width).toBeLessThanOrEqual(w * 0.91);
      expect(box.height + box.top).toBeLessThanOrEqual(h - 11);
      expect(box.font).toBeGreaterThanOrEqual(13);
    }
});

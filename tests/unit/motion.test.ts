import { test, expect } from "vitest";
import { GlobalFonts, createCanvas } from "@napi-rs/canvas";
import { ASR, MODEL, transcript } from "../../lib/core/transcript";
import { project, verify, type Mode } from "../../lib/core/project";
import { kinetic, proposal, schedule, drawings } from "../../lib/core/motion";
import { frame, typeset } from "../../lib/render/letters";
import { drawOverlay } from "../../lib/render/overlay";
import { wordEnergy } from "../../lib/media/energy";
import { encode } from "../../lib/media/wav";
import { planMotion } from "../../lib/server/motion";

GlobalFonts.registerFromPath("public/fonts/display.woff", "SubtextDisplay");
GlobalFonts.registerFromPath("public/fonts/inter.woff", "Inter");
const words = ["We", "took", "one", "step", "back."].map((text, id) => ({
  text,
  id,
  startMs: id * 200,
  endMs: id * 200 + 140,
}));
const t = transcript.parse({ version: 1, model: ASR, language: "en", durationMs: 1600, words });
const media = { width: 1080, height: 1080, durationMs: t.durationMs, sha256: "a".repeat(64) };
const accent = proposal.parse({
  first: 0,
  last: 4,
  anchor: 3,
  effect: "ripple",
  art: "wave",
  holdMs: 900,
  intensity: 3,
  scene: "movement",
  intent: "Step away together",
});
const k = kinetic.parse({
  version: 2,
  model: MODEL,
  groups: [[4]],
  energy: [0.1, 0.4, 0.2, 1, 0.7],
  events: [accent],
  overlaps: [],
});
const p = verify({ ...project(media, t, "synthetic-fixture", [], [], "ready"), kinetic: k }, media);
const canvas = createCanvas(390, 390);
const c = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;

test("exact entrances, holds, stable centering, per-word energy and measured anchors", () => {
  const track = typeset(c, p);
  for (const w of track.words) {
    expect(frame(track, w.startMs - 1).poses).toHaveLength(w.id);
    const initial = frame(track, w.startMs).poses.at(-1);
    expect(initial?.active).toBe(true);
    expect(initial?.alpha).toBeLessThan(1);
    const settled = frame(track, 1550).poses[w.id];
    expect(settled.x).toBe(w.x);
    expect(settled.active).toBe(false);
    expect(settled.heat).toBe(0);
    expect(w.x - w.width / 2).toBeGreaterThan(50);
    expect(w.x + w.width / 2).toBeLessThan(1030);
    expect(w.top).toBeLessThan(w.bottom);
  }
  expect(track.words[3].attack).toBeLessThan(track.words[0].attack);
  expect(frame(track, 1600).poses).toEqual([]);
});
test("reject ungrounded, conflicting, cross-phrase or unbounded imports and suppress short shots", () => {
  for (const events of [
    [{ ...accent, anchor: 6 }],
    [accent, accent],
    [{ ...accent, first: 4 }],
    [{ ...accent, holdMs: 1 }],
    [{ ...accent, art: "script" }],
    [{ ...accent, run: "alert()" }],
  ]) {
    expect(() => verify({ ...p, kinetic: { ...k, events } }, media)).toThrow();
  }
  expect(() => verify({ ...p, kinetic: { ...k, energy: [] } }, media)).toThrow();
  expect(() => verify({ ...p, kinetic: { ...k, groups: [[1], [4]] } }, media)).toThrow();
  expect(schedule(t, k.groups, [accent], [790], false)).toEqual([]);
  expect(schedule(t, k.groups, [accent], [1130])[0]).toMatchObject({ startMs: 600, endMs: 1130 });
});
test("every drawing follows seek and replay, Off clears and reduced motion stays static", () => {
  for (const art of drawings) {
    const q = { ...p, kinetic: { ...k, events: [{ ...accent, art }] } };
    function draw(ms: number, mode: Mode = "enhanced", reduce = false) {
      drawOverlay(c, q, ms, 390, 390, mode, reduce);
      return canvas.toBuffer("image/png");
    }
    const peak = draw(1100);
    expect(peak.equals(draw(0, "off"))).toBe(false);
    expect(draw(460, "enhanced", true).equals(draw(1000, "standard"))).toBe(true);
    expect(peak.equals(draw(1100))).toBe(true);
  }
});
test("overhead press lifts above its anchor and clears on the end frame", () => {
  const event = proposal.parse({ ...accent, art: "weight", effect: "rise", intensity: 1 });
  const q = { ...p, kinetic: { ...k, events: [event] } };
  const anchor = typeset(c, q).words[event.anchor];
  function barPixels(ms: number) {
    drawOverlay(c, q, ms, 390, 390, "enhanced");
    const x = Math.round((anchor.x * 390) / 1080);
    const y = Math.round((anchor.top * 390) / 1080);
    const pixels = c.getImageData(x - 34, y - 66, 68, 20).data;
    return Array.from(pixels).filter((v, i) => i % 4 === 0 && v > 180).length;
  }
  expect(barPixels(760)).toBe(0);
  const lifted = barPixels(1150);
  expect(lifted).toBeGreaterThan(20);
  expect(barPixels(1500)).toBe(0);
  expect(barPixels(1150)).toBe(lifted);
});

test("legacy kinetic plans migrate without changing the stored track", () => {
  const legacy = { ...p, version: 1, rendererVersion: 1, plannerVersion: 1 };
  const restored = verify(legacy, media);
  expect(restored).toMatchObject({ version: 2, plannerVersion: 2, rendererVersion: 2, kinetic: k });
  expect(verify(JSON.parse(JSON.stringify(restored)), media)).toEqual(restored);
  expect(() => verify({ ...p, version: 8 }, media)).toThrow("Unsupported");
  expect(() => verify({ ...p, rendererVersion: 1 }, media)).toThrow("Unsupported");
  expect(() => verify({ ...p, kinetic: undefined }, media)).toThrow("Unsupported");
  expect(() => verify(p, { ...media, sha256: "f".repeat(64) })).toThrow("Different video");
});

test("untrusted accents need matching tokens and confidence, with contextual art suppression", async () => {
  const candidate = {
    ...accent,
    subject: "technical",
    confidence: "high",
    anchorText: "step",
    art: "weight",
  };
  const plan = (events: unknown[]) => planMotion("unused", t, k.groups, async () => ({ events }));
  expect(await plan([])).toEqual([]);
  expect(
    await plan([
      { ...candidate, confidence: "low" },
      { ...candidate, anchorText: "missing" },
    ]),
  ).toEqual([]);
  expect(await plan([candidate])).toEqual([{ ...accent, art: "none" }]);
  expect(
    await plan([{ ...candidate, art: "exit", subject: "people", confidence: "medium" }]),
  ).toEqual([{ ...accent, art: "none" }]);
  expect(await plan([{ ...candidate, art: "pair", subject: "people" }])).toEqual([
    { ...accent, art: "pair" },
  ]);
  expect(frame(typeset(c, { ...p, kinetic: { ...k, events: [] } }), 610).poses.at(-1)?.active).toBe(
    true,
  );
});

test("log RMS normalization is bounded and uses the supplied sample window", () => {
  const samples = new Float32Array(16000);
  samples.fill(0.15, 3200, 6400);
  samples.fill(0.95, 9600, 12800);
  const values = wordEnergy(encode(samples), words);
  expect(values[0]).toBe(0);
  expect(values[1]).toBeGreaterThan(0);
  expect(values[1]).toBeLessThan(values[3]);
  expect(values[3]).toBe(1);
});
test("Command plans only structured events on numbered phrases and does not accept arbitrary code", async () => {
  const events = await planMotion("unused", t, k.groups, async (body) => {
    expect(body).toMatchObject({ model: MODEL, response_format: { type: "json_object" } });
    expect(JSON.stringify(body)).toContain("3=step");
    return {
      events: [{ ...accent, subject: "athletics", confidence: "high", anchorText: "step" }],
    };
  });
  expect(events).toEqual([accent]);
  await expect(
    planMotion("unused", t, k.groups, async () => ({ events: [{ ...accent, code: "script" }] })),
  ).rejects.toMatchObject({ code: "plan" });
});

test("a counter slides into view over its anchor and clears after the beat", () => {
  const event = proposal.parse({ ...accent, art: "cocktail", effect: "travel", holdMs: 720 });
  const q = { ...p, kinetic: { ...k, events: [event] } };
  const anchor = typeset(c, q).words[event.anchor];
  const x = Math.round((anchor.x * 390) / 1080);
  const y = Math.round((anchor.top * 390) / 1080);
  function glass(ms: number) {
    drawOverlay(c, q, ms, 390, 390, "enhanced");
    const pixels = c.getImageData(x - 40, y - 45, 80, 37).data;
    const gold = [];
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > 205 && pixels[i + 1] > 155 && pixels[i + 2] < 150) gold.push((i / 4) % 80);
    }
    return gold;
  }
  const peak = glass(1040);
  expect(peak.length).toBeGreaterThan(25);
  expect(Math.max(...peak)).toBeGreaterThan(Math.max(...glass(676)) + 9);
  expect(glass(599)).toEqual([]);
  expect(glass(1320)).toEqual([]);
  expect(glass(1040)).toEqual(peak);
});

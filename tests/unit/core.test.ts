import { test, expect } from "vitest";
import example from "../../spec/annotation-example.json";
import { normalize, ASR, corrected, transcript } from "../../lib/core/transcript";
import { cues, vtt, join } from "../../lib/core/cues";
import { compileScenes } from "../../lib/core/plan";
import { parseQuantity } from "../../lib/core/numbers";
import { project, verify } from "../../lib/core/project";
import { encode, placement, validate } from "../../lib/media/wav";
const t = transcript.parse({
  version: 1,
  language: "en",
  model: ASR,
  words: example.input.words,
  durationMs: 12000,
});
const m = { sha256: "a".repeat(64), width: 640, height: 360, durationMs: 12000 };
const raw = {
  language: "en",
  text: "Repeat repeat!",
  words: [
    { word: " Repeat", start: -0.01, end: 0.5013 },
    { word: "repeat!", start: 0.48, end: 1.02 },
  ],
};
test("verbatim order and small rounding errors", () => {
  expect(normalize(raw, 1000).words).toEqual([
    { text: "Repeat", id: 0, startMs: 0, endMs: 501 },
    { text: "repeat!", id: 1, startMs: 480, endMs: 1000 },
  ]);
  expect(normalize({ language: "en", text: "" }, 1000).words).toEqual([]);
  expect(() => normalize({ ...raw, words: [] }, 1000)).toThrow();
  for (const start of [NaN, Infinity, -1, 0.6, 3])
    expect(() => normalize({ ...raw, words: [{ ...raw.words[0], start }] }, 1000)).toThrow();
});
test("stable cues, punctuation and VTT safety", () => {
  const c = cues(t.words, t.durationMs);
  expect(c.map((x) => x.text).join(" ")).toBe(join(t.words));
  expect(c.every((x, i) => x.startMs < x.endMs && (!i || x.startMs >= c[i - 1].endMs))).toBe(true);
  expect(
    join(["I", "'m", "at", "3", ".", "5", "!"].map((text, i) => ({ ...t.words[i], text }))),
  ).toBe("I'm at 3.5!");
  expect(vtt([{ ...c[0], text: "<&>" }])).toContain("&lt;&amp;&gt;");
  expect(vtt(c)).toMatch(/^WEBVTT\n\n00:00:00.000 --> /);
});
test("sparse deterministic schedule and validated import", () => {
  const scenes = compileScenes(t, example.output);
  expect(scenes.map((s) => s.startMs)).toEqual([1280, 6330, 9000]);
  expect(
    compileScenes(t, { events: [...example.output.events, ...example.output.events].reverse() }),
  ).toEqual(scenes);
  expect(compileScenes(t, { events: [] })).toEqual([]);
  const p = project(m, t, "synthetic-fixture", [], scenes, "ready");
  expect(verify(JSON.parse(JSON.stringify(p)), m)).toEqual(p);
  for (const data of [
    { version: 2 },
    { token: "secret" },
    { media: { ...m, width: 1 } },
    { media: { ...m, sha256: "b".repeat(64) } },
    { cues: [] },
    { scenes: [{ ...scenes[0], startMs: 1 }] },
    { corrections: [{ id: 2, text: "four" }] },
  ])
    expect(() => verify({ ...p, ...data }, m)).toThrow();
  expect(corrected(t, [{ id: 1, text: "is" }]).words[1]).toEqual({ ...t.words[1], text: "is" });
  for (const text of ["two words", "\n", "a".repeat(33)])
    expect(() => corrected(t, [{ id: 0, text }])).toThrow();
});
test("reject unsupported anchors, labels and claims", () => {
  for (const bad of [
    { extra: 1 },
    { variant: "fake" },
    { anchor_first: -1 },
    { anchor_last: 1 },
    { hold_through: 100 },
    { hold_through: 5 },
    { label_b: "<b>" },
    { label_a: "Bob" },
    { gloss: "hi" },
    { scene_id: "../" },
    { priority: 4 },
  ])
    expect(() => compileScenes(t, { events: [{ ...example.output.events[0], ...bad }] })).toThrow();
  for (const input of ["six foot ten", "6 feet 10 inches", "6'10\""])
    expect(parseQuantity(input, "height")?.value).toBeCloseTo(208.28);
  expect(parseQuantity("208 cm", "height")?.value).toBe(208);
  for (const s of ["360 pounds", "three hundred sixty pounds"])
    expect(parseQuantity(s, "weight")?.value).toBeCloseTo(163.293);
  expect(parseQuantity("two times", "ratio")?.value).toBe(2);
  expect(parseQuantity("3 to 1", "ratio")?.value).toBe(3);
  for (const s of ["six", "6 feet 12", "six foot or five", "6 feet 10 kg", "9999 cm"])
    expect(parseQuantity(s, "height")).toBeUndefined();
});
test("canonical WAV and offset", () => {
  const samples = new Float32Array(16000);
  samples.set([-2, 2, 0]);
  const bytes = encode(samples);
  expect(validate(bytes)).toBe(1000);
  expect([...bytes.slice(44, 50)]).toEqual([0, 128, 255, 127, 0, 0]);
  for (const i of [0, 4, 16, 20, 22, 24, 28, 34, 40]) {
    const b = bytes.slice();
    b[i]++;
    expect(() => validate(b)).toThrow();
  }
  for (const size of [0, 7999, 1440001])
    expect(() => validate(encode(new Float32Array(size)))).toThrow();
  expect(validate(encode(new Float32Array(1440000)))).toBe(90000);
  expect(placement(-0.25, 1, 0, 2)).toEqual({ at: 0, offset: 0.25, length: 0.75 });
  expect(placement(1.25, 2, 1.5, 2)).toEqual({ at: 1.5, offset: 0.25, length: 0.5 });
});
test("definitions need established or spoken context", () => {
  const words = t.words.map((w) => (w.id === 0 ? { ...w, text: "Latency" } : w));
  const e = {
    ...example.output.events[0],
    variant: "definition",
    anchor_first: 0,
    anchor_last: 0,
    hold_through: 4,
    gloss: "delay",
  };
  expect(compileScenes({ ...t, words }, { events: [e] })[0].gloss).toBe("delay");
  expect(() =>
    compileScenes({ ...t, words }, { events: [{ ...e, gloss: "always reliable" }] }),
  ).toThrow();
});
test("overlong media and unsupported dimensions fail closed", () => {
  expect(() =>
    verify({ ...project(m, t, "synthetic-fixture"), media: { ...m, durationMs: 90001 } }, m),
  ).toThrow();
  const huge = { ...m, width: 4096, height: 4096 };
  expect(() => verify(project(huge, t, "synthetic-fixture"), huge)).toThrow();
});

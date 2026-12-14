import { test, expect } from "vitest";
import { automaticMotion } from "../../lib/server/motion";
import { schedule, pages, type MotionIntensity } from "../../lib/core/motion";
import { ASR, MODEL, transcript } from "../../lib/core/transcript";

const words = "We store the records securely. Then retrieve the records later."
  .split(" ")
  .map((text, id) => ({
    text,
    id,
    startMs: id * 360,
    endMs: id * 360 + 270,
  }));
const t = transcript.parse({ version: 1, model: ASR, language: "en", durationMs: 3700, words });
const item = (i: number, beat: string) => ({
  word: words[i].text + "@" + i,
  beat,
  intensity: 3,
  confidence: "high",
  intent: "Explain the action",
});
const run = (events: unknown[], mode: MotionIntensity = "expressive", subject = "technical") =>
  automaticMotion(
    "unused",
    t,
    async (body) => {
      expect(body).toMatchObject({ model: MODEL });
      const request = JSON.stringify(body);
      expect(request).toContain("later.@9");
      expect(request).toContain("We@0");
      expect(request.toLowerCase()).toContain(mode + ":");
      return { scenes: [{ setting: subject, scene: "records", events }] };
    },
    undefined,
    mode,
  );

test("Command scene proposals compile into timed sequences with shared props", async () => {
  const planned = await run([item(6, "retrieve"), item(1, "store")]);
  const timed = schedule(t, planned.groups, planned.events, []);
  expect(timed.map((e) => [e.anchor, e.startMs, e.effect, e.art, e.scene])).toEqual([
    [1, 360, "drop", "tray", "records"],
    [6, 2160, "rise", "tray", "records"],
  ]);
  const captions = pages(t, planned.groups);
  for (const e of timed) {
    const page = captions.find((p) => p.first <= e.anchor && e.anchor <= p.last);
    expect(page?.rows[0]).toBeGreaterThanOrEqual(e.anchor);
    expect(e.endMs - e.startMs).toBeGreaterThanOrEqual(480);
  }
  expect(await run([item(6, "retrieve"), item(1, "store")])).toEqual(planned);
});

test("invalid anchors, incompatible drawings and weak proposals cannot invent an illustration", async () => {
  const empty = await run([]);
  expect(empty.events).toEqual([]);
  expect(pages(t, empty.groups).at(-1)?.last).toBe(9);
  const result = await run([
    { ...item(0, "stress"), word: "invented@0" },
    { ...item(1, "store"), confidence: "low" },
    { ...item(2, "ask"), word: "records@999" },
    item(3, "stride"),
    { ...item(6, "retrieve"), confidence: "medium" },
    item(9, "write"),
  ]);
  expect(result.events.map((e) => [e.anchor, e.art])).toEqual([
    [3, "none"],
    [6, "none"],
    [9, "none"],
  ]);
  await expect(run([{ ...item(1, "store"), code: "untrusted" }])).rejects.toMatchObject({
    code: "plan",
  });
  expect((await run([item(1, "store")], "expressive", "other_people")).events[0].art).toBe("none");
});

test("subtle motion reduces accents without changing word coverage or timing", async () => {
  const input = [item(1, "stress"), item(3, "grow"), item(3, "move"), item(6, "define")];
  const full = await run(input),
    quiet = await run(input, "subtle");
  expect(quiet.events.length).toBeLessThan(full.events.length);
  expect(quiet.events.every((e) => e.intensity === 1)).toBe(true);
  for (const p of [full, quiet]) {
    const scheduled = schedule(t, p.groups, p.events, []);
    expect(scheduled.every((e, i) => !i || e.startMs >= scheduled[i - 1].endMs)).toBe(true);
    expect(pages(t, p.groups).at(-1)?.last).toBe(9);
  }
});

test("short action lead-ins stay inside a clause and respect the next event", async () => {
  const action = (texts: string[]) =>
    automaticMotion(
      "unused",
      {
        ...t,
        words: texts.map((text, id) => ({
          text,
          id,
          startMs: id * 140,
          endMs: id * 140 + (id === 2 ? 340 : 110),
        })),
      },
      async () => ({
        scenes: [
          {
            scene: "departure",
            setting: "other_people",
            events: [{ ...item(0, "depart"), word: texts[0] + "@0" }],
          },
        ],
      }),
    );
  const moving = await action(["We", "both", "left."]);
  expect(moving.events[0]).toMatchObject({ anchor: 2, art: "exit" });
  const stopped = await action(["Go!", "Then", "wait."]);
  expect(stopped.events[0].anchor).toBe(0);
});

test("a technical service cannot trigger the drinking venue drawing", async () => {
  const planned = await run([item(1, "serve")]);
  expect(planned.events[0].art).toBe("none");
});

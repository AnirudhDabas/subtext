import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { frame, typeset } from "../lib/render/letters";
import type { Project } from "../lib/core/project";

export function verifyMotion(p: Project, timestamps: number[], report?: string) {
  assert.ok(p.kinetic);
  assert.ok(GlobalFonts.registerFromPath("public/fonts/display.woff", "SubtextDisplay"));
  const c = createCanvas(1080, 1080).getContext("2d") as unknown as CanvasRenderingContext2D;
  const track = typeset(c, p);
  const all = [...track.words, ...track.extras];
  const entered = new Map<number, number>();
  const events = new Set<number>();
  let last = -1;
  const gaps: number[] = [];
  for (const seconds of timestamps) {
    const time = Math.round(seconds * 1000);
    const { poses, event } = frame(track, time);
    if (!poses.length) gaps.push(time);
    if (event) {
      assert.ok(poses.some((w) => w.id === event.anchor));
      events.add(event.anchor);
    }
    for (const w of poses) {
      if (!entered.has(w.id)) {
        assert.ok(w.active && w.startMs > last, "Skipped activation " + w.id);
        entered.set(w.id, time);
      }
      assert.ok(
        w.x - (w.width * w.sx) / 2 > 0 &&
          w.x + (w.width * w.sx) / 2 < 1080 &&
          w.top > 0 &&
          w.bottom < (1080 * p.media.height) / p.media.width,
        "Clipped word " + w.id,
      );
    }
    last = time;
  }
  assert.equal(entered.size, all.length);
  assert.equal(events.size, track.events.length);
  const lag = Math.max(...all.map((w) => (entered.get(w.id) ?? 0) - w.startMs));
  console.log(
    entered.size,
    "onsets,",
    events.size,
    "accents, maximum activation lag",
    lag,
    "ms,",
    gaps.length,
    "frames without text",
  );
  if (report) {
    assert.ok(/\.json$/i.test(report), "Choose a new .json report path");
    const words = all.map((w) => ({
      ...w,
      source: w.row < 0 ? "review" : p.transcript.model,
      firstFrameMs: entered.get(w.id),
      accents: track.events.filter((e) => w.id >= e.first && w.id <= e.last).map((e) => e.anchor),
    }));
    const events = track.events.map((e) => ({
      ...e,
      span: track.words
        .slice(e.first, e.last + 1)
        .map((w) => w.text)
        .join(" ")
        .replace(/- /g, "-"),
      anchorText: track.words[e.anchor].text,
    }));
    writeFileSync(
      report,
      JSON.stringify(
        {
          media: p.media,
          model: p.kinetic.model,
          coordinateWidth: 1080,
          phrases: track.phrases,
          words,
          events,
          gaps,
        },
        null,
        2,
      ),
      { flag: "wx" },
    );
  }
}

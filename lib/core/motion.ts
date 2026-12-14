import { z } from "zod";
import { clean, MODEL, type Transcript } from "./transcript";
import { safeEnd, type Review } from "./review";

export const motionIntensity = z.enum(["expressive", "subtle"]);
export type MotionIntensity = z.infer<typeof motionIntensity>;
export const effects = [
  "rise",
  "expand",
  "compress",
  "travel",
  "pulse",
  "echo",
  "underline",
  "ripple",
  "shrink",
  "drop",
] as const;
export const drawings = [
  "none",
  "pair",
  "walk",
  "height",
  "measure",
  "weight",
  "broad",
  "wave",
  "across",
  "exit",
  "press",
  "thread",
  "link",
  "tray",
  "cocktail",
] as const;
const id = z.int().min(0).max(899);
export const proposal = z.strictObject({
  first: id,
  last: id,
  anchor: id,
  effect: z.enum(effects),
  art: z.enum(drawings),
  intensity: z.int().min(1).max(3),
  holdMs: z.int().min(100).max(3000),
  scene: clean,
  intent: clean,
});
export type Proposal = z.infer<typeof proposal>;
export const proposals = z.strictObject({ events: z.array(proposal).max(40) });
const groups = z.array(z.array(id).min(1).max(2)).min(1).max(900);
const overlaps = z.array(z.tuple([z.int().nonnegative(), z.int().positive()])).max(12);
export const direction = z.strictObject({
  groups,
  overlaps,
  layout: groups.optional(),
  edits: z
    .array(z.strictObject({ source: id, changes: proposal.partial() }))
    .max(40)
    .optional(),
});
export const kinetic = z.strictObject({
  version: z.literal(2),
  model: z.literal(MODEL),
  groups,
  overlaps,
  energy: z.array(z.number().min(0).max(1)).max(912),
  events: proposals.shape.events,
});
export type Kinetic = z.infer<typeof kinetic>;
export type Accent = Proposal & { startMs: number; endMs: number };
// Persist the validated parameters only. Playback derives the two absolute times again.
const storedEvent = proposal.strip();
export function eventParameters(event: Accent): Proposal {
  return storedEvent.parse(event);
}
export function pages(t: Transcript, groups: number[][]) {
  const ends = groups.flat();
  if (ends.at(-1) !== t.words.length - 1 || ends.some((x, i) => i && x <= ends[i - 1]))
    throw Error("Invalid motion boundaries");
  let first = 0;
  return groups.map((rows, index) => {
    const last = rows[rows.length - 1],
      startMs = t.words[first].startMs;
    const endMs = Math.min(t.words[last + 1]?.startMs ?? t.durationMs, t.words[last].endMs + 800);
    if (startMs >= endMs || last - first >= 24) throw Error("Invalid motion phrase");
    const page = { index, first, last, rows, startMs, endMs };
    first = last + 1;
    return page;
  });
}
export function schedule(
  t: Transcript,
  groups: number[][],
  events: Proposal[],
  cuts: number[],
  strict = true,
) {
  const list = pages(t, groups);
  const scheduled: Accent[] = [];
  for (const e of events) {
    const page = list.find((x) => x.first <= e.first && x.last >= e.last);
    const anchor = t.words[e.anchor];
    if (page && anchor && e.first <= e.anchor && e.anchor <= e.last && e.last - e.first <= 12) {
      const startMs = anchor.startMs;
      const endMs = safeEnd(startMs, Math.min(startMs + e.holdMs, page.endMs), cuts);
      const previous = scheduled.at(-1);
      if (
        (!previous || startMs >= previous.endMs) &&
        endMs - startMs >= (e.art === "none" ? 80 : 360)
      ) {
        scheduled.push({ ...e, startMs, endMs });
        continue;
      }
    }
    if (strict) throw Error("Invalid or conflicting motion at word " + e.anchor);
  }
  return scheduled;
}
export function checkMotion(t: Transcript, k: Kinetic, review?: Review) {
  if (
    k.energy.length !== t.words.length + k.overlaps.length ||
    k.overlaps.length !== (review?.overlaps.length ?? 0) ||
    k.overlaps.some(([a, b]) => a >= b || b > t.durationMs) ||
    k.overlaps.some(([a, b], i) => k.overlaps.some(([x, y], j) => i !== j && a < y && b > x))
  )
    throw Error("Invalid kinetic timing");
  return schedule(t, k.groups, k.events, review?.cuts ?? []);
}

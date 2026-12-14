import { z } from "zod";
import { clean, type Transcript } from "./transcript";
import { join, type Cue } from "./cues";
const ordered = z
  .array(z.int().nonnegative())
  .max(900)
  .refine((xs) => xs.every((x, i) => !i || x > xs[i - 1]));
export const reviewSchema = z.strictObject({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  cuts: ordered,
  ends: ordered,
  overlaps: z
    .array(
      z.strictObject({
        firstWord: z.int().nonnegative(),
        before: z.boolean().optional(),
        text: clean.refine((x) => x.length <= 32),
      }),
    )
    .max(12),
  placements: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9-]{1,20}:\d{1,3}:[a-z]+$/),
        until: z.int().positive().optional(),
        slot: z.enum(["left", "right", "above"]),
        purpose: clean,
      }),
    )
    .max(10),
});
export type Review = z.infer<typeof reviewSchema>;
export function reviewedCues(t: Transcript, r: Review): Cue[] {
  const words = t.words;
  if (r.cuts.some((x) => x <= 0 || x >= t.durationMs) || r.ends.at(-1) !== words.length - 1)
    throw Error("Invalid edit boundaries");
  const result = r.ends.map((lastWord, id) => {
    const firstWord = id ? r.ends[id - 1] + 1 : 0;
    const startMs = words[firstWord].startMs,
      endMs = Math.min(words[lastWord].endMs + 650, words[lastWord + 1]?.startMs ?? t.durationMs);
    const text = join(words.slice(firstWord, lastWord + 1)).replace(/(\w)- (?=[a-z])/gi, "$1-");
    const extra = r.overlaps.find((x) => x.firstWord === firstWord);
    if (endMs <= startMs || text.length > 100 || lastWord - firstWord >= 18)
      throw Error("Invalid reviewed cue");
    return {
      id,
      startMs,
      endMs,
      firstWord,
      lastWord,
      text: extra
        ? (extra.before ? [extra.text, text] : [text, extra.text])
            .map((line) => "- " + line)
            .join("\n")
        : text,
    };
  });
  if (r.overlaps.some((x) => !result.some((c) => c.firstWord === x.firstWord)))
    throw Error("Overlap needs a cue boundary");
  return result;
}
export function safeEnd(start: number, end: number, cuts: number[]) {
  return Math.min(end, cuts.find((x) => x > start) ?? end);
}

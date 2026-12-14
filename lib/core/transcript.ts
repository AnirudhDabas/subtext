import { z } from "zod";
export const ASR = "cohere-transcribe-2.0",
  MODEL = "command-a-plus-05-2026";
export const duration = z.int().min(500).max(90000);
export const media = z
  .strictObject({
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    durationMs: duration,
    width: z.int().positive().max(4096),
    height: z.int().positive().max(4096),
  })
  .refine((m) => m.width * m.height <= 8294400);
export type Media = z.infer<typeof media>;
export const clean = z
  .string()
  .max(160)
  .regex(/^[^\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069\u2028\u2029]+$/u)
  .refine((t) => t.trim() === t);
const segmenter = new Intl.Segmenter("en");
export const lengthOf = (s: string) => Array.from(segmenter.segment(s)).length;
const word = z.strictObject({
  id: z.int(),
  text: clean,
  startMs: z.int().nonnegative(),
  endMs: z.int(),
});
export type Word = z.infer<typeof word>;
export const transcript = z
  .strictObject({
    version: z.literal(1),
    language: z.literal("en"),
    model: z.literal(ASR),
    durationMs: duration,
    words: z.array(word).max(900),
  })
  .refine(
    ({ words, durationMs }) =>
      words.every(
        (w, i) =>
          w.id === i &&
          w.startMs < w.endMs &&
          w.endMs <= durationMs &&
          (!i ||
            (w.startMs >= words[i - 1].startMs &&
              w.endMs >= words[i - 1].endMs &&
              words[i - 1].endMs - w.startMs <= 100)),
      ) && words.reduce((n, w) => n + w.text.length, 0) <= 40000,
  );
export type Transcript = z.infer<typeof transcript>;
export const patches = z
  .array(
    z.strictObject({
      id: z.int().nonnegative(),
      text: clean.refine((s) => !/\s/u.test(s) && lengthOf(s) <= 32),
    }),
  )
  .max(10)
  .refine((a) => new Set(a.map((x) => x.id)).size === a.length);
export type Fixes = z.infer<typeof patches>;
export function corrected(t: Transcript, fixes: Fixes) {
  const words = t.words.slice();
  for (const p of patches.parse(fixes)) {
    if (!words[p.id]) throw Error("Unknown word");
    words[p.id] = { ...words[p.id], text: p.text };
  }
  return transcript.parse({ ...t, words });
}
export function normalize(input: unknown, durationMs: number): Transcript {
  const raw = z
    .object({
      duration: z.number().optional(),
      language: z.literal("en"),
      text: z.string().max(40000),
      words: z
        .array(z.object({ word: z.string(), start: z.number(), end: z.number() }))
        .max(900)
        .optional(),
    })
    .parse(input);
  if (
    raw.duration !== undefined &&
    (!(raw.duration > 0) || Math.abs(raw.duration * 1000 - durationMs) > 250)
  )
    throw Error("Duration mismatch");
  if (raw.text.trim() && !raw.words?.length) throw Error("Missing timestamps");
  const words = (raw.words ?? []).map(({ word, start, end }, id) => {
    if (start < -0.02 || end * 1000 > durationMs + 50 || /[\p{Cc}]/u.test(word))
      throw Error("Invalid word");
    return {
      id,
      text: word.trim(),
      startMs: Math.max(0, Math.round(start * 1000)),
      endMs: Math.min(durationMs, Math.round(end * 1000)),
    };
  });
  return transcript.parse({ version: 1, language: "en", model: ASR, durationMs, words });
}

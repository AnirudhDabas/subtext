import { reviewSchema } from "../lib/core/review";
import { vtt } from "../lib/core/cues";
import { diskMemo } from "./memo";
import { writeFileSync } from "node:fs";
import { args, extract, json, main, metadata, pathFor, target } from "./media";
import { annotate, transcribe } from "../lib/server/cohere";
import { automaticMotion } from "../lib/server/motion";
import { motionIntensity } from "../lib/core/motion";
import { wordEnergy } from "../lib/media/energy";
import { corrected, patches, MODEL } from "../lib/core/transcript";
import { project, verify } from "../lib/core/project";
main(async () => {
  const key = process.env.COHERE_API_KEY ?? "";
  if (!key && !args.cacheOnly) throw Error("Set COHERE_API_KEY in .env.local to prepare a clip.");
  const intensity = motionIntensity.safeParse(args.intensity ?? "expressive");
  if (!intensity.success) throw Error("Choose --intensity expressive or subtle.");
  const out = target(),
    path = pathFor("video"),
    media = await metadata(path);
  const fixes = args.corrections ? patches.parse(json(args.corrections)) : [];
  const review = args.review ? reviewSchema.parse(json(args.review)) : undefined;
  const memo = diskMemo(media.sha256, undefined, args.cacheOnly);
  const wav = extract(path, media.durationMs);
  const t = await transcribe(key, wav, undefined, memo);
  const view = corrected(t, fixes);
  let p = project(media, t, "cohere", fixes);
  if (!args.transcriptOnly && t.words.length) {
    try {
      if (!args.legacy && !review) {
        const motion = await automaticMotion(key, view, memo, undefined, intensity.data);
        p = project(media, t, "cohere", fixes, [], "ready");
        p.kinetic = {
          ...motion,
          version: 2,
          model: MODEL,
          overlaps: [],
          energy: wordEnergy(wav, view.words),
        };
      } else
        p = project(
          media,
          t,
          "cohere",
          fixes,
          await annotate(key, view, undefined, memo, review),
          "ready",
          review,
        );
    } catch (e) {
      if (e instanceof Error && e.name === "Error") console.warn(e.message);
      p = project(media, t, "cohere", fixes, [], "unavailable");
      console.warn("Visuals unavailable. Render with --mode standard.");
    }
  } else if (!t.words.length) console.warn("No speech found.");
  if (review && p.enhancement.status !== "ready")
    throw Error("Reviewed plan unavailable. Previous project retained.");
  writeFileSync(out, JSON.stringify(verify(p, media)), { flag: args.force ? "w" : "wx" });
  if (review) writeFileSync(out + ".vtt", vtt(p.cues), { flag: args.force ? "w" : "wx" });
  console.log(t.words.length, "words,", p.kinetic?.events.length ?? p.scenes.length, "events");
});

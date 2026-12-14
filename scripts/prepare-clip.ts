import { writeFileSync } from "node:fs";
import { args, extract, json, main, metadata, pathFor, target } from "./media";
import { annotate, transcribe } from "../lib/server/cohere";
import { corrected, patches } from "../lib/core/transcript";
import { project, verify } from "../lib/core/project";
main(async () => {
  const key = process.env.COHERE_API_KEY;
  if (!key) throw Error("Set COHERE_API_KEY in .env.local to prepare a clip.");
  const out = target(),
    path = pathFor("video"),
    media = await metadata(path);
  const fixes = args.corrections ? patches.parse(json(args.corrections)) : [];
  const t = await transcribe(key, extract(path, media.durationMs));
  const view = corrected(t, fixes);
  let p = project(media, t, "cohere", fixes);
  if (t.words.length) {
    try {
      p = project(media, t, "cohere", fixes, await annotate(key, view), "ready");
    } catch {
      p.enhancement.status = "unavailable";
      console.warn("Visuals unavailable. Render with --mode standard.");
    }
  } else console.warn("No speech found.");
  writeFileSync(out, JSON.stringify(verify(p, media)), { flag: args.force ? "w" : "wx" });
  console.log(t.words.length, "words,", p.scenes.length, "scenes");
});

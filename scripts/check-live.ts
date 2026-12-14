import { readFileSync, statSync } from "node:fs";
import { main, pathFor } from "./media";
import { automaticMotion } from "../lib/server/motion";
import { transcribe } from "../lib/server/cohere";
import { MODEL, ASR } from "../lib/core/transcript";
main(async () => {
  const key = process.env.COHERE_API_KEY;
  if (!key) throw Error("Set COHERE_API_KEY to check live access.");
  const path = pathFor("audio");
  if (statSync(path).size > 3100000) throw Error("WAV exceeds request limit");
  const start = Date.now(),
    t = await transcribe(key, readFileSync(path));
  console.log(ASR, "verbose_json words:", t.words.length, "ms:", Date.now() - start);
  if (!t.words.length) return;
  const then = Date.now(),
    { events: scenes } = await automaticMotion(key, t);
  console.log(
    MODEL,
    "complete JSON plan, scheduled scenes:",
    scenes.length,
    "ms:",
    Date.now() - then,
  );
});

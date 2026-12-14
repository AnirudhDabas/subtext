import { mkdirSync, writeFileSync } from "node:fs";
import example from "../spec/annotation-example.json";
import { transcript, ASR } from "../lib/core/transcript";
import { compileScenes } from "../lib/core/plan";
import { project, verify } from "../lib/core/project";
import { run, metadata, main, extract } from "./media";
const root = "artifacts/fixtures/";
const base = { scene_id: "network", priority: 2, label_a: "", label_b: "", label_c: "", gloss: "" };
function phrase(s: string, start: number, gap: number) {
  return s
    .split(" ")
    .map((text, i) => ({ text, startMs: start + i * gap, endMs: start + (i + 1) * gap - 30 }));
}
main(async () => {
  mkdirSync(root, { recursive: true });
  for (const name of [
    "story",
    "concept",
    "quiet",
    "silent",
    "stress",
    "delayed",
    "no-audio",
    "offset",
    "browser",
  ]) {
    const portrait = ["stress", "concept"].includes(name),
      web = name === "browser";
    const path = root + name + (web ? ".webm" : ".mp4");
    const color = portrait ? "e4dcd0" : "263940";
    const delayed = name === "delayed";
    const filter =
      "color=c=0x" +
      color +
      ":s=" +
      (portrait ? "540x960" : "960x540") +
      ":r=30:d=12,drawgrid=w=90:h=90:t=1:c=white@0.09,drawbox=x=42:y=34:w=24:h=24:color=0xe7b77f:t=fill:enable=gte(t\\,1.25),drawbox=x=88:y=44:w=254:h=3:c=white@0.4:t=fill,drawbox=x=88:y=40:w=18:h=12:c=white:t=fill:enable=lt(mod(t\\,1)\\,0.5)";
    run([
      "-y",
      "-threads",
      "2",
      "-f",
      "lavfi",
      "-i",
      filter,
      ...(name === "no-audio"
        ? []
        : [
            ...(delayed ? ["-itsoffset", "1.25"] : []),
            "-f",
            "lavfi",
            "-i",
            name === "silent"
              ? "aevalsrc=0:s=48000:d=12"
              : "sine=frequency=440:sample_rate=48000:duration=" + (delayed ? 4 : 12),
            "-af",
            "volume=0.12:enable='not(between(t,2,3))',volume=0:enable='between(t,2,3)'",
          ]),
      ...(name === "offset" ? ["-output_ts_offset", "2"] : []),
      ...(web
        ? ["-c:v", "libvpx-vp9", "-deadline", "realtime", "-c:a", "libopus"]
        : ["-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac"]),
      "-pix_fmt",
      "yuv420p",
      "-metadata",
      "title=Synthetic " + name,
      path,
    ]);
    if (name === "no-audio" || name === "offset") continue;
    const media = await metadata(path);
    const story = ["story", "browser", "delayed"].includes(name);
    const content =
      name === "concept"
        ? [
            ...phrase("The client sends a request to the server for a fresh copy.", 0, 360),
            ...phrase("Latency means the time spent waiting for that response.", 5200, 400),
          ]
        : name === "stress"
          ? phrase(
              "Extraordinarily complicated synchronization instructions require considerable concentration. Wait, wait, really? Yes!",
              0,
              230,
            )
          : name === "silent"
            ? []
            : phrase("Good morning. How are you today?", 0, 420);
    const t = transcript.parse({
      version: 1,
      model: ASR,
      language: "en",
      durationMs: media.durationMs,
      words: story ? example.input.words : content.map((w, id) => ({ ...w, id })),
    });
    const events = story
      ? example.output.events
      : name === "concept"
        ? [
            {
              ...base,
              variant: "sequence",
              anchor_first: 1,
              anchor_last: 7,
              hold_through: 11,
              label_a: "client",
              label_b: "server",
            },
            {
              ...base,
              variant: "definition",
              anchor_first: 12,
              anchor_last: 12,
              hold_through: 18,
              gloss: "time spent waiting",
            },
          ]
        : [];
    const p = project(
      media,
      t,
      "synthetic-fixture",
      [],
      compileScenes(t, { events }),
      t.words.length ? "ready" : "not-run",
    );
    writeFileSync(root + name + ".json", JSON.stringify(verify(p, media)));
    if (delayed) writeFileSync(root + "delayed.wav", extract(path, media.durationMs));
    console.log(
      name,
      p.scenes.map((s) => s.variant),
    );
  }
});

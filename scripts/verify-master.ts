import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import probe from "@ffprobe-installer/ffprobe";
import { GlobalFonts, createCanvas } from "@napi-rs/canvas";
import { verifyMotion } from "./verify-motion";
import { layout } from "../lib/render/overlay";
import { args, inspect, load, main, metadata, pathFor, run } from "./media";

// For source-rate, unscaled AAC masters only. Compare every packet timestamp.
function pts(path: string, track: string) {
  const csv = execFileSync(
    process.env.FFPROBE_PATH || probe.path,
    [
      "-v",
      "error",
      "-select_streams",
      track,
      "-show_entries",
      "packet=pts_time",
      "-of",
      "csv=p=0",
      path,
    ],
    { encoding: "utf8" },
  );
  return csv
    .trim()
    .split(/\r?\n/)
    .filter((x) => /^-?\d/.test(x))
    .map(parseFloat)
    .sort((a, b) => a - b);
}
function audio(path: string) {
  return run([
    "-i",
    path,
    "-map",
    "0:a:0",
    "-c:a",
    "copy",
    "-f",
    "hash",
    "-hash",
    "sha256",
    "pipe:1",
  ])
    .toString()
    .trim();
}
main(async () => {
  const src = pathFor("video"),
    dst = pathFor("out"),
    media = await metadata(src),
    p = load(media);
  const { format, streams } = inspect(dst);
  const [v, a] = streams;
  assert.equal(v.codec_name, "h264");
  assert.equal(v.pix_fmt, "yuv420p");
  assert.equal(a.codec_name, "aac");
  assert.equal(v.width, media.width);
  assert.equal(v.height, media.height);
  assert.equal(
    v.avg_frame_rate,
    inspect(src).streams.find((s) => s.codec_type === "video")?.avg_frame_rate,
  );
  assert.ok(Math.abs(+format.duration * 1000 - media.durationMs) < 1);
  const hash = audio(src);
  assert.equal(audio(dst), hash);
  console.log(hash);
  for (const track of ["v:0", "a:0"]) {
    const original = pts(src, track),
      output = pts(dst, track);
    assert.equal(output.length, original.length);
    const delta = Math.max(...output.map((x, i) => Math.abs(x - original[i])));
    console.log(track, output.length, "timestamps, maximum delta (seconds)", delta);
    assert.ok(delta < 0.0001);
  }
  const raw = run([
    "-xerror",
    "-i",
    dst,
    "-map",
    "0:v:0",
    "-vf",
    "scale=48:48",
    "-vsync",
    "0",
    "-pix_fmt",
    "gray",
    "-f",
    "rawvideo",
    "pipe:1",
  ]);
  assert.equal(raw.length, Number(v.nb_frames) * 2304);
  for (let i = 0; i < raw.length; i += 2304)
    assert.ok(
      raw.subarray(i, i + 2304).some((x) => x > 30),
      "Black frame at " + i / 2304,
    );
  GlobalFonts.registerFromPath("public/fonts/inter.woff", "Inter");
  const c = createCanvas(v.width, v.height).getContext("2d") as unknown as CanvasRenderingContext2D;
  for (const q of p.cues) {
    const box = layout(c, p, q, v.width, v.height, q.startMs, false);
    assert.ok(
      box.lines.length <= 2 &&
        box.top > 0 &&
        box.lines.every((x) => c.measureText(x).width <= box.max + 0.5),
      "Caption overflows at " + q.startMs,
    );
  }
  if (p.kinetic) verifyMotion(p, pts(dst, "v:0"), args.report);
  for (const scene of p.scenes)
    assert.ok(!p.review?.cuts.some((t) => t > scene.startMs && t < scene.endMs));
  console.log(
    v.width,
    v.height,
    v.avg_frame_rate,
    format.duration,
    p.cues.length,
    "cues checked,",
    p.kinetic?.events.length ?? p.scenes.length,
    p.kinetic ? "motion events" : "scenes",
  );
  console.log(
    "Timestamp digest",
    createHash("sha256")
      .update(JSON.stringify(pts(dst, "v:0")))
      .digest("hex"),
  );
});

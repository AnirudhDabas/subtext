import { spawn } from "node:child_process";
import { once } from "node:events";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import { renameSync, rmSync, existsSync } from "node:fs";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { drawOverlay } from "../lib/render/overlay";
import { args, ffmpeg, inspect, load, main, metadata, pathFor, target } from "./media";
main(async () => {
  const video = pathFor("video"),
    out = target(),
    m = await metadata(video),
    p = load(m),
    mode = args.mode ?? "enhanced";
  if (
    !["standard", "enhanced"].includes(mode) ||
    (mode === "enhanced" && p.enhancement.status !== "ready")
  )
    throw Error("Use --mode standard for a project without visuals.");
  if (!/\.mp4$/i.test(out)) throw Error("Choose an .mp4 output");
  if (
    !GlobalFonts.registerFromPath("public/fonts/inter.woff", "Inter") ||
    !GlobalFonts.registerFromPath("public/fonts/display.woff", "SubtextDisplay")
  )
    throw Error("Unable to load Inter.");
  const streamsIn = inspect(video).streams;
  const original = streamsIn.find((s) => s.codec_type === "video");
  const audio = streamsIn.find((s) => s.codec_type === "audio");
  const [num, den] = (original?.avg_frame_rate ?? "").split("/").map(Number);
  const sourceRate =
    original &&
    original.avg_frame_rate === original.r_frame_rate &&
    num / den >= 15 &&
    num / den <= 60 &&
    Number(original.nb_frames) > 0 &&
    Math.abs((Number(original.nb_frames) * den) / num - Number(original.duration)) < 0.002 &&
    Number(original.start_time) === 0;
  const rate = sourceRate ? original.avg_frame_rate : "30";
  const fps = sourceRate ? num / den : 30;
  const count = sourceRate ? Number(original.nb_frames) : Math.ceil((m.durationMs * fps) / 1000);
  const k = Math.min(1, 1920 / Math.max(m.width, m.height));
  const w = 2 * Math.floor((m.width * k) / 2),
    h = 2 * Math.floor((m.height * k) / 2);
  const canvas = createCanvas(w, h),
    c = canvas.getContext("2d");
  const temp = out + "." + randomUUID() + ".mp4";
  const ff = spawn(
    ffmpeg,
    [
      "-v",
      "error",
      "-i",
      video,
      "-f",
      "rawvideo",
      "-pixel_format",
      "rgba",
      "-video_size",
      w + "x" + h,
      "-framerate",
      rate,
      "-i",
      "pipe:0",
      "-filter_complex",
      "[0:v:0]" +
        (sourceRate ? "" : "fps=30:start_time=0,") +
        "scale=" +
        w +
        ":" +
        h +
        ",setsar=1[base];[base][1:v:0]overlay=0:0:format=yuv420:eof_action=pass[out]",
      "-map",
      "[out]",
      "-map",
      "0:a:0",
      "-map_metadata",
      "-1",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      ...(audio?.codec_name === "aac" ? ["copy"] : ["aac", "-b:a", "160k"]),
      "-movflags",
      "+faststart",
      "-t",
      String(m.durationMs / 1000),
      temp,
    ],
    { stdio: ["pipe", "ignore", "pipe"] },
  );
  ff.stderr.resume();
  async function* frames() {
    for (let n = 0; n < count; n++) {
      drawOverlay(
        c as unknown as CanvasRenderingContext2D,
        p,
        Math.round((1000 * n) / fps),
        w,
        h,
        mode === "standard" ? "standard" : "enhanced",
        false,
        false,
      );
      yield Buffer.from(c.getImageData(0, 0, w, h).data.buffer);
    }
  }
  const done = once(ff, "close");
  try {
    const [[code]] = await Promise.all([done, pipeline(frames(), ff.stdin)]);
    if (code !== 0) throw Error();
    const { streams, format } = inspect(temp);
    if (
      !streams.some(
        (s) =>
          s.codec_name === "h264" &&
          s.width === w &&
          s.height === h &&
          s.pix_fmt === "yuv420p" &&
          (!sourceRate || (s.avg_frame_rate === rate && Number(s.nb_frames) === count)),
      ) ||
      !streams.some((s) => s.codec_name === "aac") ||
      Math.abs(Number(format.duration) * 1000 - m.durationMs) > 100
    )
      throw Error();
    if (existsSync(out) && !args.force) throw Error();
    renameSync(temp, out);
    console.log(p.provenance, mode, w + "x" + h, "H.264/AAC", format.duration, "seconds");
  } catch {
    ff.kill();
    await done.catch(() => {});
    rmSync(temp, { force: true });
    throw Error("MP4 export failed. Check FFmpeg H.264/AAC support and output permissions.");
  }
});

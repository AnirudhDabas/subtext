import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, readFileSync, statSync, existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { parseArgs } from "node:util";
import ff from "@ffmpeg-installer/ffmpeg";
import probe from "@ffprobe-installer/ffprobe";
import { media, type Media } from "../lib/core/transcript";
import { ProjectError, verify } from "../lib/core/project";
import { wav, validate } from "../lib/media/wav";
export const ffmpeg = process.env.FFMPEG_PATH || ff.path;
export function run(args: string[]) {
  return execFileSync(ffmpeg, ["-v", "error", ...args], {
    maxBuffer: 8 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}
export function main(fn: () => Promise<void>) {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  fn().catch((err) => {
    console.error(
      err instanceof ProjectError ||
        (err instanceof Error && err.name === "Error" && !err.message.startsWith("Command failed"))
        ? err.message
        : "Processing failed. Check FFmpeg, input format and project data.",
    );
    process.exitCode = 1;
  });
}
const str = { type: "string" } as const;
export const args = parseArgs({
  options: {
    video: str,
    project: str,
    out: str,
    mode: str,
    intensity: str,
    rights: str,
    audio: str,
    report: str,
    corrections: str,
    cacheOnly: { type: "boolean" },
    legacy: { type: "boolean" },
    transcriptOnly: { type: "boolean" },
    review: str,
    force: { type: "boolean" },
  },
}).values;
export function pathFor(key: "video" | "project" | "out" | "audio") {
  const value = args[key];
  if (!value) throw Error("Provide --" + key);
  return resolve(value);
}
export function target() {
  const out = pathFor("out");
  if (
    [args.video, args.project, args.corrections, args.review].some(
      (x) => x && resolve(x).toLowerCase() === out.toLowerCase(),
    ) ||
    (!args.force && existsSync(out))
  )
    throw Error("Choose a new output path or use --force for an existing output.");
  mkdirSync(dirname(out), { recursive: true });
  return out;
}
export function json(path: string) {
  if (!existsSync(path)) throw Error("Project or input JSON not found. Check the path.");
  if (statSync(path).size > 512 * 1024) throw Error("Project too large");
  try {
    return JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch {
    throw Error("Cannot read input JSON. Check its format.");
  }
}
export function load(m: Media) {
  return verify(json(pathFor("project")), m);
}
type Stream = {
  codec_type: string;
  codec_name: string;
  avg_frame_rate: string;
  r_frame_rate: string;
  nb_frames: string;
  pix_fmt: string;
  width: number;
  height: number;
  sample_aspect_ratio?: string;
  start_time: string;
  duration?: string;
  tags?: { rotate?: string };
  side_data_list?: { rotation?: number }[];
  channels: number;
  sample_rate: string;
};
export function inspect(path: string) {
  return JSON.parse(
    execFileSync(
      process.env.FFPROBE_PATH || probe.path,
      [
        "-v",
        "error",
        "-protocol_whitelist",
        "file,pipe",
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        path,
      ],
      { encoding: "utf8" },
    ),
  ) as { streams: Stream[]; format: { duration: string; format_name: string } };
}
export async function metadata(path: string) {
  if (!existsSync(path)) throw Error("Source video not found. Check --video.");
  if (statSync(path).size > 100 * 1024 * 1024) throw Error("Video exceeds 100 MiB");
  const { streams, format } = inspect(path);
  const videos = streams.filter((x) => x.codec_type === "video"),
    audio = streams.filter((x) => x.codec_type === "audio");
  const [v] = videos,
    [a] = audio;
  if (!a) throw Error("No audio track found.");
  const durationMs = Math.round(Number(format.duration) * 1000);
  if (
    videos.length !== 1 ||
    audio.length !== 1 ||
    !/(mp4|webm)/.test(format.format_name) ||
    !["h264", "vp9", "vp8", "av1"].includes(v.codec_name) ||
    !["aac", "opus", "vorbis"].includes(a.codec_name) ||
    a.channels > 2 ||
    +a.sample_rate > 96000 ||
    !(Math.abs(+v.start_time) <= 0.05) ||
    Number(v.tags?.rotate) ||
    v.side_data_list?.some((x) => x.rotation) ||
    !["1:1", "N/A", undefined].includes(v.sample_aspect_ratio) ||
    (v.duration && Math.abs(+v.duration * 1000 - durationMs) > 250)
  )
    throw Error("Convert to zero-origin square-pixel H.264 MP4 with stereo AAC.");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return media.parse({ sha256: hash.digest("hex"), durationMs, width: v.width, height: v.height });
}
export function extract(path: string, ms: number) {
  const bytes = wav(
    run([
      "-i",
      path,
      "-map",
      "0:a:0",
      "-af",
      "aresample=16000:async=1:first_pts=0,apad,atrim=end_sample=" + ms * 16,
      "-ac",
      "1",
      "-ar",
      "16000",
      "-f",
      "s16le",
      "pipe:1",
    ]),
  );
  if (validate(bytes) !== ms) throw Error("Audio timing mismatch");
  return bytes;
}

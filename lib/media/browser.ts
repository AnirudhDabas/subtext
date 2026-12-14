import { media, type Media } from "../core/transcript";
import { placement, encode } from "./wav";
export const conversion = "Try Chrome or convert to a zero-origin H.264 MP4 with AAC audio.";
export async function identify(file: File, v: HTMLVideoElement) {
  const durationMs = Math.round(v.duration * 1000);
  const dimensions = { durationMs, width: v.videoWidth, height: v.videoHeight };
  if (!media.safeParse({ ...dimensions, sha256: "0".repeat(64) }).success)
    throw Error("Use a 0.5 to 90 second video up to 8.3 megapixels.");
  const sha256 = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  return { ...dimensions, sha256 };
}
export async function audio(file: File, m: Media, signal: AbortSignal) {
  const { Input, ALL_FORMATS, BlobSource, AudioBufferSink, Mp4InputFormat, WebMInputFormat } =
    await import("mediabunny");
  signal.throwIfAborted();
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const close = () => input.dispose();
  signal.addEventListener("abort", close);
  try {
    const format = await input.getFormat();
    const videos = await input.getVideoTracks(),
      tracks = await input.getAudioTracks();
    const video = videos[0],
      track = await input.getPrimaryAudioTrack();
    if (!track) throw Error("No audio track found. Choose a video with speech.");
    if (
      !(format instanceof Mp4InputFormat || format instanceof WebMInputFormat) ||
      videos.length !== 1 ||
      tracks.length !== 1
    )
      throw Error(conversion);
    const ratio = await video.getPixelAspectRatio(),
      seconds = m.durationMs / 1000;
    if (
      ratio.num !== ratio.den ||
      (await video.getRotation()) ||
      Math.abs(await video.getFirstTimestamp()) > 0.05 ||
      Math.abs((await video.computeDuration()) - seconds) > 0.25 ||
      (await video.getDisplayWidth()) !== m.width ||
      (await video.getDisplayHeight()) !== m.height ||
      !["avc", "vp8", "vp9", "av1"].includes((await video.getCodec()) ?? "")
    )
      throw Error(conversion);
    if (
      !["opus", "aac", "vorbis"].includes((await track.getCodec()) ?? "") ||
      (await track.getNumberOfChannels()) > 2 ||
      (await track.getSampleRate()) > 96000 ||
      !(await track.canDecode())
    )
      throw Error("Audio decoding unavailable. Try Chrome or use the local prepare command.");
    const ctx = new OfflineAudioContext(1, m.durationMs * 16, 16000);
    let end = 0,
      bytes = 0,
      count = 0;
    for await (const { timestamp, buffer } of new AudioBufferSink(track).buffers()) {
      signal.throwIfAborted();
      bytes += buffer.length * buffer.numberOfChannels * 4;
      if (
        ++count > 12000 ||
        bytes > 80 * 1024 * 1024 ||
        !Number.isFinite(timestamp) ||
        timestamp < -0.25 ||
        timestamp > seconds + 0.25
      )
        throw Error(conversion);
      const part = placement(timestamp, buffer.duration, end, seconds);
      if (!part.length) continue;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(part.at, part.offset, part.length);
      end = part.at + part.length;
    }
    if (!end) throw Error(conversion);
    const result = await ctx.startRendering();
    signal.throwIfAborted();
    return encode(result.getChannelData(0));
  } finally {
    signal.removeEventListener("abort", close);
    close();
  }
}

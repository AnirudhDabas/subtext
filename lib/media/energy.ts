import { validate } from "./wav";
import type { Word } from "../core/transcript";

// Log RMS relative to the recording. Limit the influence of silence and isolated peaks.
export function wordEnergy(wav: Uint8Array, spans: Pick<Word, "startMs" | "endMs">[]) {
  const duration = validate(wav),
    pcm = new DataView(wav.buffer, wav.byteOffset + 44);
  const db = spans.map(({ startMs, endMs }) => {
    if (startMs < 0 || startMs >= endMs || endMs > duration) throw Error("Invalid audio interval");
    let squares = 0;
    for (let n = startMs * 16; n < endMs * 16; n++) squares += pcm.getInt16(n * 2, true) ** 2;
    return 10 * Math.log10(1 + squares / ((endMs - startMs) * 16));
  });
  const sorted = db.slice().sort((a, b) => a - b),
    low = sorted[Math.floor(db.length * 0.1)],
    high = sorted[Math.floor(db.length * 0.9)];
  return db.map(
    (x) => Math.round(1000 * Math.min(1, Math.max(0, (x - low) / Math.max(6, high - low)))) / 1000,
  );
}

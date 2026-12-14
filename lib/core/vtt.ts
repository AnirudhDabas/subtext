import { clean } from "./transcript";
import type { Cue } from "./cues";
function parseTime(s: string) {
  const m = s.match(/^(?:(\d\d):)?([0-5]\d):([0-5]\d)\.(\d{3})$/);
  if (!m) throw Error("Invalid timestamp");
  return ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + Number(m[4]);
}
// Plain WebVTT is a native text track. It never creates word timings.
export function parseVtt(raw: string, durationMs: number): Cue[] {
  const [header, ...blocks] = raw
    .replaceAll("\r", "")
    .trim()
    .split(/\n{2,}/);
  if (header !== "WEBVTT" || blocks.length > 900 || !blocks.length) throw Error("Expected WEBVTT");
  let end = 0;
  return blocks.map((block, id) => {
    const lines = block.split("\n");
    if (!lines[0].includes("-->")) lines.shift();
    const times = lines.shift()?.split(" --> ");
    if (times?.length !== 2) throw Error("Invalid cue");
    const startMs = parseTime(times[0]),
      endMs = parseTime(times[1]);
    const text = lines
      .map((s) => clean.parse(s))
      .join(" ")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&");
    if (startMs < end || endMs <= startMs || endMs > durationMs || !text || lines.length > 2)
      throw Error("Invalid cue");
    end = endMs;
    return { id, startMs, endMs, text, firstWord: -1, lastWord: -1 };
  });
}

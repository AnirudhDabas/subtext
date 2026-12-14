import { lengthOf, type Word } from "./transcript";
export function join(words: Word[]) {
  return words
    .map((w) => w.text)
    .join(" ")
    .replace(/ +([.,!?:;%)}\]”])/g, "$1")
    .replace(/([(“[]) +/g, "$1")
    .replace(/ (n['’]t|['’](?:s|m|ve|d|ll|re))\b/gi, "$1")
    .replace(/(\d)\. (?=\d)/g, "$1.")
    .replace(/(\w) (['’]) (\w)/g, "$1$2$3");
}
export type Cue = {
  id: number;
  firstWord: number;
  lastWord: number;
  startMs: number;
  endMs: number;
  text: string;
};
export function cues(words: Word[], durationMs: number) {
  const out: Cue[] = [];
  for (let a = 0; a < words.length; ) {
    let b = a,
      phrase = -1;
    while (b + 1 < words.length) {
      const w = words[b],
        n = words[b + 1];
      if (n.startMs === words[a].startMs) {
        b++;
        continue;
      }
      if (/[.?!][”"']?$/.test(w.text) || n.startMs - w.endMs >= 450) break;
      if (b - a >= 3 && (/[,;:]$/.test(w.text) || n.startMs - w.endMs >= 220)) phrase = b;
      if (
        b - a >= 9 ||
        n.endMs - words[a].startMs > 3400 ||
        lengthOf(join(words.slice(a, b + 2))) > 80
      ) {
        if (phrase >= a && words[phrase + 1].startMs > words[a].startMs) b = phrase;
        else if (
          b - a >= 6 &&
          words[b - 1].startMs > words[a].startMs &&
          words[b + 2] &&
          /[.!?]$/.test(words[b + 2].text)
        )
          b -= 2;
        break;
      }
      b++;
    }
    out.push({
      id: out.length,
      firstWord: a,
      lastWord: b,
      startMs: words[a].startMs,
      endMs: Math.min(words[b].endMs + 200, words[b + 1]?.startMs ?? durationMs),
      text: join(words.slice(a, b + 1)),
    });
    a = b + 1;
  }
  return out;
}
function stamp(ms: number) {
  return new Date(ms).toISOString().slice(11, 23);
}
export function vtt(list: Cue[]) {
  return (
    "WEBVTT\n\n" +
    list
      .map(
        (c) =>
          stamp(c.startMs) +
          " --> " +
          stamp(c.endMs) +
          "\n" +
          c.text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") +
          "\n\n",
      )
      .join("")
  );
}

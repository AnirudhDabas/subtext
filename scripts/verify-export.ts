import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import { extract, inspect, main, run } from "./media";
main(async () => {
  const path = "artifacts/delayed.mp4";
  const { format, streams } = inspect(path);
  assert.equal(streams[0].codec_name, "h264");
  assert.equal(streams[1].codec_name, "aac");
  assert.equal(streams[0].width, 960);
  assert.equal(streams[0].height, 540);
  assert.ok(Math.abs(+format.duration - 12) <= 1 / 30);
  const bytes = extract(path, 12000);
  const a = new Int16Array(bytes.buffer, 44);
  const start = a.findIndex((x) => Math.abs(x) > 50) / 16000;
  assert.ok(Math.abs(start - 1.25) < 0.04);
  assert.ok(a.slice(36000, 46000).every((x) => Math.abs(x) < 50));
  assert.ok(a.slice(75000, 79000).some((x) => Math.abs(x) > 50));
  const options = ["-i", path];
  const strip = run([
    ...options,
    "-vf",
    "crop=4:4:52:42",
    "-frames:v",
    "45",
    "-pix_fmt",
    "rgb24",
    "-f",
    "rawvideo",
    "pipe:1",
  ]);
  const marker = Array.from({ length: 45 }, (_, i) => strip[i * 48]).findIndex((red) => red > 170);
  assert.equal(marker, 38);
  const caption = run([
    ...options,
    "-vf",
    "crop=180:90:390:380",
    "-frames:v",
    "45",
    "-pix_fmt",
    "rgb24",
    "-f",
    "rawvideo",
    "pipe:1",
  ]);
  const first = Array.from({ length: 45 }, (_, i) =>
    caption.subarray(i * 48600, (i + 1) * 48600).some((x, j) => j % 3 === 0 && x > 110),
  ).indexOf(true);
  assert.ok(Math.abs(first / 30 - 1.28) <= 1 / 30);
  for (const t of [2.1, 7, 9.6])
    writeFileSync(
      "artifacts/render" + t + ".png",
      run([
        ...options,
        "-ss",
        String(t),
        "-frames:v",
        "1",
        "-f",
        "image2pipe",
        "-vcodec",
        "png",
        "pipe:1",
      ]),
    );
  console.log("Audio onset", start, "s. Marker frame", marker, "first scale frame", first);
});

import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const base = "http://127.0.0.1:3101",
  root = "artifacts/fixtures/";
const story = JSON.parse(readFileSync(root + "delayed.json", "utf8"));
const upload = async (p: Page, file = "delayed.mp4") => {
  await p.getByLabel("Video file").setInputFiles(root + file);
  await expect(p.getByText("Generate new captions")).toBeVisible();
};
test("real browser WAV, retained Standard, retry and explicit Off", async ({ page: p }) => {
  let onset = -1,
    calls = 0,
    plans = 0;
  await p.route("**/api/transcribe", async (r) => {
    calls++;
    const bytes = r.request().postDataBuffer();
    if (bytes) {
      const samples = new Int16Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length - 44) / 2);
      onset = samples.findIndex((x) => Math.abs(x) > 50) / 16000;
      console.log("browser tone", onset, samples.length);
    }
    await r.fulfill({ json: { transcript: story.transcript, token: "synthetic-test-token" } });
  });
  await p.route("**/api/annotate", async (r) => {
    plans++;
    if (plans === 1)
      return r.fulfill({ status: 502, json: { error: { message: "Test failure" } } });
    await p.getByLabel("Captions: standard").click();
    await p.getByRole("button", { name: "off", exact: true }).click();
    await r.fulfill({
      json: {
        scenes: story.scenes,
        model: story.enhancement.model,
        status: "ready",
        plannerVersion: 1,
      },
    });
  });
  await p.goto(base);
  await upload(p);
  expect(calls).toBe(0);
  await p.getByText("Generate new captions").click();
  await expect(p.getByText(/Visual captions unavailable/)).toBeVisible();
  expect(Math.abs(onset - 1.25)).toBeLessThan(0.04);
  await expect(p.getByLabel("Captions: standard")).toBeVisible();
  await p.getByText("Retry enhancement").click();
  await expect(p.getByText("Download captions")).toBeVisible();
  await expect(p.getByLabel("Captions: off")).toBeVisible();
  expect([calls, plans]).toEqual([1, 2]);
});
test("browser requests a word track and downloads a replayable energy plan", async ({
  page: p,
}) => {
  await p.route("**/api/transcribe", (r) =>
    r.fulfill({ json: { transcript: story.transcript, token: "synthetic-test-token" } }),
  );
  await p.route("**/api/annotate", async (r) => {
    expect(r.request().postDataJSON().plannerVersion).toBe(2);
    await r.fulfill({
      json: {
        groups: story.cues.map((q: { lastWord: number }) => [q.lastWord]),
        events: [],
        model: story.enhancement.model,
        plannerVersion: 2,
        status: "ready",
      },
    });
  });
  await p.goto(base);
  await upload(p);
  await p.getByText("Generate new captions").click();
  await expect(p.getByLabel("Captions: enhanced")).toBeVisible();
  const pending = p.waitForEvent("download");
  await p.getByText("Download project").click();
  const file = await (await pending).path();
  const q = JSON.parse(readFileSync(file, "utf8"));
  expect(q.kinetic.energy).toHaveLength(story.transcript.words.length);
  await p
    .getByLabel("Project file")
    .setInputFiles({
      name: "plan.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(q)),
    });
  await expect(p.getByLabel("Captions: enhanced")).toBeVisible();
});
test("cancel, replacement and silent response", async ({ page: p }) => {
  let calls = 0;
  await p.route("**/api/**", async (r) => {
    if (++calls <= 2) return;
    await r.fulfill({
      json: { transcript: { ...story.transcript, words: [] }, token: "synthetic-test-token" },
    });
  });
  await p.goto(base);
  await upload(p);
  for (let i = 0; i < 2; i++) {
    await p.getByText("Generate new captions").click();
    await expect.poll(() => calls).toBe(i + 1);
    if (i === 0) {
      await p.getByText("Cancel", { exact: true }).click();
      await expect(p.getByText("Cancelled.")).toBeVisible();
    } else await upload(p, "quiet.mp4");
  }
  await p.getByText("Generate new captions").click();
  await expect(p.getByText("No speech found.")).toBeVisible();
  expect(calls).toBe(3);
});
test("unsupported timeline, missing audio and invalid files", async ({ page: p }) => {
  await p.route("**/api/**", (r) => r.abort());
  await p.goto(base);
  await upload(p, "no-audio.mp4");
  await p.getByText("Generate new captions").click();
  await expect(p.getByText(/No audio track/)).toBeVisible();
  await upload(p, "offset.mp4");
  await p.getByText("Generate new captions").click();
  await expect(p.getByText(/zero-origin/)).toBeVisible();
  await p
    .getByLabel("Video file")
    .setInputFiles({ name: "wrong.mp4", mimeType: "video/mp4", buffer: Buffer.from("bad") });
  await expect(p.getByText(/Cannot play/)).toBeVisible();
});

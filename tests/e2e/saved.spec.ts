import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const clip = "examples/browser.mp4";
const saved = "examples/browser.project.json";
const recording = JSON.parse(readFileSync(saved, "utf8"));

test("saved captions reopen by file hash, survive a rename and never request inference", async ({
  page,
}) => {
  await page.route("**/approved-project", (r) => r.fulfill({ status: 204 }));
  const api: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/")) api.push(r.url());
  });
  await page.goto("http://127.0.0.1:3101/");
  const video = page.getByLabel("Video file"),
    project = page.getByLabel("Project file");
  await video.setInputFiles(clip);
  await expect(page.getByText("Generate new captions")).toBeVisible();
  await expect(page.getByText("Open browser copy")).toHaveCount(0);
  await project.setInputFiles(saved);
  await expect(page.getByLabel("Captions: enhanced")).toBeVisible();
  await page.getByText("Save in browser").click();
  const pixels = async (seconds: number) =>
    page.locator("video").evaluate(async (el: HTMLVideoElement, t) => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => {
        el.onseeked = () => resolve();
        el.currentTime = t;
      });
      return document.querySelector("canvas")?.toDataURL();
    }, seconds);
  const original = await pixels(3.12);
  expect(original).toBeTruthy();
  expect(original === (await pixels(8.3))).toBe(false);
  await page.reload();
  await video.setInputFiles({
    name: "renamed.mp4",
    mimeType: "video/mp4",
    buffer: readFileSync(clip),
  });
  await expect(page.getByText("Browser copy restored.")).toBeVisible();
  await expect(page.getByLabel("Captions: enhanced")).toBeVisible();
  expect(original === (await pixels(3.12))).toBe(true);
  const pending = page.waitForEvent("download");
  await page.getByText("Download project").click();
  expect(JSON.parse(readFileSync(await (await pending).path(), "utf8"))).toEqual(recording);
  await project.setInputFiles({
    name: "future.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...recording, rendererVersion: 99 })),
  });
  await expect(page.getByText(/Unsupported project/)).toBeVisible();
  await expect(page.getByLabel("Captions: enhanced")).toBeVisible();
  const other = Buffer.concat([readFileSync(clip), Buffer.from([0, 0, 0, 8, 102, 114, 101, 101])]);
  await video.setInputFiles({ name: "browser.mp4", mimeType: "video/mp4", buffer: other });
  await expect(page.getByText("Open saved project or VTT")).toBeVisible();
  await expect(page.getByText("Open browser copy")).toHaveCount(0);
  await project.setInputFiles(saved);
  await expect(page.getByText(/Different video/)).toBeVisible();
  await video.setInputFiles(clip);
  await page.getByText("Forget browser copy").click();
  await expect(page.getByText("Open browser copy")).toHaveCount(0);
  expect(api).toEqual([]);
});

test("missing display font gives an actionable native fallback", async ({ page }) => {
  await page.route("**/fonts/display.woff", (route) => route.abort());
  await page.goto("/");
  await page.getByLabel("Video file").setInputFiles(clip);
  await expect(page.getByText("Open saved project or VTT")).toBeVisible();
  await page.getByLabel("Project file").setInputFiles(saved);
  await expect(page.getByText(/Using native captions/)).toBeVisible();
  await expect(page.locator("video track")).toHaveCount(1);
  await expect(page.locator("canvas")).toBeHidden();
});

test("approval wins over browser copy, regeneration requests fresh words and never overwrites approval", async ({
  page,
}) => {
  let restores = 0,
    transcriptions = 0,
    plans = 0;
  await page.route("**/approved-project", async (r) => {
    expect(r.request().postDataJSON()).toEqual(recording.media);
    restores++;
    await r.fulfill({ json: recording });
  });
  await page.route("**/api/transcribe", async (r) => {
    transcriptions++;
    expect(r.request().postDataBuffer()?.subarray(0, 4).toString()).toBe("RIFF");
    await r.fulfill({ json: { transcript: recording.transcript, token: "offline-test" } });
  });
  await page.route("**/api/annotate", async (r) => {
    plans++;
    expect(r.request().postDataJSON()).toMatchObject({
      token: "offline-test",
      intensity: "subtle",
      corrections: [],
    });
    await r.fulfill({
      json: {
        model: recording.kinetic.model,
        status: "ready",
        plannerVersion: 2,
        groups: recording.kinetic.groups,
        events: [],
      },
    });
  });
  await page.goto("http://127.0.0.1:3101/");
  await page.evaluate(
    (key) => localStorage.setItem("subtext:project:" + key, "invalid"),
    recording.media.sha256,
  );
  await page.getByLabel("Video file").setInputFiles(clip);
  await expect(page.getByText("Approved project restored.")).toBeVisible();
  const intensity = page.getByLabel("Animation intensity");
  await expect(intensity).toHaveValue("expressive");
  await intensity.selectOption("subtle");
  expect([restores, transcriptions, plans]).toEqual([1, 0, 0]);
  await page.getByText("Regenerate with Cohere").click();
  await expect(page.getByText("New captions generated with Cohere.")).toBeVisible();
  const pending = page.waitForEvent("download");
  await page.getByText("Download project").click();
  expect(JSON.parse(readFileSync(await (await pending).path(), "utf8")).kinetic.events).toEqual([]);
  await page.reload();
  await page.getByLabel("Video file").setInputFiles(clip);
  await expect(page.getByText("Approved project restored.")).toBeVisible();
  expect([restores, transcriptions, plans]).toEqual([2, 1, 1]);
});

test("upload and playback fit one viewport, including short landscape screens", async ({
  page,
}) => {
  const sizes = [
    [1366, 768],
    [1280, 720],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [375, 667],
    [320, 568],
    [844, 390],
    [568, 320],
  ];
  async function checkLayout() {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const problems = await page.evaluate(async () => {
        await document.fonts.ready;
        const root = document.documentElement;
        const errors: string[] = [];
        if (root.scrollHeight > innerHeight || root.scrollWidth > innerWidth)
          errors.push("page scroll");
        const footer = document.querySelector("footer")?.getBoundingClientRect();
        const header = document.querySelector("header")?.getBoundingClientRect();
        if (!header || !footer) return ["missing page chrome"];
        for (const el of document.querySelectorAll<HTMLElement>(
          ".empty > *, .player, .tools, .controls button, .actions button, .consent select, .pop",
        )) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          if (r.left < 0 || r.right > innerWidth || r.top < header.bottom || r.bottom > footer.top)
            errors.push(el.getAttribute("aria-label") || el.className);
        }
        return errors;
      });
      expect(problems, width + "x" + height).toEqual([]);
    }
  }
  await page.route("**/approved-project", (r) => r.fulfill({ status: 204 }));
  await page.goto("http://127.0.0.1:3101/");
  await checkLayout();
  await page.getByLabel("Video file").setInputFiles(clip);
  await expect(page.getByText("Generate new captions")).toBeVisible();
  await checkLayout();
  await page.getByLabel("Project file").setInputFiles(saved);
  await expect(page.getByLabel("Captions: enhanced")).toBeVisible();
  await page.getByRole("button", { name: "Save in browser" }).click();
  await page.getByLabel("Playback settings").click();
  await checkLayout();
  await expect(page.getByRole("button", { name: "Download project" })).toBeInViewport({ ratio: 1 });
});

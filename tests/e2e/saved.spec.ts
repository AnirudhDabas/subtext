import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const clip = "examples/browser.mp4";
const saved = "examples/browser.project.json";
const recording = JSON.parse(readFileSync(saved, "utf8"));

test("saved captions reopen by file hash, survive a rename and never request inference", async ({
  page,
}) => {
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
  await page.getByText("Open browser copy").click();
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

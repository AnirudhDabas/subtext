import { test, expect, type Page } from "@playwright/test";
test("development fixture is cached and makes no inference calls", async ({ page: p }) => {
  let calls = 0;
  p.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/api/")) calls++;
  });
  await p.goto("/?fixture=story");
  await expect(p.getByText(/Synthetic fixture/)).toBeVisible({ timeout: 30000 });
  await seek(p, 2.1);
  await p.getByLabel("Captions: enhanced").click();
  await p.getByRole("button", { name: "standard", exact: true }).click();
  expect(calls).toBe(0);
});
const root = "artifacts/fixtures/";
async function load(p: Page, name: string) {
  await p.getByLabel("Video file").setInputFiles(root + name + ".mp4");
  await expect(p.getByRole("button", { name: "Open saved project or VTT" })).toBeVisible();
  await p.getByLabel("Project file").setInputFiles(root + name + ".json");
  await expect(p.getByText(/Synthetic fixture/)).toBeVisible();
}
async function seek(p: Page, t: number) {
  await p.locator("video").evaluate(
    (v: HTMLVideoElement, s) =>
      new Promise<void>((resolve) => {
        v.addEventListener("seeked", () => resolve(), { once: true });
        v.currentTime = s;
      }),
    t,
  );
  await p.evaluate(() => document.fonts.ready);
}
const shot = (p: Page, name: string) =>
  p.screenshot({ path: "artifacts/" + name + ".png", fullPage: true, caret: "initial" });
for (const mobile of [false, true])
  test(mobile ? "mobile" : "desktop", async ({ page: p }) => {
    const suffix = mobile ? "-mobile" : "";
    if (mobile) await p.setViewportSize({ width: 390, height: 844 });
    p.on("pageerror", (e) => console.error(e.message));
    await p.goto("/");
    await p.waitForLoadState("networkidle");
    await shot(p, "empty" + suffix);
    await load(p, "story");
    for (const [name, t] of Object.entries({ scale: 2.1, spatial: 7, action: 9.6 })) {
      await seek(p, t);
      await shot(p, name + suffix);
    }
    const player = p.getByLabel("Video player");
    const pixels = () => p.locator("canvas").evaluate((c: HTMLCanvasElement) => c.toDataURL());
    const still = await pixels();
    await p.waitForTimeout(250);
    expect((await pixels()) === still).toBe(true);
    await seek(p, 2);
    await seek(p, 9.6);
    expect((await pixels()) === still).toBe(true);
    await seek(p, 11.9);
    await p.getByRole("button", { name: "Play", exact: true }).click();
    await expect
      .poll(() => p.locator("video").evaluate((v: HTMLVideoElement) => v.ended))
      .toBe(true);
    await p.getByRole("button", { name: "Play", exact: true }).click();
    await expect
      .poll(() => p.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeLessThan(2);
    await p.getByRole("button", { name: "Pause", exact: true }).click();
    await seek(p, 9.6);
    await player.focus();
    await p.keyboard.press("c");
    await expect(p.getByLabel("Captions: off")).toBeVisible();
    await p.keyboard.press("c");
    await shot(p, "standard" + suffix);
    await p.keyboard.press("Space");
    await expect(p.getByLabel("Pause", { exact: true })).toBeVisible();
    await p.keyboard.press("c");
    await p.keyboard.press("m");
    await expect(p.getByLabel("Unmute")).toBeVisible();
    await p.keyboard.press("Space");
    await p.keyboard.press("ArrowLeft");
    await p.keyboard.press("ArrowRight");
    await p.getByLabel("Playback settings").click();
    await p.getByLabel("Playback rate").selectOption("1.5");
    await expect(p.locator("video")).toHaveJSProperty("playbackRate", 1.5);
    await p.getByLabel("Static visuals").check();
    await p.getByLabel("Playback settings").click();
    await p.getByLabel("Fullscreen", { exact: true }).click();
    await expect(p.locator(".player.full")).toBeVisible();
    await p.getByLabel("Exit fullscreen").click();
    await p.emulateMedia({ reducedMotion: "reduce" });
    await load(p, "concept");
    await seek(p, 3.2);
    await shot(p, "concept" + suffix);
    await seek(p, 6);
    await shot(p, "gloss" + suffix);
    await load(p, "stress");
    await seek(p, 0.5);
    await shot(p, "stress" + suffix);
    await p.getByRole("button", { name: "Correct captions" }).click();
    await p.getByLabel("Word 1", { exact: true }).fill("Very");
    await p.getByText("Save changes").click();
    await expect(p.getByText("Locally corrected captions")).toBeVisible();
    for (const name of ["Download captions", "Download project"]) {
      const download = p.waitForEvent("download");
      await p.getByRole("button", { name, exact: true }).click();
      await (await download).saveAs(
        "artifacts/test-downloads/" + (await download).suggestedFilename(),
      );
    }
    await p.getByLabel("Project file").setInputFiles(root + "story.json");
    await expect(p.getByText(/Different video/)).toBeVisible();
    await shot(p, "error" + suffix);
    await p.getByLabel("Project file").setInputFiles("artifacts/test-downloads/captions.vtt");
    await expect(p.getByText("Local WebVTT captions.")).toBeVisible();
    await expect
      .poll(() =>
        p.locator("video").evaluate((v: HTMLVideoElement) => v.textTracks[0]?.cues?.length),
      )
      .toBeGreaterThan(0);
    await p.getByLabel("Playback settings").click();
    await p.getByRole("button", { name: "Transcript", exact: true }).click();
    await p.locator(".jump").last().click();
    await p.getByLabel("Close video").click();
  });

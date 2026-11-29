import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
let server, browser;
const report = { errors: [] };
const base = "http://127.0.0.1:5186";
before(async () => {
  await mkdir("artifacts/audio", { recursive: true });
  server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      "5186",
      "--strictPort",
    ],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    headless: true,
    args: [
      "--no-sandbox",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--use-angle=gl",
    ],
  });
});
after(async () => {
  await browser?.close();
  server?.kill();
  await writeFile(
    "artifacts/audio/acceptance.json",
    JSON.stringify(report, null, 2),
  );
});
async function state(p) {
  return p.evaluate(async () => {
    const { ambient: a } = await import("/src/audio.ts");
    return {
      region: a.currentRegion,
      requested: a.requestedRegion,
      state: a.ctx?.state,
      volume: a.volume,
      muted: a.muted,
      master: a.master?.gain.value,
      active: a.active.map((s) => ({
        id: s.config.id,
        region: s.config.region,
        spatial: s.config.spatial,
        gain: s.gain.gain.value,
        ended: s.node.buffer === null,
      })),
      retiring: a.retiring.size,
      buffers: a.buffers.size,
    };
  });
}
async function waitRegion(p, id) {
  await expect
    .poll(async () => (await state(p)).region, { timeout: 25000 })
    .toBe(id);
}
async function output(p) {
  return p.evaluate(async () => {
    const { ambient: a } = await import("/src/audio.ts"),
      an = a.ctx.createAnalyser();
    an.fftSize = 1024;
    a.filter.connect(an);
    let peak = 0;
    for (let i = 0; i < 10; i++) {
      const samples = new Float32Array(1024);
      an.getFloatTimeDomainData(samples);
      for (const x of samples) peak = Math.max(peak, Math.abs(x));
      await new Promise((r) => setTimeout(r, 60));
    }
    a.filter.disconnect(an);
    return peak;
  });
}
test(
  "continuous natural audio on Earth, Life, arbitrary coordinates, local scene and return; mute persists",
  { timeout: 100000 },
  async () => {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    p.on("pageerror", (e) => report.errors.push(e.message));
    await p.route("**/*", (r) =>
      r.request().url().startsWith(base) ? r.continue() : r.abort(),
    );
    await p.goto(base);
    assert.equal(
      (await state(p)).state,
      undefined,
      "No sound before first interaction",
    );
    await p.getByRole("button", { name: "进入世界", exact: true }).click();
    await waitRegion(p, "global");
    report.global = await state(p);
    assert.equal(report.global.state, "running");
    assert.equal(report.global.active.length, 2);
    assert.ok(report.global.active.every((s) => s.spatial === false));
    await p.waitForTimeout(1000);
    report.globalPeak = await output(p);
    assert.ok(report.globalPeak > 0.000001);
    await p.getByRole("button", { name: "Life View", exact: true }).click();
    assert.equal((await state(p)).region, "global");
    await p.getByRole("button", { name: "Earth View", exact: true }).click();
    await p
      .getByRole("textbox", { name: "搜索地点或纬度经度" })
      .fill("35, 105");
    await p.getByRole("textbox", { name: "搜索地点或纬度经度" }).press("Enter");
    await p.locator(".search-results button").click();
    await expect(p.locator(".place-panel")).toBeVisible();
    await p.getByRole("button", { name: /下降到这里/ }).click();
    await expect(p.locator(".transition")).toHaveCount(0, { timeout: 20000 });
    assert.equal((await state(p)).region, "global");
    report.arbitraryPeak = await output(p);
    assert.ok(report.arbitraryPeak > 0.000001);
    await p.getByRole("button", { name: "取消选择" }).click();
    await p.getByRole("button", { name: "静音", exact: true }).click();
    assert.equal((await state(p)).muted, true);
    await p
      .getByRole("button", { name: "比亚沃维耶扎森林", exact: true })
      .click();
    await waitRegion(p, "forest");
    await expect(p.locator(".transition")).toHaveCount(0, { timeout: 45000 });
    report.localMuted = await state(p);
    assert.equal(report.localMuted.muted, true);
    assert.ok(report.localMuted.master < 0.01);
    assert.ok(report.localMuted.active.some((s) => s.id === "forest"));
    await p.getByRole("button", { name: "返回地球 ESC" }).click();
    await waitRegion(p, "global");
    assert.equal((await state(p)).muted, true);
    await p.getByRole("button", { name: "开启声音", exact: true }).click();
    await p.waitForTimeout(1000);
    report.returnPeak = await output(p);
    assert.ok(report.returnPeak > 0.000001);
    report.returned = await state(p);
    await expect
      .poll(async () => (await state(p)).retiring, { timeout: 10000 })
      .toBe(0);
    assert.deepEqual(report.errors, []);
    await p.close();
  },
);
test(
  "first Life interaction starts sound; slow/failed loading retains bed; cancelled transition cannot replace it",
  { timeout: 60000 },
  async () => {
    const p = await browser.newPage();
    p.on("pageerror", (e) => report.errors.push(e.message));
    await p.goto(base);
    await p.getByRole("button", { name: "Life View", exact: true }).click();
    await waitRegion(p, "global");
    await p.route("**/assets/v2/audio/rainforest*.mp3", async (r) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await r.abort();
    });
    await p.evaluate(async () => {
      const { ambient: a } = await import("/src/audio.ts");
      const job = a.enter("rainforest", () => {});
      window.audioPending = job;
    });
    await p.waitForTimeout(150);
    report.duringLoad = await state(p);
    assert.equal(report.duringLoad.region, "global");
    assert.ok((await output(p)) > 0.000001);
    await p.evaluate(async () => {
      const { ambient: a } = await import("/src/audio.ts");
      await a.enterGlobal();
      await window.audioPending;
    });
    assert.equal((await state(p)).region, "global");
    await p.route("**/assets/v2/audio/desert.mp3", (r) => r.abort());
    await p.route("**/assets/v2/audio/rain.mp3", (r) => r.abort());
    await p.evaluate(async () => {
      const { ambient: a } = await import("/src/audio.ts");
      await a.enter("desert", () => {});
    });
    report.failure = await state(p);
    assert.equal(report.failure.region, "global");
    assert.ok((await output(p)) > 0.000001);
    await p.evaluate(async () => {
      const { ambient: a } = await import("/src/audio.ts");
      await a.enter("ocean", () => {});
    });
    await waitRegion(p, "ocean");
    report.crossfade = await state(p);
    assert.ok(report.crossfade.retiring > 0);
    await p.evaluate(async () => {
      const { ambient: a } = await import("/src/audio.ts");
      await a.enterGlobal();
    });
    await waitRegion(p, "global");
    await expect
      .poll(async () => (await state(p)).retiring, { timeout: 12000 })
      .toBe(0);
    const settled = await state(p);
    assert.equal(settled.active.length, 2);
    assert.ok(settled.buffers <= 6);
    assert.deepEqual(report.errors, []);
    await p.close();
  },
);

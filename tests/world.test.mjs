import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
let browser, server;
const reports = {};
before(async () => {
  await mkdir("artifacts", { recursive: true });
  server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      "5180",
      "--strictPort",
    ],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch("http://127.0.0.1:5180")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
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
    "artifacts/acceptance.json",
    JSON.stringify(reports, null, 2),
  );
});
const audio = (page) =>
  page.evaluate(async () => {
    const { ambient: a } = await import("/src/audio.ts");
    return {
      state: a.ctx?.state,
      master: a.master?.gain.value,
      listener: a.ctx
        ? [
            a.ctx.listener.positionX.value,
            a.ctx.listener.positionY.value,
            a.ctx.listener.positionZ.value,
          ]
        : [],
      buffers: [...a.buffers].map(([key, b]) => ({
        key,
        duration: b.duration,
        channels: b.numberOfChannels,
        samples: b.length,
        peak: Math.max(...b.getChannelData(0).slice(0, 16000).map(Math.abs)),
      })),
      active: a.active.map((s) => ({
        id: s.config.id,
        gain: s.gain.gain.value,
        ref: s.panner.refDistance,
        max: s.panner.maxDistance,
        model: s.panner.distanceModel,
      })),
    };
  });
async function walk(page, key, ms) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  await page.waitForTimeout(1200);
}
async function enter(page, name) {
  await page.locator("button.destination").filter({ hasText: name }).click();
  await expect(page.locator(".explore-canvas canvas")).toBeVisible({
    timeout: 30000,
  });
  await expect(page.locator(".transition")).toHaveCount(0, { timeout: 45000 });
  await page.waitForTimeout(2000);
}

test(
  "1080p: globe → forest → cycling → ocean → spatial recordings → globe",
  { timeout: 180000 },
  async () => {
    const page = await browser.newPage({
        viewport: { width: 1920, height: 1080 },
      }),
      errors = [],
      shaderErrors = [],
      tiles = [],
      localDensityTiles = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (
        m.type() === "error" &&
        /THREE.WebGLProgram|VALIDATE_STATUS|Shader Error/.test(m.text())
      )
        shaderErrors.push(m.text());
    });
    page.on("response", (r) => {
      if (r.url().includes("/v2/map/occurrence/density/") && r.status() === 200)
        tiles.push(r.url().split("?")[0]);
      if (r.url().includes("/assets/density/") && r.status() === 200)
        localDensityTiles.push(r.url());
    });
    await page.goto("http://127.0.0.1:5180");
    await expect(page.locator(".globe-canvas canvas")).toBeVisible({
      timeout: 30000,
    });
    await page.waitForTimeout(9000);
    await page.screenshot({ path: "artifacts/01-globe.png" });
    await page.getByRole("button", { name: "进入世界", exact: true }).click();
    await page.getByRole("button", { name: "鸟类", exact: true }).click();
    await expect
      .poll(() => tiles.length + localDensityTiles.length, { timeout: 20000 })
      .toBeGreaterThan(0);
    await page.mouse.move(1050, 500);
    await page.mouse.down();
    await page.mouse.move(1100, 530, { steps: 12 });
    await page.mouse.up();
    await page.getByRole("button", { name: "放大地球" }).click();
    await page.getByRole("button", { name: "缩小地球" }).click();
    await page.getByRole("button", { name: "返回太空" }).click();
    await page.waitForTimeout(3000);
    await page.mouse.click(1000, 500);
    await expect(page.locator(".place-panel")).toBeVisible();
    await page.getByRole("button", { name: "取消选择" }).click();
    await page.getByRole("button", { name: "鸟类", exact: true }).click();
    await enter(page, "比亚沃维耶扎森林");
    reports.forestAudio = await audio(page);
    assert.equal(reports.forestAudio.state, "running");
    assert.ok(reports.forestAudio.active.some((x) => x.id === "forest"));
    assert.ok(
      reports.forestAudio.buffers.some(
        (x) => x.key === "forest.mp3" && x.peak > 0,
      ),
    );
    const initial = reports.forestAudio.listener;
    await walk(page, "w", 1800);
    const walking = await audio(page);
    assert.ok(
      Math.hypot(
        walking.listener[0] - initial[0],
        walking.listener[2] - initial[2],
      ) > 1,
    );
    await page.getByRole("button", { name: "骑行", exact: true }).click();
    await walk(page, "w", 1800);
    const cycling = await audio(page);
    assert.ok(
      Math.hypot(
        cycling.listener[0] - walking.listener[0],
        cycling.listener[2] - walking.listener[2],
      ) > 4,
    );
    reports.forestMetrics = await page
      .locator("main")
      .getAttribute("data-metrics");
    reports.spatialListener = {
      initial,
      walking: walking.listener,
      cycling: cycling.listener,
    };
    await page.screenshot({ path: "artifacts/02-forest.png" });
    await page.locator(".discovery").click();
    await expect(page.locator(".species-list button").first()).toBeVisible({
      timeout: 18000,
    });
    await page.locator(".species-list button").first().click();
    await expect(page.locator(".species-modal")).toBeVisible();
    reports.species = await page.locator(".species-body").innerText();
    await page.screenshot({ path: "artifacts/03-species.png" });
    await page.locator(".modal-close").click();
    await page.locator(".journal .section-label button").click();
    await page
      .locator(".explore-canvas canvas")
      .click({ position: { x: 950, y: 500 } });
    await page.waitForTimeout(300);
    assert.equal(
      await page.evaluate(() => !!document.pointerLockElement),
      true,
    );
    await page.keyboard.down("w");
    await page.waitForTimeout(100);
    await page.keyboard.press("Tab");
    await expect
      .poll(() => page.evaluate(() => !!document.pointerLockElement))
      .toBe(false);
    await page.keyboard.up("w");
    await expect(page.locator(".explore-canvas canvas")).toBeVisible();
    assert.equal(await page.evaluate(() => window.__earthScene.id), "forest");
    const releasedPosition = (await audio(page)).listener;
    await page.waitForTimeout(350);
    assert.ok(
      Math.hypot(
        ...(await audio(page)).listener.map((v, i) => v - releasedPosition[i]),
      ) < 0.05,
      "Tab clears held movement and inertia",
    );
    await page.getByRole("button", { name: "画质设置" }).click();
    await expect(page.locator(".settings")).toBeVisible();
    await page.locator(".settings .section-label button").click();
    await page
      .locator(".explore-canvas canvas")
      .click({ position: { x: 950, y: 500 } });
    await expect
      .poll(() => page.evaluate(() => !!document.pointerLockElement))
      .toBe(true);
    reports.pointerControls = {
      tabStayedInScene: true,
      settingsClickable: true,
      clickRestoredLock: true,
    };
    await page.keyboard.press("Escape");
    await expect(page.locator(".destination")).toHaveCount(8, {
      timeout: 10000,
    });
    await enter(page, "珊瑚海的静谧");
    const ocean = await audio(page);
    assert.equal(ocean.state, "running");
    assert.ok(ocean.buffers.some((b) => b.key === "ocean.mp3" && b.peak > 0));
    assert.ok(
      ocean.buffers.some((b) => b.key === "humpback.mp3" && b.peak > 0),
    );
    const y = ocean.listener[1];
    await walk(page, "e", 1600);
    const up = await audio(page);
    assert.ok(up.listener[1] > y + 1);
    await walk(page, "q", 2000);
    const down = await audio(page);
    assert.ok(down.listener[1] < up.listener[1] - 1);
    reports.oceanAudio = down;
    reports.oceanMetrics = await page
      .locator("main")
      .getAttribute("data-metrics");
    await page.screenshot({ path: "artifacts/04-ocean.png" });
    // The analyser checks the actual output graph, beyond just decoding files.
    reports.audioSignal = await page.evaluate(async () => {
      const { ambient: a } = await import("/src/audio.ts");
      const analyser = a.ctx.createAnalyser();
      analyser.fftSize = 1024;
      a.master.connect(analyser);
      let peak = 0;
      for (let i = 0; i < 12; i++) {
        const b = new Float32Array(1024);
        analyser.getFloatTimeDomainData(b);
        peak = Math.max(peak, ...b.map(Math.abs));
        await new Promise((r) => setTimeout(r, 50));
      }
      a.master.disconnect(analyser);
      return { peak };
    });
    assert.ok(reports.audioSignal.peak > 0.000001);
    await page.getByRole("button", { name: "静音", exact: true }).click();
    await page.waitForTimeout(600);
    assert.ok((await audio(page)).master < 0.01);
    await page.getByRole("button", { name: "开启声音", exact: true }).click();
    await page.getByRole("button", { name: "返回地球 ESC" }).click();
    await expect(page.locator(".destination")).toHaveCount(8);
    reports.liveTiles = tiles.length;
    reports.localDensityTilesInNormalSession = localDensityTiles.length;
    reports.pageErrors = errors;
    reports.shaderErrors = shaderErrors;
    assert.deepEqual(errors, []);
    assert.deepEqual(shaderErrors, []);
    await page.close();
  },
);

test(
  "offline: local Earth, density snapshot, observations, photos and forest audio",
  { timeout: 100000 },
  async () => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    let localTiles = 0;
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.url().includes("/assets/density/") && r.status() === 200)
        localTiles++;
    });
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      return ["127.0.0.1", "localhost"].includes(u.hostname)
        ? route.continue()
        : route.abort("internetdisconnected");
    });
    await page.goto("http://127.0.0.1:5180");
    await expect(page.locator(".globe-canvas canvas")).toBeVisible({
      timeout: 30000,
    });
    await page.getByRole("button", { name: "鸟类", exact: true }).click();
    await expect.poll(() => localTiles, { timeout: 15000 }).toBeGreaterThan(0);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: "artifacts/05-offline-globe.png" });
    // Coordinates work without a geocoding provider, including a place without a fine scene.
    await page
      .getByRole("textbox", { name: "搜索地点或纬度经度" })
      .fill("35, 105");
    await page.getByRole("button", { name: "搜索", exact: true }).click();
    await page.locator(".search-results button").click();
    await page.getByRole("button", { name: "下降到这里", exact: true }).click();
    await expect(page.locator(".coverage")).toContainText("精细场景未覆盖", {
      timeout: 15000,
    });
    assert.equal(await page.locator(".explore-canvas").count(), 0);
    await page.getByRole("button", { name: "取消选择" }).click();
    await page.getByRole("button", { name: "鸟类", exact: true }).click();
    await enter(page, "比亚沃维耶扎森林");
    await page.locator(".discovery").click();
    await expect(page.locator(".journal-status")).toContainText(
      "本地 GBIF 快照",
      { timeout: 18000 },
    );
    assert.ok((await page.locator(".species-list button").count()) > 0);
    await page.locator(".species-list button").first().click();
    await expect(page.locator(".species-modal img")).toBeVisible();
    reports.offline = {
      localTiles,
      errors,
      audio: await audio(page),
      speciesCount: await page.locator(".species-list button").count(),
    };
    assert.equal(reports.offline.audio.state, "running");
    assert.deepEqual(errors, []);
    await page.close();
  },
);

test(
  "without an ion token: browser still starts and no ion API is requested",
  { timeout: 45000 },
  async () => {
    const noTokenServer = spawn(
      process.execPath,
      [
        "node_modules/vite/bin/vite.js",
        "--host",
        "127.0.0.1",
        "--port",
        "5181",
        "--strictPort",
      ],
      { stdio: "ignore", env: { ...process.env, VITE_CESIUM_ION_TOKEN: "" } },
    );
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
    });
    let ionRequests = 0;
    page.on("request", (r) => {
      if (new URL(r.url()).hostname === "api.cesium.com") ionRequests++;
    });
    try {
      for (let i = 0; i < 50; i++) {
        try {
          if ((await fetch("http://127.0.0.1:5181")).ok) break;
        } catch {}
        await new Promise((r) => setTimeout(r, 200));
      }
      await page.goto("http://127.0.0.1:5181");
      await expect(page.locator(".globe-canvas canvas")).toBeVisible({
        timeout: 20000,
      });
      await expect(page.locator(".orbit-footer")).toContainText(
        "无 ion Token",
        { timeout: 20000 },
      );
      assert.equal(ionRequests, 0);
      reports.withoutToken = {
        ionRequests,
        status: await page.locator(".orbit-footer").innerText(),
      };
      await page.screenshot({ path: "artifacts/06-no-token.png" });
    } finally {
      await page.close();
      noTokenServer.kill();
    }
  },
);

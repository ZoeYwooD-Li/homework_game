import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFile, mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
let browser, server;
const report = { scenes: [], errors: [], console: [] };
before(async () => {
  await mkdir("artifacts/v2", { recursive: true });
  server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      "5184",
      "--strictPort",
    ],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch("http://127.0.0.1:5184")).ok) break;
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
    "artifacts/v2/acceptance.json",
    JSON.stringify(report, null, 2),
  );
});
function log(page) {
  page.on("pageerror", (e) => report.errors.push(e.message));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      /THREE.WebGLProgram|Shader Error|VALIDATE_STATUS/.test(m.text())
    )
      report.console.push(m.text());
  });
}
async function enter(page, name) {
  await page.locator("button.destination").filter({ hasText: name }).click();
  await expect(page.locator(".explore-canvas canvas")).toBeVisible({
    timeout: 30000,
  });
  await expect(page.locator(".transition")).toHaveCount(0, { timeout: 45000 });
  await page.waitForFunction(
    () => window.__earthScene && !window.__earthScene.loading,
    { timeout: 15000 },
  );
}

test(
  "Life View: actual coordinates, multi filters, cluster picking, species distribution and location selection",
  { timeout: 100000 },
  async () => {
    const p = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
    });
    log(p);
    await p.goto("http://127.0.0.1:5184");
    await p.getByRole("button", { name: "Life View", exact: true }).click();
    await expect
      .poll(
        async () =>
          +(
            await p.locator(".life-stats .stat-records strong").innerText()
          ).replaceAll(",", ""),
        { timeout: 20000 },
      )
      .toBeGreaterThan(2000);
    await p.waitForFunction(() => window.__earthLife?.rendered > 0);
    const total = await p
      .locator(".life-stats .stat-records strong")
      .innerText();
    await p
      .locator(".life-filters")
      .getByRole("button", { name: "植物", exact: true })
      .click();
    const plants = await p
      .locator(".life-stats .stat-records strong")
      .innerText();
    assert.notEqual(total, plants);
    await p
      .locator(".life-filters")
      .getByRole("button", { name: "鸟类", exact: true })
      .click();
    assert.notEqual(
      plants,
      await p.locator(".life-stats .stat-records strong").innerText(),
    );
    await p.locator(".region-filter-toggle").click();
    await p
      .locator(".life-region-grid")
      .getByRole("button", { name: "亚洲", exact: true })
      .click();
    await p
      .locator(".life-region-grid")
      .getByRole("button", { name: "欧洲", exact: true })
      .click();
    report.filters = {
      total,
      plants,
      combined: await p.locator(".life-stats .stat-records strong").innerText(),
    };
    await p
      .locator(".life-filters")
      .getByRole("button", { name: "全部生命", exact: true })
      .click();
    await p
      .locator(".life-region-grid")
      .getByRole("button", { name: "全球", exact: true })
      .click();
    await p.waitForTimeout(1200);
    report.life = await p.evaluate(() => window.__earthLife);
    const targets = await p.evaluate(() => window.__earthLifeTargets);
    for (const target of targets || []) {
      await p.mouse.move(target.x, target.y);
      await p.mouse.click(target.x, target.y);
      await p.waitForTimeout(150);
      if (await p.locator(".life-inspector").count()) break;
    }
    await expect(p.locator(".life-inspector")).toBeVisible();
    if (await p.locator(".life-species-list button").count())
      await p.locator(".life-species-list button").first().click();
    await expect(p.locator(".life-species-body")).toBeVisible();
    await p.getByRole("button", { name: "全球分布", exact: true }).click();
    await expect(p.locator(".distribution-banner")).toBeVisible({
      timeout: 20000,
    });
    await p.waitForTimeout(800);
    report.species = await p.locator(".life-species-body").innerText();
    await p.screenshot({ path: "artifacts/v2/life-species.png" });
    await p.getByRole("button", { name: "前往观测地", exact: true }).click();
    await expect(p.locator(".place-panel")).toBeVisible();
    await expect(
      p.getByRole("button", { name: "Earth View", exact: true }),
    ).toHaveClass("selected");
    assert.deepEqual(report.errors, []);
    await p.close();
  },
);

test(
  "eight distinct regions, streaming past the old edge, real audio and cleanup",
  { timeout: 240000 },
  async () => {
    const p = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
    });
    log(p);
    await p.goto("http://127.0.0.1:5184");
    await expect(p.locator(".globe-canvas canvas")).toBeVisible();
    for (const [id, name] of [
      ["forest", "比亚沃维耶扎森林"],
      ["ocean", "珊瑚海的静谧"],
      ["rainforest", "拉塞尔瓦雨林"],
      ["savanna", "塞伦盖蒂原野"],
      ["alpine", "劳特布龙嫩山谷"],
      ["wetland", "别布扎湿地"],
      ["desert", "纳米布的风"],
      ["coast", "洛博斯角海岸"],
    ]) {
      await enter(p, name);
      await p.waitForTimeout(1700);
      const initial = await p.evaluate(() => window.__earthScene);
      assert.equal(initial.id, id);
      assert.equal(initial.extent, id === "ocean" ? 32768 : 4096);
      assert.ok(initial.instances > 30);
      assert.ok(initial.triangles > 10000);
      const sound = await p.evaluate(async () => {
        const { ambient } = await import("/src/audio.ts");
        return {
          state: ambient.ctx.state,
          sources: ambient.active.map((s) => s.config.id),
          decoded: [...ambient.buffers.keys()],
        };
      });
      assert.equal(sound.state, "running");
      assert.ok(sound.sources.length > 0, "Real sound sources exist for " + id);
      await p.keyboard.down("w");
      await p.waitForTimeout(800);
      await p.keyboard.up("w");
      await p.evaluate(() =>
        window.dispatchEvent(
          new CustomEvent("earth:travel", { detail: { x: 360, z: -440 } }),
        ),
      );
      await p.waitForTimeout(1600);
      const distant = await p.evaluate(() => window.__earthScene);
      assert.ok(
        Math.abs(distant.position[0]) > 300,
        "Movement beyond old 78m edge",
      );
      assert.ok(distant.chunks >= 20);
      report.scenes.push({ initial, distant, sound });
      await p.screenshot({ path: `artifacts/v2/${id}-expanded.png` });
      await p.getByRole("button", { name: "返回地球 ESC" }).click();
      await p.waitForTimeout(150);
      const disposed = await p.evaluate(() =>
        window.__earthSceneHistory.at(-1),
      );
      assert.equal(disposed.geometries, 0);
      assert.ok(disposed.textures <= 2, "GPU textures released after " + id);
    }
    report.cleanup = await p.evaluate(() => window.__earthSceneHistory);
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.console, []);
    await p.close();
  },
);

test(
  "time/weather controls change real recording mixes and work offline in Life View",
  { timeout: 100000 },
  async () => {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    log(p);
    await p.route("**/*", (r) =>
      ["localhost", "127.0.0.1"].includes(new URL(r.request().url()).hostname)
        ? r.continue()
        : r.abort("internetdisconnected"),
    );
    await p.goto("http://127.0.0.1:5184");
    await p.getByRole("button", { name: "Life View", exact: true }).click();
    await expect
      .poll(
        async () =>
          +(
            await p.locator(".life-stats .stat-records strong").innerText()
          ).replaceAll(",", ""),
        { timeout: 15000 },
      )
      .toBeGreaterThan(2000);
    await p.getByRole("button", { name: "Earth View", exact: true }).click();
    await enter(p, "拉塞尔瓦雨林");
    await p.getByRole("button", { name: "画质设置" }).click();
    await p.getByRole("combobox", { name: "天气" }).selectOption("rain");
    await p.getByRole("slider", { name: "昼夜时间" }).press("End");
    await p.waitForTimeout(3500);
    report.nightRain = await p.evaluate(async () => {
      const { ambient } = await import("/src/audio.ts");
      return {
        environment: {
          ...ambient.environment,
          position: ambient.environment.position.toArray(),
        },
        gains: ambient.active.map((s) => ({
          id: s.config.id,
          gain: s.gain.gain.value,
        })),
        scene: window.__earthScene,
      };
    });
    assert.ok(
      report.nightRain.gains.some(
        (s) => s.id.includes("night") && s.gain > 0.05,
      ),
    );
    assert.ok(
      report.nightRain.gains.some(
        (s) => s.id.includes("rain") && s.gain > 0.05,
      ),
    );
    await p.screenshot({ path: "artifacts/v2/rainforest-night-rain.png" });
    assert.deepEqual(report.errors, []);
    await p.close();
  },
);

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
let browser, server;
const report = { selector: [], habitats: [], errors: [] };
before(async () => {
  await mkdir("artifacts/polish", { recursive: true });
  server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      "5185",
      "--strictPort",
    ],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch("http://127.0.0.1:5185")).ok) break;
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
    "artifacts/polish/acceptance.json",
    JSON.stringify(report, null, 2),
  );
});
function listen(p) {
  p.on("pageerror", (e) => report.errors.push(e.message));
  p.on("console", (m) => {
    if (
      m.type() === "error" &&
      /THREE.WebGLProgram|Shader Error/.test(m.text())
    )
      report.errors.push(m.text());
  });
}
test(
  "all eight destinations fit together in Earth/Life views on desktop and mobile",
  { timeout: 60000 },
  async () => {
    const p = await browser.newPage();
    listen(p);
    await p.goto("http://127.0.0.1:5185");
    for (const width of [1920, 768, 390]) {
      await p.setViewportSize({ width, height: width === 390 ? 844 : 1080 });
      for (const mode of ["Earth View", "Life View"]) {
        await p.getByRole("button", { name: mode, exact: true }).click();
        await expect(p.locator(".destination")).toHaveCount(8);
        const bounds = await p.locator(".destination").evaluateAll((xs) =>
          xs.map((x) => {
            const b = x.getBoundingClientRect();
            return {
              x: b.x,
              y: b.y,
              right: b.right,
              bottom: b.bottom,
              visible:
                b.x >= 0 &&
                b.y >= 0 &&
                b.right <= innerWidth &&
                b.bottom <= innerHeight,
            };
          }),
        );
        assert.ok(bounds.every((x) => x.visible));
        const overflow = await p
          .locator(".destination-row")
          .evaluate((x) => x.scrollWidth > x.clientWidth + 1);
        assert.equal(overflow, false);
        report.selector.push({ width, mode, bounds });
      }
      await p.screenshot({ path: `artifacts/polish/selector-${width}.png` });
    }
    await p.close();
  },
);
test(
  "forest and ocean have reachable distinct habitat stops, streamed assets and continuing sound",
  { timeout: 180000 },
  async () => {
    const p = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
    });
    listen(p);
    await p.goto("http://127.0.0.1:5185");
    for (const [region, name] of [
      ["forest", "比亚沃维耶扎森林"],
      ["ocean", "珊瑚海的静谧"],
    ]) {
      await p.getByRole("button", { name, exact: true }).click();
      await expect(p.locator(".transition")).toHaveCount(0, { timeout: 60000 });
      await p.waitForFunction(
        (id) => window.__earthScene?.id === id && !window.__earthScene.loading,
        region,
      );
      const sites = await p.evaluate(
        async (id) =>
          (await import("/src/world/ecology.ts")).explorationSites(id),
        region,
      );
      assert.equal(sites.length, region === "ocean" ? 7 : 6);
      for (const site of sites) {
        await p.getByRole("button", { name: "探索路线", exact: true }).click();
        await p
          .locator(".route-panel button")
          .filter({ hasText: site.name })
          .click();
        await expect
          .poll(
            () =>
              p.evaluate((s) => {
                const d = window.__earthScene;
                return (
                  d?.microhabitat === s.name &&
                  Math.hypot(d.position[0] - s.x, d.position[2] - s.z) < 0.5
                );
              }, site),
            { timeout: 12000 },
          )
          .toBe(true);
        await expect
          .poll(() => p.evaluate(() => window.__earthScene?.chunks || 0), {
            timeout: 15000,
          })
          .toBeGreaterThanOrEqual(25);
        const d = await p.evaluate(() => window.__earthScene);
        assert.ok(Math.abs(d.position[0] - site.x) < 0.5);
        assert.ok(Math.abs(d.position[2] - site.z) < 0.5);
        assert.ok(d.chunks >= 20);
        assert.deepEqual(d.warnings, []);
        if (region === "forest") {
          assert.ok(d.composition.broadleaf > 0);
          assert.ok(d.composition.fern_02 > 0);
        } else {
          assert.ok(
            d.composition["reef-table"] > 0 ||
              site.id === "outer-water" ||
              site.id === "sand-basin" ||
              site.id === "shelf-slope",
          );
        }
        const sound = await p.evaluate(async () => {
          const { ambient } = await import("/src/audio.ts");
          return {
            state: ambient.ctx.state,
            sources: ambient.active.map((s) => s.config.id),
          };
        });
        assert.equal(sound.state, "running");
        assert.ok(sound.sources.length > 0);
        if (site.id === "shelf-slope") {
          assert.ok(d.depth > 55);
          assert.ok(Math.abs(d.position[0]) > 15000);
          assert.equal(d.extent, 32768);
        }
        report.habitats.push({ region, site, diagnostics: d, sound });
        console.log("Verified habitat", region, site.name);
        await writeFile(
          "artifacts/polish/acceptance.json",
          JSON.stringify(report, null, 2),
        );
        await p.screenshot({
          path: `artifacts/polish/${region}-${site.id}.png`,
        });
      }
      await p.getByRole("button", { name: "返回地球 ESC" }).click();
      await p.waitForTimeout(150);
      const disposed = await p.evaluate(() =>
        window.__earthSceneHistory.at(-1),
      );
      assert.equal(disposed.geometries, 0);
      assert.ok(disposed.textures <= 2);
    }
    assert.deepEqual(report.errors, []);
    await p.close();
  },
);

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { chromium, expect } from "@playwright/test";
let server, browser;
const base = "http://127.0.0.1:5187",
  report = { errors: [], scenes: [], cleanup: [] };
before(async () => {
  await mkdir("artifacts/water", { recursive: true });
  server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      "5187",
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
      "--use-angle=gl",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });
});
after(async () => {
  await browser?.close();
  server?.kill();
  await writeFile(
    "artifacts/water/acceptance.json",
    JSON.stringify(report, null, 2),
  );
});
test("new fauna assets retain publisher attribution, download permission and exact credited bytes", async () => {
  const root = "public/assets/v2/provenance/fauna/",
    manifest = JSON.parse(await readFile(root + "manifest.json", "utf8"));
  assert.equal(manifest.records.length, 4);
  const credits = JSON.parse(
    await readFile("public/assets/credits.json", "utf8"),
  );
  for (const r of manifest.records) {
    assert.equal(r.source.license.slug, "by");
    assert.equal(r.source.isDownloadable, true);
    assert.ok(r.source.user.displayName);
    const bytes = await readFile("public/" + r.file),
      sha = createHash("sha256").update(bytes).digest("hex");
    assert.equal(sha, r.sha256);
    assert.ok(
      credits.assets.some((a) =>
        a.files.some((f) => "assets/" + f.path === r.file && f.sha256 === sha),
      ),
    );
  }
  const turtle = JSON.parse(
    await readFile(root + "sea-turtle-source.json", "utf8"),
  );
  assert.equal(turtle.license.slug, "by");
  assert.ok(turtle.animationCount > 0);
  assert.equal(turtle.uid, "23dcb315dea44f5082b020b04710bd31");
});
test(
  "real water reflection/refraction, resolution and quality fallback; wildlife appears in suitable scenes and all targets are disposed",
  { timeout: 180000 },
  async () => {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    p.on("pageerror", (e) => report.errors.push(e.message));
    p.on("console", (m) => {
      if (
        m.type() === "error" &&
        /THREE.WebGLProgram|Shader Error|FRAMEBUFFER|INVALID_OPERATION/.test(
          m.text(),
        )
      )
        report.errors.push(m.text().slice(0, 1600));
    });
    await p.route("**/*", (r) =>
      r.request().url().startsWith(base) ? r.continue() : r.abort(),
    );
    await p.goto(base);
    for (const [name, id] of [
      ["洛博斯角海岸", "coast"],
      ["比亚沃维耶扎森林", "forest"],
      ["珊瑚海的静谧", "ocean"],
      ["别布扎湿地", "wetland"],
    ]) {
      await p.getByRole("button", { name, exact: true }).click();
      await expect(p.locator(".explore-canvas canvas")).toBeVisible({
        timeout: 30000,
      });
      await expect(p.locator(".transition")).toHaveCount(0, { timeout: 60000 });
      await p.waitForFunction(
        (id) =>
          window.__earthScene?.id === id &&
          window.__earthScene?.water?.captures > 0,
        id,
      );
      await p.waitForTimeout(1700);
      const d = await p.evaluate(() => window.__earthScene);
      assert.equal(d.water.model, "depth-refraction-fresnel");
      assert.deepEqual(d.warnings, []);
      assert.ok(d.animalTypes.butterfly > 0 || id === "ocean");
      if (id === "forest") {
        for (const key of ["songbird", "rabbit", "frog"])
          assert.ok(d.animalTypes[key] > 0);
        assert.ok(d.animatedActors >= 8);
      }
      if (id === "wetland") assert.ok(d.animalTypes.frog > 0);
      if (id === "ocean") {
        assert.equal(d.animalTypes["sea-turtle"], 3);
        assert.ok(d.animatedActors >= 12);
      }
      if (id === "coast") assert.ok(d.water.reflections > 0);
      report.scenes.push(d);
      await p.screenshot({ path: `artifacts/water/${id}-final.png` });
      if (id === "ocean") {
        await p.mouse.move(720, 500);
        await p.mouse.down({ button: "middle" });
        await p.mouse.move(720, 160, { steps: 12 });
        await p.mouse.up({ button: "middle" });
        await p.waitForTimeout(300);
        await p.screenshot({ path: "artifacts/water/underwater-window.png" });
      }
      if (id === "wetland") {
        await p.getByRole("button", { name: "画质设置" }).click();
        await p.locator(".settings select").first().selectOption("low");
        await expect(p.locator(".transition")).toHaveCount(0, {
          timeout: 60000,
        });
        await p.waitForFunction(
          () =>
            window.__earthScene?.water?.reflections === 0 &&
            window.__earthScene?.water?.captures > 2,
        );
        await p.setViewportSize({ width: 1024, height: 768 });
        await expect
          .poll(
            () =>
              p.evaluate(() =>
                window.__earthScene?.water?.resolution.join(","),
              ),
            { timeout: 10000 },
          )
          .toBe("1024,768");
        report.low = await p.evaluate(() => window.__earthScene);
        await p.locator(".settings .section-label button").click();
      }
      await p.getByRole("button", { name: "返回地球 ESC" }).click();
      await p.waitForTimeout(150);
      const disposed = await p.evaluate(() =>
        window.__earthSceneHistory.at(-1),
      );
      assert.equal(disposed.geometries, 0);
      assert.ok(disposed.textures <= 2);
      report.cleanup.push(disposed);
      console.log("Verified water and wildlife", id);
    }
    assert.deepEqual(report.errors, []);
    await p.close();
  },
);

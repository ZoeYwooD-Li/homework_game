import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
let life, records, metadata, temporary;
before(async () => {
  temporary = await mkdtemp(join(tmpdir(), "earth-life-"));
  const output = join(temporary, "life.mjs");
  await build({
    entryPoints: ["src/lifeData.ts"],
    bundle: true,
    platform: "browser",
    format: "esm",
    outfile: output,
    logLevel: "silent",
  });
  life = await import(pathToFileURL(output));
  records = JSON.parse(
    await readFile("public/assets/life/observations.json", "utf8"),
  );
  metadata = JSON.parse(
    await readFile("public/assets/life/provenance.json", "utf8"),
  );
});
after(async () => {
  await rm(temporary, { recursive: true, force: true });
});
test("snapshot contains licensed real occurrence coordinates and separate species IDs", () => {
  assert.ok(records.length >= 2000 && records.length <= 6500);
  assert.equal(new Set(records.map((r) => r.id)).size, records.length);
  for (const r of records) {
    assert.equal(life.isValidLifeObservation(r), true);
    assert.equal(r.id, "gbif:" + r.key);
    assert.match(r.sourceUrl, /^https:\/\/www.gbif.org\/occurrence\/\d+$/);
    assert.ok(
      r.license.includes("/licenses/by/") ||
        r.license.includes("/publicdomain/zero/"),
    );
    assert.ok(r.datasetKey);
    assert.ok(r.categories.includes(r.category));
  }
  assert.equal(
    life.getLifeStats(records).recordCount,
    metadata.observationCount,
  );
  assert.equal(life.getLifeStats(records).speciesCount, metadata.speciesCount);
  assert.ok(metadata.speciesCount < metadata.observationCount);
});
test("multi-category and continent filters return matching observations without duplication", () => {
  for (const c of life.lifeCategories) {
    const matching = life.filterLifeRecords(records, [c.id]);
    assert.ok(matching.length > 0);
    assert.ok(matching.every((r) => r.categories.includes(c.id)));
    assert.equal(matching.length, metadata.categories[c.id].observations);
  }
  const combined = life.filterLifeRecords(
    records,
    ["plants", "insects"],
    ["asia", "europe"],
  );
  assert.ok(combined.length > 0);
  assert.ok(
    combined.every(
      (r) =>
        r.categories.includes("plants") || r.categories.includes("insects"),
    ),
  );
  assert.ok(combined.every((r) => ["ASIA", "EUROPE"].includes(r.continent)));
  assert.ok(
    life
      .filterLifeRecords(records, [], ["polar"])
      .every((r) => r.decimalLatitude >= 66.5 || r.decimalLatitude <= -60),
  );
  assert.ok(
    life.filterLifeRecords(records, [], ["oceans"]).every((r) => r.marine),
  );
});
test("every aggregate preserves actual coordinates, occurrence totals and species identities", () => {
  for (const size of [18, 4, 0.025]) {
    const clusters = life.clusterLifeRecords(records, size);
    assert.equal(
      clusters.reduce((n, c) => n + c.recordCount, 0),
      records.length,
    );
    for (const cluster of clusters) {
      assert.equal(
        cluster.speciesCount,
        new Set(cluster.records.map((r) => r.speciesKey)).size,
      );
      assert.ok(
        cluster.records.some(
          (r) =>
            r.decimalLatitude === cluster.lat &&
            r.decimalLongitude === cluster.lon,
        ),
      );
    }
  }
});
test("per-species distribution request uses bundled observations when API is unavailable", async () => {
  const chosen = records[0],
    expected = life.speciesDistribution(records, chosen.speciesKey);
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw Error("offline");
  };
  try {
    const result = await life.fetchSpeciesDistribution(
      chosen.speciesKey,
      records,
    );
    assert.equal(result.offline, true);
    assert.deepEqual(result.records, expected);
  } finally {
    globalThis.fetch = oldFetch;
  }
});

/** Real DEM grids; x points east and z points south. Heights stay in source metres. */
export type TerrainData = {
  id: string;
  lat: number;
  lon: number;
  size: number;
  heights: number[][];
  source: string;
  sourceURLs?: string[];
  sourceDataset?: string;
  sourceResolution: string | Record<string, unknown>;
  min: number;
  max: number;
  note: string;
  license?: string;
  licenseURL?: string;
  missingSamples?: number;
};
const cache = new Map<string, TerrainData>();
const pending = new Map<string, Promise<TerrainData>>();
const identifiers = new Set([
  "forest",
  "ocean",
  "rainforest",
  "savanna",
  "alpine",
  "wetland",
  "desert",
  "coast",
]);

/** Load a 4096 m local grid, or the separately sampled 40 km geographic horizon. */
export async function loadTerrain(
  regionId: string,
  horizon = false,
  signal?: AbortSignal,
): Promise<TerrainData> {
  if (!identifiers.has(regionId))
    throw new Error(`Unknown terrain region: ${regionId}`);
  signal?.throwIfAborted();
  const key = regionId + (horizon ? "-horizon" : "");
  const found = cache.get(key);
  if (found) {
    cache.delete(key);
    cache.set(key, found);
    return found;
  }
  let job = pending.get(key);
  if (!job) {
    job = fetch(`/assets/v2/terrain/${key}.json`, {
      signal: AbortSignal.timeout(20000),
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(`DEM ${key}: HTTP ${response.status}`);
        const data = (await response.json()) as TerrainData;
        const rows = data.heights;
        if (
          !Number.isFinite(data.size) ||
          data.size <= 0 ||
          !Array.isArray(rows) ||
          rows.length < 2 ||
          rows.some(
            (row) =>
              !Array.isArray(row) ||
              row.length !== rows[0].length ||
              row.length < 2 ||
              row.some((h) => !Number.isFinite(h)),
          )
        ) {
          throw new Error(`DEM ${key}: invalid elevation grid`);
        }
        cache.set(key, data);
        while (cache.size > 8) cache.delete(cache.keys().next().value!);
        return data;
      })
      .finally(() => pending.delete(key));
    pending.set(key, job);
  }
  const data = await job;
  signal?.throwIfAborted();
  return data;
}

export function containsTerrain(
  data: TerrainData,
  x: number,
  z: number,
): boolean {
  return Math.abs(x) <= data.size / 2 && Math.abs(z) <= data.size / 2;
}

/** Bilinear interpolation; does not add measured detail or exaggerate relief. */
export function sampleTerrain(data: TerrainData, x: number, z: number): number {
  const rows = data.heights.length;
  const cols = data.heights[0].length;
  const gx = Math.min(
    cols - 1,
    Math.max(0, (x / data.size + 0.5) * (cols - 1)),
  );
  const gz = Math.min(
    rows - 1,
    Math.max(0, (z / data.size + 0.5) * (rows - 1)),
  );
  const ix = Math.min(cols - 2, Math.floor(gx));
  const iz = Math.min(rows - 2, Math.floor(gz));
  const a = gx - ix,
    b = gz - iz;
  const top = data.heights[iz][ix] * (1 - a) + data.heights[iz][ix + 1] * a;
  const bottom =
    data.heights[iz + 1][ix] * (1 - a) + data.heights[iz + 1][ix + 1] * a;
  return top * (1 - b) + bottom * b;
}

export function clearTerrainCache(): void {
  cache.clear();
}

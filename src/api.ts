import type { Species } from "./data";
import { loadLifeData } from "./lifeData";
const pending = new Map<string, Promise<unknown>>();
export async function cached<T>(url: string): Promise<T> {
  const key = "earth:" + url;
  try {
    const s = JSON.parse(localStorage.getItem(key) || "null");
    if (s && Date.now() - s.time < 86400000) return s.data;
  } catch {}
  if (pending.has(url)) return pending.get(url) as Promise<T>;
  const job = fetch(url, { signal: AbortSignal.timeout(12000) })
    .then(async (r) => {
      if (!r.ok) throw Error(`请求失败 ${r.status}`);
      const data = await r.json();
      try {
        localStorage.setItem(key, JSON.stringify({ time: Date.now(), data }));
      } catch {}
      return data;
    })
    .finally(() => pending.delete(url));
  pending.set(url, job);
  return job;
}
let snapshotPromise: Promise<Species[]> | undefined;
const snapshot = (): Promise<Species[]> =>
  (snapshotPromise ??= Promise.all([
    fetch("/assets/species/observations.json")
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []),
    fetch("/assets/species/regional-v2.json")
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []),
    loadLifeData().catch(() => []),
  ]).then((groups) => [
    ...new Map((groups.flat() as Species[]).map((r) => [r.key, r])).values(),
  ]));
export async function occurrences(
  lat: number,
  lon: number,
  taxonKey?: number,
): Promise<{ items: Species[]; offline: boolean }> {
  const params = new URLSearchParams({
    decimalLatitude: `${Math.max(-90, lat - 0.35)},${Math.min(90, lat + 0.35)}`,
    decimalLongitude: `${Math.max(-180, lon - 0.35)},${Math.min(180, lon + 0.35)}`,
    hasCoordinate: "true",
    limit: "35",
    license: "CC_BY_4_0",
  });
  if (taxonKey) params.set("taxonKey", String(taxonKey));
  const local = (await snapshot()).filter(
    (s) =>
      Math.abs((s.decimalLatitude ?? 999) - lat) < 0.5 &&
      Math.abs((s.decimalLongitude ?? 999) - lon) < 0.5 &&
      (!taxonKey ||
        s.kingdomKey === taxonKey ||
        s.classKey === taxonKey ||
        s.orderKey === taxonKey),
  );
  try {
    const d = await cached<{ results: Species[] }>(
      "https://api.gbif.org/v1/occurrence/search?" + params,
    );
    return {
      items: d.results.map((s) => ({
        ...s,
        scientificName:
          (s as Species & { species?: string }).species || s.scientificName,
        localPhoto: local.find((l) => l.key === s.key)?.localPhoto,
      })),
      offline: false,
    };
  } catch {
    return { items: local, offline: true };
  }
}

export async function searchPlaces(q: string) {
  const parsed = q.match(
    /^\s*(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)\s*$/,
  );
  if (parsed) {
    const lat = +parsed[1],
      lon = +parsed[2];
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180)
      throw Error("纬度范围 −90…90，经度范围 −180…180");
    return [{ name: q, lat, lon }];
  }
  const data = await cached<{
    results?: {
      name: string;
      latitude: number;
      longitude: number;
      country?: string;
    }[];
  }>(
    "https://geocoding-api.open-meteo.com/v1/search?count=5&language=zh&name=" +
      encodeURIComponent(q),
  );
  return (data.results || []).map((x) => ({
    name: [x.name, x.country].filter(Boolean).join(" · "),
    lat: x.latitude,
    lon: x.longitude,
  }));
}

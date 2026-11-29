/** Coordinate-backed biodiversity records shared by Life View and exploration.
 * A display sample is never interpreted as population size or true density.
 */
import { chinese, type Species } from "./data";

export type LifeCategory =
  | "plants"
  | "birds"
  | "mammals"
  | "amphibians"
  | "reptiles"
  | "insects"
  | "marine"
  | "benthic";
export type LifeRegionId =
  | "asia"
  | "europe"
  | "africa"
  | "north-america"
  | "south-america"
  | "oceania"
  | "polar"
  | "oceans";
export type LifeObservation = Species & {
  id: string;
  speciesKey: number;
  taxonKey?: number;
  category: LifeCategory;
  categories: LifeCategory[];
  marine: boolean;
  source: "GBIF";
  sourceUrl: string;
  decimalLatitude: number;
  decimalLongitude: number;
  continent?: string;
  continentSource?: string;
  country?: string;
  countryCode?: string;
  coordinateUncertaintyInMeters?: number;
  kingdom?: string;
  phylum?: string;
  class?: string;
  order?: string;
  family?: string;
  genus?: string;
  waterBody?: string;
};
export const lifeCategories: {
  id: LifeCategory;
  label: string;
  name: string;
  color: string;
  taxonKeys: number[];
}[] = [
  {
    id: "plants",
    label: "植物",
    name: "植物",
    color: "#a9c980",
    taxonKeys: [6],
  },
  {
    id: "birds",
    label: "鸟类",
    name: "鸟类",
    color: "#e6bc78",
    taxonKeys: [212],
  },
  {
    id: "mammals",
    label: "哺乳动物",
    name: "哺乳动物",
    color: "#c59b83",
    taxonKeys: [359],
  },
  {
    id: "amphibians",
    label: "两栖动物",
    name: "两栖动物",
    color: "#5ebc9d",
    taxonKeys: [131],
  },
  {
    id: "reptiles",
    label: "爬行动物",
    name: "爬行动物",
    color: "#bdc46e",
    taxonKeys: [11592253, 11418114, 11493978],
  },
  {
    id: "insects",
    label: "昆虫",
    name: "昆虫",
    color: "#bba4e4",
    taxonKeys: [216],
  },
  {
    id: "marine",
    label: "海洋生物",
    name: "海洋生物",
    color: "#64bbd9",
    taxonKeys: [
      5220086, 8324617, 2440447, 2440735, 2420694, 2385390, 5212068, 5209124,
      2374013, 8084280,
    ],
  },
  {
    id: "benthic",
    label: "珊瑚及底栖生物",
    name: "珊瑚及底栖生物",
    color: "#e29f9b",
    taxonKeys: [714, 2239914],
  },
];
export const lifeRegions: {
  id: LifeRegionId;
  label: string;
  name: string;
  continent?: string;
  lat: number;
  lon: number;
}[] = [
  {
    id: "asia",
    label: "亚洲",
    name: "亚洲",
    continent: "ASIA",
    lat: 32,
    lon: 100,
  },
  {
    id: "europe",
    label: "欧洲",
    name: "欧洲",
    continent: "EUROPE",
    lat: 51,
    lon: 15,
  },
  {
    id: "africa",
    label: "非洲",
    name: "非洲",
    continent: "AFRICA",
    lat: 2,
    lon: 22,
  },
  {
    id: "north-america",
    label: "北美洲",
    name: "北美洲",
    continent: "NORTH_AMERICA",
    lat: 43,
    lon: -104,
  },
  {
    id: "south-america",
    label: "南美洲",
    name: "南美洲",
    continent: "SOUTH_AMERICA",
    lat: -15,
    lon: -60,
  },
  {
    id: "oceania",
    label: "大洋洲",
    name: "大洋洲",
    continent: "OCEANIA",
    lat: -23,
    lon: 139,
  },
  { id: "polar", label: "北极及南极", name: "北极及南极", lat: 80, lon: 0 },
  { id: "oceans", label: "全球海洋", name: "全球海洋", lat: 0, lon: -150 },
];
export const lifeDataNotice =
  "真实观测样本 · 种数与记录数分别统计 · 不代表种群数量或真实种群密度";
export const lifeCoverageNotice =
  "分层抽样展示，不是全球完整物种清单；海洋覆盖选定鲸豚与鱼类，底栖覆盖石珊瑚与桶海绵属。";

export type LifeMetadata = {
  version: number;
  snapshotDate: string;
  provider: string;
  source: string;
  sampling: string;
  observationCount: number;
  speciesCount: number;
  categories: Record<LifeCategory, { observations: number; species: number }>;
  continents: Record<string, number>;
  marinePolicy: string;
  taxonomyPolicy: string;
  photos: {
    path: string;
    source: string;
    author?: string;
    license: string;
    sourceUrl: string;
  }[];
};
let dataPromise: Promise<LifeObservation[]> | undefined;
let metadataPromise: Promise<LifeMetadata> | undefined;
/** The bundled snapshot is primary so that browsing never waits on a global API. */
export function loadLifeData(): Promise<LifeObservation[]> {
  return (dataPromise ??= fetch("/assets/life/observations.json")
    .then(async (r) => {
      if (!r.ok) throw Error("本地生命数据暂时不可用");
      const raw: LifeObservation[] = await r.json();
      return raw.filter(isValidLifeObservation);
    })
    .catch((e) => {
      dataPromise = undefined;
      throw e;
    }));
}
export function loadLifeMetadata(): Promise<LifeMetadata> {
  return (metadataPromise ??= fetch("/assets/life/provenance.json")
    .then((r) => {
      if (!r.ok) throw Error("生命数据来源文件不可用");
      return r.json();
    })
    .catch((e) => {
      metadataPromise = undefined;
      throw e;
    }));
}
export function isValidLifeObservation(r: LifeObservation): boolean {
  return (
    !!r &&
    Number.isInteger(r.speciesKey) &&
    r.speciesKey > 0 &&
    typeof r.scientificName === "string" &&
    Number.isFinite(r.decimalLatitude) &&
    Number.isFinite(r.decimalLongitude) &&
    Math.abs(r.decimalLatitude) <= 90 &&
    Math.abs(r.decimalLongitude) <= 180 &&
    Array.isArray(r.categories) &&
    r.categories.length > 0
  );
}
export function recordIsInRegion(
  record: LifeObservation,
  region: LifeRegionId,
): boolean {
  if (region === "polar")
    return record.decimalLatitude >= 66.5 || record.decimalLatitude <= -60;
  if (region === "oceans") return record.marine;
  return (
    lifeRegions.find((r) => r.id === region)?.continent === record.continent
  );
}
/** OR within a category/region selection, AND between category and region groups. */
export function filterLifeRecords(
  records: readonly LifeObservation[],
  categories: readonly LifeCategory[] = [],
  regions: readonly LifeRegionId[] = [],
): LifeObservation[] {
  return records.filter(
    (r) =>
      (!categories.length ||
        categories.some((c) => r.categories.includes(c))) &&
      (!regions.length ||
        regions.some((region) => recordIsInRegion(r, region))),
  );
}
export type LifeStats = {
  recordCount: number;
  observationCount: number;
  speciesCount: number;
  plants: number;
  animals: number;
  marine: number;
  categories: Record<
    LifeCategory,
    { speciesCount: number; recordCount: number }
  >;
};
export function getLifeStats(records: readonly LifeObservation[]): LifeStats {
  const unique = [...new Map(records.map((r) => [r.id, r])).values()];
  const species = new Set<number>(),
    plants = new Set<number>(),
    animals = new Set<number>(),
    marine = new Set<number>();
  const counts = Object.fromEntries(
    lifeCategories.map((c) => [
      c.id,
      { species: new Set<number>(), records: 0 },
    ]),
  ) as Record<LifeCategory, { species: Set<number>; records: number }>;
  for (const r of unique) {
    species.add(r.speciesKey);
    if (r.categories.includes("plants")) plants.add(r.speciesKey);
    if (r.kingdomKey === 1) animals.add(r.speciesKey);
    if (r.marine) marine.add(r.speciesKey);
    for (const cat of r.categories) {
      if (counts[cat]) {
        counts[cat].species.add(r.speciesKey);
        counts[cat].records++;
      }
    }
  }
  return {
    recordCount: unique.length,
    observationCount: unique.length,
    speciesCount: species.size,
    plants: plants.size,
    animals: animals.size,
    marine: marine.size,
    categories: Object.fromEntries(
      lifeCategories.map((c) => [
        c.id,
        {
          speciesCount: counts[c.id].species.size,
          recordCount: counts[c.id].records,
        },
      ]),
    ) as LifeStats["categories"],
  };
}
export type LifeCluster = {
  id: string;
  lat: number;
  lon: number;
  decimalLatitude: number;
  decimalLongitude: number;
  category: LifeCategory;
  count: number;
  recordCount: number;
  speciesCount: number;
  records: LifeObservation[];
  speciesKeys: number[];
};
/** Symbols at overview scale represent a cell aggregate, never an invented animal.
 * The position is an actual representative occurrence rather than a random point.
 */
export function clusterLifeRecords(
  records: readonly LifeObservation[],
  cellDegrees = 12,
): LifeCluster[] {
  const size = Math.max(0.01, Math.min(90, cellDegrees)),
    cells = new Map<string, LifeObservation[]>();
  for (const r of records) {
    const x = Math.floor((r.decimalLongitude + 180) / size),
      y = Math.floor((r.decimalLatitude + 90) / size),
      key = `${r.category}:${x}:${y}`;
    const cell = cells.get(key);
    if (cell) cell.push(r);
    else cells.set(key, [r]);
  }
  return [...cells].map(([id, items]) => {
    const representative = items[Math.floor(items.length / 2)],
      speciesKeys = [...new Set(items.map((r) => r.speciesKey))];
    return {
      id,
      lat: representative.decimalLatitude,
      lon: representative.decimalLongitude,
      decimalLatitude: representative.decimalLatitude,
      decimalLongitude: representative.decimalLongitude,
      category: representative.category,
      count: items.length,
      recordCount: items.length,
      speciesCount: speciesKeys.length,
      records: items,
      speciesKeys,
    };
  });
}
export function cellDegreesForHeight(height: number): number {
  return height > 15000000
    ? 18
    : height > 6500000
      ? 10
      : height > 1800000
        ? 4
        : height > 400000
          ? 1
          : height > 80000
            ? 0.2
            : 0.025;
}
export function speciesDistribution(
  records: readonly LifeObservation[],
  speciesKey: number,
): LifeObservation[] {
  return records.filter((r) => r.speciesKey === speciesKey);
}
export type LifeSpecies = {
  id: number;
  speciesKey: number;
  scientificName: string;
  chineseName?: string;
  category: LifeCategory;
  categories: LifeCategory[];
  observationCount: number;
  recordCount: number;
  continents: string[];
  countries: string[];
  marine: boolean;
  photo?: NonNullable<Species["media"]>[number];
  localPhoto?: string;
  records: LifeObservation[];
  hasRecording: boolean;
  soundSource?: string;
  habitat: string;
};
export function groupLifeSpecies(
  records: readonly LifeObservation[],
): LifeSpecies[] {
  const grouped = new Map<number, LifeObservation[]>();
  for (const record of records) {
    const group = grouped.get(record.speciesKey);
    if (group) group.push(record);
    else grouped.set(record.speciesKey, [record]);
  }
  return [...grouped].map(([key, rows]) => {
    const first = rows[0],
      withPhoto =
        rows.find((r) => r.localPhoto) || rows.find((r) => r.media?.length),
      categories = [...new Set(rows.flatMap((r) => r.categories))];
    return {
      id: key,
      speciesKey: key,
      scientificName: first.scientificName,
      chineseName: chinese[first.scientificName],
      category: first.category,
      categories,
      observationCount: rows.length,
      recordCount: rows.length,
      continents: [
        ...new Set(
          rows.map((r) => r.continent).filter((v): v is string => !!v),
        ),
      ],
      countries: [
        ...new Set(rows.map((r) => r.country).filter((v): v is string => !!v)),
      ],
      marine: rows.some((r) => r.marine),
      photo: withPhoto?.media?.[0],
      localPhoto: withPhoto?.localPhoto,
      records: rows,
      hasRecording: first.scientificName === "Megaptera novaeangliae",
      soundSource:
        first.scientificName === "Megaptera novaeangliae"
          ? "https://www.fisheries.noaa.gov/national/science-data/sounds-ocean-mammals"
          : undefined,
      habitat: first.marine
        ? "海洋；具体栖息深度和底质见原始记录"
        : "原始记录未统一标注栖息地，详见来源",
    };
  });
}
const distributionCache = new Map<
  number,
  Promise<{
    records: LifeObservation[];
    offline: boolean;
    availableRecordCount?: number;
  }>
>();
/** A user-requested species distribution fetch; source counts remain record counts.
 * Falls back to the same bundled observations, never synthetic coordinates.
 */
export function fetchSpeciesDistribution(
  speciesKey: number,
  snapshot: readonly LifeObservation[],
): Promise<{
  records: LifeObservation[];
  offline: boolean;
  availableRecordCount?: number;
}> {
  if (distributionCache.has(speciesKey))
    return distributionCache.get(speciesKey)!;
  const fallback = speciesDistribution(snapshot, speciesKey),
    representative = fallback[0];
  if (!representative) return Promise.resolve({ records: [], offline: true });
  const params = new URLSearchParams({
    taxonKey: String(speciesKey),
    hasCoordinate: "true",
    hasGeospatialIssue: "false",
    occurrenceStatus: "PRESENT",
    license: "CC_BY_4_0",
    limit: "300",
  });
  const url = "https://api.gbif.org/v1/occurrence/search?" + params,
    key = "living-earth:distribution:v2:" + speciesKey;
  const job = (async () => {
    try {
      let cached:
        { at: number; data: { count: number; results: Species[] } } | undefined;
      try {
        cached = JSON.parse(localStorage.getItem(key) || "null") || undefined;
      } catch {}
      let data: { count: number; results: Species[] };
      if (cached && Date.now() - cached.at < 86400000) data = cached.data;
      else {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw Error("GBIF 分布查询暂不可用");
        data = await response.json();
        try {
          localStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
        } catch {}
      }
      const incoming = data.results
        .filter(
          (r) =>
            Number.isFinite(r.decimalLatitude) &&
            Number.isFinite(r.decimalLongitude) &&
            Math.abs(r.decimalLatitude!) <= 90 &&
            Math.abs(r.decimalLongitude!) <= 180,
        )
        .map((r) => ({
          ...r,
          category: representative.category,
          categories: [...representative.categories],
          marine: representative.marine,
          source: "GBIF" as const,
          id: "gbif:" + r.key,
          speciesKey,
          scientificName: representative.scientificName,
          sourceUrl: "https://www.gbif.org/occurrence/" + r.key,
          localPhoto: snapshot.find((s) => s.key === r.key)?.localPhoto,
          media: r.media?.filter(
            (m) =>
              m.license?.includes("/licenses/by/") ||
              m.license?.includes("/publicdomain/zero/"),
          ),
          decimalLatitude: r.decimalLatitude!,
          decimalLongitude: r.decimalLongitude!,
        }));
      return {
        records: [
          ...new Map([...fallback, ...incoming].map((r) => [r.id, r])).values(),
        ],
        offline: false,
        availableRecordCount: data.count,
      };
    } catch {
      return { records: fallback, offline: true };
    }
  })();
  if (distributionCache.size >= 16) {
    const oldest = distributionCache.keys().next().value;
    if (oldest !== undefined) distributionCache.delete(oldest);
  }
  distributionCache.set(speciesKey, job);
  return job;
}

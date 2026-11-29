import type { BiomeId } from "../data";
import { habitatAt, pathX } from "./biomes";
export type HabitatId =
  | "trail"
  | "fern"
  | "old-growth"
  | "stream"
  | "meadow"
  | "ridge"
  | "reef-edge"
  | "coral-garden"
  | "rock-channel"
  | "sand-basin"
  | "outer-water"
  | "sponge-garden"
  | "shelf-slope";
export type ExplorationSite = {
  id: HabitatId;
  name: string;
  x: number;
  z: number;
  radius: number;
};
// Designed exploration stops, not biological observations or surveyed habitat polygons.
const forestSites: ExplorationSite[] = [
  { id: "trail", name: "林间小径", x: 0, z: 18, radius: 75 },
  { id: "fern", name: "蕨类谷地", x: -210, z: -230, radius: 150 },
  { id: "old-growth", name: "老林与倒木", x: 160, z: -460, radius: 210 },
  {
    id: "stream",
    name: "苔岩溪岸",
    x: 55 + Math.sin(-750 * 0.005) * 28,
    z: -750,
    radius: 110,
  },
  { id: "meadow", name: "林间草甸", x: 350, z: -80, radius: 135 },
  { id: "ridge", name: "针阔混交林", x: -1250, z: -1500, radius: 340 },
];
// Open trail links every forest stop. Paths are designed, not surveyed hydrology.
export const forestTrail: [number, number][] = [
  [0, 18],
  [-80, -60],
  [-210, -230],
  [-530, -560],
  [-880, -1120],
  [-1250, -1500],
  [-650, -1280],
  [55 + Math.sin(-750 * 0.005) * 28, -750],
  [160, -460],
  [310, -300],
  [350, -80],
  [120, -90],
  [0, 18],
];
export function forestTrailDistance(x: number, z: number) {
  let best = Math.abs(x - pathX(z, "forest"));
  for (let i = 1; i < forestTrail.length; i++) {
    const [ax, az] = forestTrail[i - 1],
      [bx, bz] = forestTrail[i],
      dx = bx - ax,
      dz = bz - az;
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
    );
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}
const oceanSites: ExplorationSite[] = [
  { id: "reef-edge", name: "礁缘", x: -100, z: 18, radius: 140 },
  { id: "coral-garden", name: "珊瑚花园", x: -190, z: -210, radius: 170 },
  { id: "rock-channel", name: "礁岩通道", x: 160, z: -430, radius: 210 },
  { id: "sand-basin", name: "开阔沙地", x: 470, z: -150, radius: 220 },
  { id: "sponge-garden", name: "海绵与软珊瑚", x: -620, z: -620, radius: 200 },
  { id: "outer-water", name: "外海水域", x: 660, z: -870, radius: 380 },
  { id: "shelf-slope", name: "外礁坡地", x: 15800, z: -15800, radius: 900 },
];
export function explorationSites(kind: BiomeId): ExplorationSite[] {
  return kind === "forest" ? forestSites : kind === "ocean" ? oceanSites : [];
}
export function habitatProfile(
  x: number,
  z: number,
  kind: BiomeId,
  height = 0,
  slope = 0,
) {
  const h = habitatAt(x, z, kind, height, slope);
  let closest: ExplorationSite | undefined,
    best = Infinity;
  for (const site of explorationSites(kind)) {
    const score = Math.hypot(x - site.x, z - site.z) / site.radius;
    if (score < best) {
      best = score;
      closest = site;
    }
  }
  let id: HabitatId =
    kind === "ocean"
      ? h.mosaic > 0.6
        ? "coral-garden"
        : h.mosaic < 0.25
          ? "sand-basin"
          : "rock-channel"
      : h.wet
        ? "stream"
        : h.clearing
          ? "meadow"
          : h.grove
            ? "old-growth"
            : "fern";
  if (closest && best < 1) id = closest.id;
  if (kind === "forest" && Math.abs(x - (55 + Math.sin(z * 0.005) * 28)) < 10)
    id = "stream";
  const names: Record<HabitatId, string> = {
    trail: "林间小径",
    fern: "蕨类谷地",
    "old-growth": "老林与倒木",
    stream: "苔岩溪岸",
    meadow: "林间草甸",
    ridge: "针阔混交林",
    "reef-edge": "礁缘",
    "coral-garden": "珊瑚花园",
    "rock-channel": "礁岩通道",
    "sand-basin": "开阔沙地",
    "outer-water": "外海水域",
    "sponge-garden": "海绵与软珊瑚",
    "shelf-slope": "外礁坡地",
  };
  const forest = kind === "forest",
    ocean = kind === "ocean";
  const tree = forest
    ? id === "meadow"
      ? 0.12
      : id === "stream"
        ? 0.6
        : id === "old-growth"
          ? 1.25
          : 1
    : 1;
  const reef = ocean
    ? id === "coral-garden"
      ? 1
      : id === "sponge-garden"
        ? 0.95
        : id === "reef-edge"
          ? 0.65
          : id === "rock-channel"
            ? 0.35
            : id === "sand-basin"
              ? 0.015
              : 0.005
    : 0;
  return {
    ...h,
    id,
    name: names[id],
    tree,
    reef,
    forest,
    ocean,
    siteClearance: closest
      ? Math.hypot(x - closest.x, z - closest.z)
      : Infinity,
    // Secondary paths join the main trail to clearings without sealing the forest.
    path: forest ? forestTrailDistance(x, z) < 1.8 : h.path,
    cover: forest
      ? id === "fern"
        ? 1.6
        : id === "stream"
          ? 1.35
          : id === "old-growth"
            ? 0.8
            : id === "meadow"
              ? 1.2
              : 1
      : 1,
    rock: ocean
      ? id === "rock-channel"
        ? 2.7
        : id === "reef-edge"
          ? 1.3
          : id === "coral-garden"
            ? 0.85
            : id === "sand-basin"
              ? 0.1
              : 0.18
      : forest && id === "stream"
        ? 2
        : 1,
  };
}
export function habitatWeight(
  id: string,
  role: "tree" | "cover" | "rock",
  h: ReturnType<typeof habitatProfile>,
) {
  if (h.forest) {
    if (role === "tree") {
      const broad = id === "broadleaf";
      return (
        h.tree *
        (broad ? (h.id === "ridge" ? 0.45 : 1.1) : h.id === "ridge" ? 1.7 : 1)
      );
    }
    if (role === "rock")
      return (
        h.rock *
        (id === "dead_tree_trunk" ? (h.id === "old-growth" ? 3 : 0.5) : 1)
      );
    if (id === "grass_bermuda_01" || id === "grass_medium_02")
      return h.id === "meadow" ? 2.8 : h.id === "old-growth" ? 0.18 : 0.45;
    if (id.startsWith("fern")) return h.cover * (h.id === "meadow" ? 0.12 : 1);
    if (id === "shrub_02")
      return h.id === "meadow" ? 0.1 : h.id === "old-growth" ? 1.5 : 1;
    return h.cover;
  }
  if (h.ocean) {
    if (role === "cover") {
      if (id === "reef-sponge" || id === "reef-soft")
        return h.reef * (h.id === "sponge-garden" ? 2.8 : 0.4);
      if (id === "reef-boulder")
        return h.reef * (h.id === "rock-channel" ? 2.2 : 1);
      if (id === "reef-table")
        return h.reef * (h.id === "coral-garden" ? 1.6 : 0.7);
      if (id === "reef-starfish")
        return h.id === "sand-basin" ? 0.12 : h.reef * 0.7;
      if (id === "coral" || id === "branching-coral") return h.reef * 0.35;
      return h.reef;
    }
    return h.rock;
  }
  return 1;
}

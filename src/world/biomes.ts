import type { BiomeId } from "../data";
export type AssetSpec = {
  id: string;
  url: string;
  height?: number;
  width?: number;
  groundOffset?: number;
  groundBury?: number;
  wind?: boolean;
  variant?: number;
  alphaId?: string;
  distant?: string;
};
const v2 = (id: string, params: Partial<AssetSpec> = {}): AssetSpec => ({
  id,
  url: `/assets/v2/models/${id}.glb`,
  ...params,
});
export const assetSpecs: Record<string, AssetSpec> = {
  fir: {
    id: "fir",
    url: "/assets/models/fir-canopy.glb",
    height: 24,
    distant: "/assets/models/fir-canopy-far.glb",
    wind: true,
  },
  "fir-hero": {
    id: "fir-hero",
    url: "/assets/models/fir-near-packed.glb",
    height: 25,
    wind: true,
  },
  broadleaf: {
    id: "broadleaf",
    url: "/assets/v2/models/tree_small_02-canopy.glb",
    distant: "/assets/v2/models/tree_small_02-canopy-far.glb",
    height: 18,
    wind: true,
    alphaId: "tree_small_02",
  },
  fern_young: {
    id: "fern_young",
    url: "/assets/models/fern_02/fern_02.gltf",
    height: 0.45,
    variant: 2,
    wind: true,
    alphaId: "fern_02",
  },
  rock_moss_02: {
    id: "rock_moss_02",
    url: "/assets/models/rock_moss_set_01/rock_moss_set_01.gltf",
    width: 3.8,
    variant: 1,
  },
  rock_moss_03: {
    id: "rock_moss_03",
    url: "/assets/models/rock_moss_set_01/rock_moss_set_01.gltf",
    width: 5.5,
    variant: 4,
  },
  fern_02: {
    id: "fern_02",
    url: "/assets/models/fern_02/fern_02.gltf",
    height: 0.85,
    variant: 0,
    wind: true,
  },
  nettle_plant: {
    id: "nettle_plant",
    url: "/assets/models/nettle_plant/nettle_plant.gltf",
    height: 1,
    variant: 4,
    wind: true,
  },
  shrub_sorrel_01: {
    id: "shrub_sorrel_01",
    url: "/assets/models/shrub_sorrel_01/shrub_sorrel_01.gltf",
    height: 0.3,
    variant: 2,
    wind: true,
  },
  rock_moss_set_01: {
    id: "rock_moss_set_01",
    url: "/assets/models/rock_moss_set_01/rock_moss_set_01.gltf",
    width: 3,
    variant: 0,
  },
  rock_face_01: {
    id: "rock_face_01",
    url: "/assets/models/rock_face_01/rock_face_01.gltf",
    width: 9,
  },
  coral: {
    id: "coral",
    url: "/assets/models/coral-reef.glb",
    width: 2.2,
    groundOffset: -0.18,
    distant: "/assets/models/coral-reef-far.glb",
  },
  "reef-table": v2("acropora_cytherea_anten-reef", {
    id: "reef-table",
    width: 3.8,
    groundBury: 0.36,
    distant: "/assets/v2/models/acropora_cytherea_anten-reef-far.glb",
  }),
  "reef-boulder": v2("porites_lutea_anten-reef", {
    id: "reef-boulder",
    width: 4.8,
    groundBury: 0.3,
    distant: "/assets/v2/models/porites_lutea_anten-reef-far.glb",
  }),
  "reef-brain": v2("favia_komang-reef", {
    id: "reef-brain",
    width: 2.5,
    groundBury: 0.3,
    distant: "/assets/v2/models/favia_komang-reef-far.glb",
  }),
  "reef-sponge": v2("sponge_4_anten-reef", {
    id: "reef-sponge",
    width: 2.6,
    groundBury: 0.3,
    distant: "/assets/v2/models/sponge_4_anten-reef-far.glb",
  }),
  "reef-soft": v2("lobophytum_komang-reef", {
    id: "reef-soft",
    width: 3.5,
    groundBury: 0.35,
    distant: "/assets/v2/models/lobophytum_komang-reef-far.glb",
  }),
  "reef-starfish": v2("pincushion_starfish_komang-reef", {
    id: "reef-starfish",
    width: 0.75,
    groundBury: 0.25,
    distant: "/assets/v2/models/pincushion_starfish_komang-reef-far.glb",
  }),
  "branching-coral": v2("branching-coral", {
    url: "/assets/v2/models/branching-coral-mid.glb",
    distant: "/assets/v2/models/branching-coral-far.glb",
    width: 1.6,
  }),
  fish: { id: "fish", url: "/assets/models/fish.glb", width: 0.8 },
  jacaranda_tree: v2("jacaranda_tree", {
    url: "/assets/v2/models/jacaranda_tree-mid.glb",
    height: 20,
    wind: true,
    distant: "/assets/v2/models/jacaranda_tree-lod.glb",
  }),
  island_tree_02: v2("island_tree_02", {
    url: "/assets/v2/models/island_tree_02-mid.glb",
    height: 4.5,
    wind: true,
    distant: "/assets/v2/models/island_tree_02-lod.glb",
  }),
  tree_small_02: v2("tree_small_02", {
    url: "/assets/v2/models/tree_small_02-mid.glb",
    height: 5,
    wind: true,
    distant: "/assets/v2/models/tree_small_02-lod.glb",
  }),
  quiver_tree_01: v2("quiver_tree_01", {
    height: 3,
    wind: true,
    distant: "/assets/v2/models/quiver_tree_01-lod.glb",
  }),
  grass_bermuda_01: v2("grass_bermuda_01", { height: 0.45, wind: true }),
  grass_medium_02: v2("grass_medium_02", { height: 1.1, wind: true }),
  shrub_02: v2("shrub_02", { height: 1.5, wind: true }),
  calathea_orbifolia_01: v2("calathea_orbifolia_01", {
    height: 1.1,
    wind: true,
  }),
  dead_tree_trunk: v2("dead_tree_trunk", { width: 6 }),
  rock_face_02: v2("rock_face_02", { width: 8 }),
  crystalline_iceplant: v2("crystalline_iceplant", {
    height: 0.25,
    wind: true,
  }),
  namaqualand_rocks_01: v2("namaqualand_rocks_01", { width: 5 }),
  "sea-turtle": v2("sea-turtle", { width: 1.1 }),
  butterfly: v2("butterfly", { width: 0.16 }),
  songbird: v2("songbird", { height: 0.17 }),
  rabbit: v2("rabbit", { height: 0.4 }),
  frog: v2("frog", { width: 0.14 }),
  "blue-whale": v2("blue-whale", { width: 24 }),
  "fish-school": v2("fish-school", { width: 4 }),
  "scarlet-macaw": v2("scarlet-macaw", { width: 1.1 }),
};
export type BiomeLook = {
  sky: string;
  fog: string;
  fogDensity: number;
  ground: string;
  groundColor: string;
  sun: number;
  exposure: number;
  trees: [string, number][];
  cover: [string, number][];
  rocks: [string, number][];
  water: boolean;
  rain: number;
  ambient: number;
};
export const biomeLooks: Record<BiomeId, BiomeLook> = {
  forest: {
    sky: "#9badac",
    fog: "#b2c0ae",
    fogDensity: 0.0035,
    ground: "ground",
    groundColor: "#c3c5b0",
    sun: 1.75,
    exposure: 1,
    trees: [
      ["fir", 10],
      ["broadleaf", 20],
      ["tree_small_02", 10],
      ["shrub_02", 14],
    ],
    cover: [
      ["fern_02", 240],
      ["fern_young", 170],
      ["nettle_plant", 36],
      ["shrub_sorrel_01", 210],
      ["grass_bermuda_01", 340],
      ["grass_medium_02", 85],
    ],
    rocks: [
      ["rock_moss_set_01", 3],
      ["rock_moss_02", 1],
      ["dead_tree_trunk", 2],
    ],
    water: true,
    rain: 0.2,
    ambient: 1.1,
  },
  ocean: {
    sky: "#0b4558",
    fog: "#0e4c5c",
    fogDensity: 0.012,
    ground: "sand",
    groundColor: "#aabeb9",
    sun: 2.4,
    exposure: 1.0,
    trees: [],
    cover: [
      ["coral", 22],
      ["branching-coral", 2],
      ["reef-table", 26],
      ["reef-boulder", 20],
      ["reef-brain", 24],
      ["reef-sponge", 11],
      ["reef-soft", 20],
      ["reef-starfish", 10],
    ],
    rocks: [
      ["rock_moss_set_01", 6],
      ["rock_moss_02", 3],
      ["rock_moss_03", 3],
      ["rock_face_01", 0.5],
    ],
    water: true,
    rain: 0,
    ambient: 1.2,
  },
  rainforest: {
    sky: "#a6b9b3",
    fog: "#9bb2a2",
    fogDensity: 0.0023,
    ground: "ground",
    groundColor: "#a8b599",
    sun: 1.8,
    exposure: 0.95,
    trees: [
      ["jacaranda_tree", 14],
      ["island_tree_02", 8],
    ],
    cover: [
      ["calathea_orbifolia_01", 30],
      ["fern_02", 30],
      ["shrub_02", 9],
      ["shrub_sorrel_01", 30],
    ],
    rocks: [
      ["rock_moss_set_01", 2],
      ["dead_tree_trunk", 1],
    ],
    water: true,
    rain: 0.7,
    ambient: 1.3,
  },
  savanna: {
    sky: "#b9ccc9",
    fog: "#c4c9b4",
    fogDensity: 0.00038,
    ground: "grass",
    groundColor: "#bcb88d",
    sun: 2.5,
    exposure: 1,
    trees: [
      ["jacaranda_tree", 0.5],
      ["shrub_02", 2],
    ],
    cover: [
      ["grass_medium_02", 140],
      ["grass_bermuda_01", 240],
    ],
    rocks: [["namaqualand_rocks_01", 0.6]],
    water: false,
    rain: 0,
    ambient: 1.6,
  },
  alpine: {
    sky: "#bfd7e5",
    fog: "#c3d4dd",
    fogDensity: 0.000055,
    ground: "rock",
    groundColor: "#bfc5b5",
    sun: 2.7,
    exposure: 1,
    trees: [["fir", 2]],
    cover: [
      ["grass_medium_02", 28],
      ["grass_bermuda_01", 45],
    ],
    rocks: [
      ["rock_face_02", 4],
      ["namaqualand_rocks_01", 3],
    ],
    water: true,
    rain: 0,
    ambient: 1.5,
  },
  wetland: {
    sky: "#b8cbd0",
    fog: "#b5c8bd",
    fogDensity: 0.001,
    ground: "mud",
    groundColor: "#a6afa0",
    sun: 1.8,
    exposure: 1,
    trees: [
      ["tree_small_02", 0.8],
      ["shrub_02", 3],
    ],
    cover: [
      ["grass_medium_02", 210],
      ["grass_bermuda_01", 160],
      ["nettle_plant", 12],
    ],
    rocks: [["rock_moss_set_01", 0.8]],
    water: true,
    rain: 0.3,
    ambient: 1.6,
  },
  desert: {
    sky: "#b9ccd3",
    fog: "#cfbea7",
    fogDensity: 0.00032,
    ground: "desert",
    groundColor: "#d6b58b",
    sun: 3,
    exposure: 0.95,
    trees: [["quiver_tree_01", 0.3]],
    cover: [["crystalline_iceplant", 2]],
    rocks: [
      ["namaqualand_rocks_01", 3],
      ["rock_face_02", 1],
    ],
    water: false,
    rain: 0,
    ambient: 1.4,
  },
  coast: {
    sky: "#b8d1d7",
    fog: "#a7c3c5",
    fogDensity: 0.0007,
    ground: "sand",
    groundColor: "#c3c7b5",
    sun: 2.4,
    exposure: 1.1,
    trees: [["island_tree_02", 2]],
    cover: [
      ["crystalline_iceplant", 26],
      ["grass_medium_02", 14],
    ],
    rocks: [
      ["rock_face_01", 3],
      ["rock_moss_set_01", 3],
    ],
    water: true,
    rain: 0,
    ambient: 1.6,
  },
};
// Art placement expresses habitat structure; these are not biological occurrence coordinates.
export function pathX(z: number, kind: BiomeId) {
  return (
    Math.sin(z * 0.004) * 35 +
    Math.sin(z * 0.011) * 8 +
    (kind === "rainforest" ? Math.sin(z * 0.001) * 45 : 0)
  );
}
export function habitatAt(
  x: number,
  z: number,
  kind: BiomeId,
  height: number,
  slope: number,
) {
  const mosaic =
    (Math.sin(x * 0.009 + Math.sin(z * 0.006)) * Math.cos(z * 0.007) + 1) * 0.5;
  const clearing = Math.sin(x * 0.017 - 0.8) * Math.cos(z * 0.019) > 0.84;
  const path = Math.abs(x - pathX(z, kind)) < (kind === "savanna" ? 3 : 2.6);
  return {
    mosaic,
    clearing,
    path,
    rocky: slope > 0.48 || mosaic < 0.19,
    grove: mosaic > 0.5,
    wet: Math.abs(x - (55 + Math.sin(z * 0.005) * 28)) < 12,
    height,
  };
}

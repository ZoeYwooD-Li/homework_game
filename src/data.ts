import { smallAnimals } from "./world/fauna";
export type BiomeId =
  | "forest"
  | "ocean"
  | "rainforest"
  | "savanna"
  | "alpine"
  | "wetland"
  | "desert"
  | "coast";
export type TravelMode = "walk" | "cycle" | "dive";
export type Region = {
  id: BiomeId;
  name: string;
  en: string;
  lat: number;
  lon: number;
  biome: string;
  kind: BiomeId;
  description: string;
  recording: string;
  extent: number;
  terrain: string;
  assets: string[];
  representativeSpecies: string[];
  sounds: string[];
  modes: TravelMode[];
  microhabitats: string[];
  accent: string;
  spawn?: [number, number];
};
const region = (
  r: Omit<Region, "extent" | "terrain" | "description">,
): Region => ({
  ...r,
  assets: [
    ...new Set([
      ...r.assets,
      ...smallAnimals(r.kind, "medium").map((a) => a.id),
    ]),
  ],
  extent: r.id === "ocean" ? 32768 : 4096,
  terrain: `/assets/v2/terrain/${r.id}.json`,
  description: "真实地理地形 · 生态素材重建，非逐树逐礁实景。",
});
export const regions: Region[] = [
  region({
    id: "forest",
    name: "比亚沃维耶扎森林",
    en: "Białowieża · Poland",
    lat: 52.72,
    lon: 23.86,
    biome: "温带森林",
    kind: "forest",
    recording: "波兰森林 / CC0",
    assets: [
      "fir",
      "broadleaf",
      "tree_small_02",
      "shrub_02",
      "fern_young",
      "grass_bermuda_01",
      "dead_tree_trunk",
      "fern_02",
      "nettle_plant",
      "shrub_sorrel_01",
      "rock_moss_set_01",
    ],
    representativeSpecies: [
      "Picea abies",
      "Bison bonasus",
      "Erithacus rubecula",
    ],
    sounds: ["forest", "stream"],
    modes: ["walk", "cycle"],
    microhabitats: [
      "林间小径",
      "蕨类谷地",
      "老林与倒木",
      "苔岩溪岸",
      "林间草甸",
      "针阔混交林",
    ],
    accent: "#b3c79b",
  }),
  region({
    id: "ocean",
    name: "珊瑚海的静谧",
    en: "Coral Sea · Queensland",
    lat: -16.5,
    lon: 145.9,
    biome: "海底岩礁",
    kind: "ocean",
    recording: "野外水听器、NOAA 鲸类实录；采录地见来源",
    assets: [
      "coral",
      "reef-table",
      "reef-boulder",
      "reef-brain",
      "reef-sponge",
      "reef-soft",
      "reef-starfish",
      "fish",
      "fish-school",
      "blue-whale",
      "sea-turtle",
      "rock_face_01",
    ],
    representativeSpecies: [
      "Lates calcarifer",
      "Balaenoptera musculus",
      "Megaptera novaeangliae",
    ],
    sounds: ["ocean", "whale"],
    modes: ["dive"],
    microhabitats: [
      "礁缘",
      "珊瑚花园",
      "礁岩通道",
      "开阔沙地",
      "海绵与软珊瑚",
      "外海水域",
      "外礁坡地",
    ],
    accent: "#87c7d3",
  }),
  region({
    id: "rainforest",
    name: "拉塞尔瓦雨林",
    en: "La Selva · Costa Rica",
    lat: 10.43,
    lon: -84,
    biome: "热带雨林",
    kind: "rainforest",
    recording: "真实热带雨林鸟虫录音；采录地见来源",
    assets: [
      "jacaranda_tree",
      "island_tree_02",
      "calathea_orbifolia_01",
      "shrub_02",
      "fern_02",
      "scarlet-macaw",
    ],
    representativeSpecies: ["Ara macao", "Alouatta palliata"],
    sounds: ["rainforest", "stream"],
    modes: ["walk", "cycle"],
    microhabitats: ["层叠树冠", "潮湿林下", "河岸", "雨雾空地"],
    accent: "#91b991",
  }),
  region({
    id: "savanna",
    name: "塞伦盖蒂原野",
    en: "Serengeti · Tanzania",
    lat: -2.35,
    lon: 34.83,
    biome: "稀树草原",
    kind: "savanna",
    recording: "真实草原风与昆虫野外录音；采录地见来源",
    assets: [
      "jacaranda_tree",
      "shrub_02",
      "grass_bermuda_01",
      "grass_medium_02",
      "namaqualand_rocks_01",
    ],
    representativeSpecies: ["Connochaetes taurinus", "Equus quagga"],
    sounds: ["grassland"],
    modes: ["walk", "cycle"],
    microhabitats: ["开阔草地", "稀树林", "岩石露头", "季节性低地"],
    accent: "#d4c496",
  }),
  region({
    id: "alpine",
    name: "劳特布龙嫩山谷",
    en: "Lauterbrunnen · Switzerland",
    lat: 46.58,
    lon: 7.95,
    biome: "高山",
    kind: "alpine",
    recording: "瑞士山风与真实溪流；采录地见来源",
    assets: ["fir", "rock_face_02", "namaqualand_rocks_01", "grass_medium_02"],
    representativeSpecies: ["Rupicapra rupicapra", "Aquila chrysaetos"],
    sounds: ["alpine", "stream"],
    modes: ["walk", "cycle"],
    microhabitats: ["山地草甸", "岩脊", "林线", "雪线", "高山溪谷"],
    accent: "#bacbd3",
  }),
  region({
    id: "wetland",
    name: "别布扎湿地",
    en: "Biebrza · Poland",
    lat: 53.55,
    lon: 22.65,
    biome: "湿地",
    kind: "wetland",
    recording: "真实蛙鸣、水鸟及水域录音；采录地见来源",
    assets: [
      "grass_medium_02",
      "shrub_02",
      "grass_bermuda_01",
      "rock_moss_set_01",
    ],
    representativeSpecies: ["Rana temporaria", "Grus grus"],
    sounds: ["wetland", "stream"],
    modes: ["walk", "cycle", "dive"],
    microhabitats: ["浅水池塘", "湿草甸", "水缘灌丛", "水下草地"],
    accent: "#a7c5ba",
  }),
  region({
    id: "desert",
    name: "纳米布的风",
    en: "Namib · Namibia",
    lat: -24.72,
    lon: 15.3,
    biome: "沙漠",
    kind: "desert",
    recording: "真实荒野风声；采录地见来源",
    assets: [
      "quiver_tree_01",
      "crystalline_iceplant",
      "namaqualand_rocks_01",
      "rock_face_02",
    ],
    representativeSpecies: ["Oryx gazella", "Welwitschia mirabilis"],
    sounds: ["desert"],
    modes: ["walk", "cycle"],
    microhabitats: ["沙丘", "砾石平原", "岩石露头", "稀疏植被带"],
    accent: "#d4b89a",
  }),
  region({
    id: "coast",
    name: "洛博斯角海岸",
    en: "Point Lobos · California",
    lat: 36.52,
    lon: -121.94,
    biome: "海岸与潮间带",
    kind: "coast",
    recording: "真实海浪与海鸟；采录地见来源",
    assets: [
      "rock_face_01",
      "crystalline_iceplant",
      "island_tree_02",
      "fish",
      "coral",
    ],
    representativeSpecies: ["Enhydra lutris", "Larus occidentalis"],
    sounds: ["coast", "ocean"],
    modes: ["walk", "cycle", "dive"],
    microhabitats: ["海岸小径", "岩岸", "潮间带", "近岸水下"],
    accent: "#b5d2cf",
  }),
];
export function findRegion(lat: number, lon: number) {
  return regions.find(
    (r) =>
      Math.hypot(
        (r.lat - lat) * 111320,
        (r.lon - lon) * 111320 * Math.cos((lat * Math.PI) / 180),
      ) <
      r.extent * 0.5,
  );
}
export const layers = [
  { id: "plants", name: "植物", key: 6 },
  { id: "birds", name: "鸟类", key: 212 },
  { id: "mammals", name: "哺乳动物", key: 359 },
  { id: "marine", name: "海洋生物", key: 733 },
];
export const biomeRegions = [
  { name: "热带雨林", lat: -3.1, lon: -60, description: "亚马孙盆地" },
  { name: "温带森林", lat: 52.72, lon: 23.86, description: "欧洲温带林地" },
  { name: "草原", lat: -2.3, lon: 34.8, description: "塞伦盖蒂" },
  { name: "高山", lat: 28, lon: 86.9, description: "喜马拉雅山" },
  { name: "湿地", lat: -18, lon: 22.8, description: "奥卡万戈三角洲" },
  { name: "沙漠", lat: 24, lon: 13, description: "撒哈拉" },
  { name: "海岸", lat: 36.27, lon: -121.8, description: "加州海岸" },
  { name: "珊瑚礁", lat: -16.5, lon: 145.9, description: "大堡礁" },
  { name: "海藻森林", lat: 36.62, lon: -121.91, description: "蒙特雷湾" },
  { name: "深海", lat: 11.3, lon: 142.2, description: "马里亚纳海沟" },
];
export type Species = {
  key: number;
  scientificName: string;
  localPhoto?: string;
  kingdomKey?: number;
  classKey?: number;
  orderKey?: number;
  recordedBy?: string;
  datasetKey?: string;
  vernacularName?: string;
  decimalLatitude?: number;
  decimalLongitude?: number;
  eventDate?: string;
  datasetName?: string;
  license?: string;
  references?: string;
  media?: {
    identifier: string;
    creator?: string;
    rightsHolder?: string;
    license?: string;
  }[];
  basisOfRecord?: string;
  locality?: string;
};
export const chinese: Record<string, string> = {
  "Picea abies": "欧洲云杉",
  "Balaenoptera musculus": "蓝鲸",
  "Ara macao": "绯红金刚鹦鹉",
  "Connochaetes taurinus": "斑纹角马",
  "Equus quagga": "平原斑马",
  "Rupicapra rupicapra": "岩羚羊",
  "Oryx gazella": "南非剑羚",
  "Dryopteris filix-mas": "欧洲鳞毛蕨",
  "Bison bonasus": "欧洲野牛",
  "Erithacus rubecula": "欧亚鸲",
  "Lates calcarifer": "尖吻鲈",
  "Megaptera novaeangliae": "座头鲸",
  "Pinus sylvestris": "欧洲赤松",
  "Passer montanus": "树麻雀",
  "Capreolus capreolus": "欧洲狍",
  "Sciurus vulgaris": "欧亚红松鼠",
  "Garrulus glandarius": "松鸦",
  "Daphne mezereum": "欧瑞香",
  "Lutjanus bohar": "双斑笛鲷",
  "Histrio histrio": "条纹躄鱼",
  "Nembrotha lineolata": "线纹多彩海蛞蝓",
  "Pseuderanthemum variabile": "多变拟美花",
};
export function coordinate(lat: number, lon: number) {
  return `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? "N" : "S"}  ${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? "E" : "W"}`;
}

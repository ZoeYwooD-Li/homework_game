import type { BiomeId } from "../data";
import type { Quality } from "../Explore";
export type AnimalKind =
  | "whale"
  | "school"
  | "bird"
  | "fish"
  | "insect"
  | "ground"
  | "perched"
  | "amphibian"
  | "turtle";
export type AnimalJob = { id: string; kind: AnimalKind; count: number };
// Visual encounters, not GBIF observations or estimates of local populations.
export function smallAnimals(biome: BiomeId, quality: Quality): AnimalJob[] {
  const count = quality === "low" ? 0.6 : 1;
  const definitions: Partial<Record<BiomeId, [string, AnimalKind, number][]>> =
    {
      forest: [
        ["butterfly", "insect", 10],
        ["songbird", "perched", 7],
        ["rabbit", "ground", 4],
        ["frog", "amphibian", 5],
      ],
      rainforest: [
        ["butterfly", "insect", 9],
        ["frog", "amphibian", 4],
      ],
      wetland: [
        ["butterfly", "insect", 7],
        ["songbird", "perched", 3],
        ["frog", "amphibian", 6],
      ],
      alpine: [
        ["butterfly", "insect", 3],
        ["songbird", "perched", 2],
      ],
      savanna: [["butterfly", "insect", 5]],
      coast: [["butterfly", "insect", 4]],
    };
  return (definitions[biome] || []).map(([id, kind, n]) => ({
    id,
    kind,
    count: Math.max(1, Math.round(n * count)),
  }));
}

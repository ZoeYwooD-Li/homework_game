import * as T from "three";
import type { Region } from "../data";
import type { Quality } from "../Explore";
import { AssetRepository, type Template } from "./assets";
import { biomeLooks } from "./biomes";
import { habitatProfile, habitatWeight } from "./ecology";
export type Obstacle = { x: number; z: number; radius: number; height: number };
type Placement = {
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  nx?: number;
  nz?: number;
};
type Chunk = {
  key: string;
  root: T.Group;
  obstacles: Obstacle[];
  instances: number;
  meshes: T.InstancedMesh[];
  lastDistance: number;
  composition: Record<string, number>;
};
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export class HabitatStreamer {
  chunks = new Map<string, Chunk>();
  templates = new Map<string, { near: Template; far: Template }>();
  disposed = false;
  queue: { x: number; z: number; distance: number }[] = [];
  lastCell = "";
  budget = 1;
  chunkSize = 64;
  totalInstances = 0;
  pool: T.InstancedMesh[] = [];
  constructor(
    private scene: T.Scene,
    private region: Region,
    private quality: Quality,
    private assets: AssetRepository,
    private ground: (x: number, z: number) => number,
    private seaLevel: number,
  ) {}
  async prepare() {
    const look = biomeLooks[this.region.kind];
    const ids = [
      ...new Set(
        [...look.trees, ...look.cover, ...look.rocks].map((a) => a[0]),
      ),
    ];
    const failures: string[] = [];
    await Promise.all(
      ids.map(async (id) => {
        try {
          const near = await this.assets.get(id),
            far = await this.assets.get(id, true);
          if (!this.disposed) this.templates.set(id, { near, far });
        } catch {
          failures.push(id);
        }
      }),
    );
    return failures;
  }
  slope(x: number, z: number) {
    return (
      Math.hypot(
        this.ground(x + 3, z) - this.ground(x - 3, z),
        this.ground(x, z + 3) - this.ground(x, z - 3),
      ) / 6
    );
  }
  setBudget(value: number) {
    const v = Math.max(0.55, Math.min(1, value));
    if (Math.abs(v - this.budget) > 0.1) {
      const old = this.budget;
      this.chunks.forEach((c) =>
        c.root.children.forEach((o) => {
          if (o instanceof T.LOD && o.levels[1])
            o.levels[1].distance *= v / old;
        }),
      );
      this.budget = v;
      this.lastCell = "";
    }
  }
  update(camera: T.Camera) {
    if (this.disposed) return;
    const cx = Math.floor(camera.position.x / this.chunkSize),
      cz = Math.floor(camera.position.z / this.chunkSize),
      radius = this.quality === "low" || this.budget < 0.75 ? 2 : 3,
      key = `${cx},${cz},${radius}`;
    if (key !== this.lastCell) {
      this.lastCell = key;
      const wanted = new Set<string>();
      this.queue = [];
      for (let x = cx - radius; x <= cx + radius; x++)
        for (let z = cz - radius; z <= cz + radius; z++) {
          const wx = (x + 0.5) * this.chunkSize,
            wz = (z + 0.5) * this.chunkSize;
          if (
            Math.abs(wx) > this.region.extent / 2 ||
            Math.abs(wz) > this.region.extent / 2
          )
            continue;
          const k = `${x},${z}`;
          wanted.add(k);
          if (!this.chunks.has(k))
            this.queue.push({
              x,
              z,
              distance: Math.hypot(
                wx - camera.position.x,
                wz - camera.position.z,
              ),
            });
        }
      this.queue.sort((a, b) => a.distance - b.distance);
      for (const [k, c] of this.chunks)
        if (!wanted.has(k)) {
          this.release(c);
          this.chunks.delete(k);
        }
    }
    // At most one patch each frame, so entering new terrain does not stall movement.
    if (this.queue.length) {
      const next = this.queue.shift()!;
      const c = this.build(next.x, next.z);
      this.chunks.set(c.key, c);
      this.scene.add(c.root);
    }
    this.chunks.forEach((c) => {
      c.lastDistance = Math.hypot(
        c.root.position.x - camera.position.x,
        c.root.position.z - camera.position.z,
      );
      for (const child of c.root.children) {
        if (child instanceof T.LOD) child.update(camera);
      }
    });
  }
  build(ix: number, iz: number): Chunk {
    const size = this.chunkSize,
      originX = ix * size,
      originZ = iz * size,
      root = new T.Group();
    root.position.set(originX + size * 0.5, 0, originZ + size * 0.5);
    const c: Chunk = {
      key: `${ix},${iz}`,
      root,
      obstacles: [],
      instances: 0,
      meshes: [],
      lastDistance: 0,
      composition: {},
    };
    const hash =
      Math.imul(ix + 38591, 73856093) ^
      Math.imul(iz + 71833, 19349663) ^
      (this.region.kind.length * 971);
    const random = seeded(hash),
      look = biomeLooks[this.region.kind],
      factor =
        (this.quality === "low" ? 0.55 : this.quality === "high" ? 1.25 : 1) *
        this.budget;
    for (const [role, list] of [
      ["tree", look.trees],
      ["cover", look.cover],
      ["rock", look.rocks],
    ] as const) {
      for (const [id, density] of list) {
        const models = this.templates.get(id);
        if (!models) continue;
        const maximumWeight =
          this.region.kind === "forest" || this.region.kind === "ocean" ? 3 : 1;
        const expected = density * factor * maximumWeight,
          count = Math.floor(expected) + (random() < expected % 1 ? 1 : 0),
          positions: Placement[] = [];
        for (let i = 0; i < count; i++) {
          const x = originX + random() * size,
            z = originZ + random() * size,
            y = this.ground(x, z),
            slope = this.slope(x, z),
            h = habitatProfile(x, z, this.region.kind, y, slope);
          if (random() > habitatWeight(id, role, h) / maximumWeight) continue;
          if (h.path && role !== "cover") continue;
          if (
            this.region.kind === "forest" &&
            role !== "cover" &&
            h.siteClearance < 4
          )
            continue;
          if (
            this.region.kind === "ocean" &&
            role === "rock" &&
            Math.hypot(x + 100, z - 18) < 12
          )
            continue;
          if (
            this.region.kind === "forest" &&
            role === "tree" &&
            Math.hypot(x, z - 18) < 4
          )
            continue;
          if (
            this.region.kind === "forest" &&
            role !== "rock" &&
            Math.abs(x - (55 + Math.sin(z * 0.005) * 28)) < 2
          )
            continue;
          if (h.path && random() < 0.94) continue;
          if (
            this.region.kind !== "ocean" &&
            this.region.kind !== "wetland" &&
            y < this.seaLevel - 0.2
          )
            continue;
          if (
            role === "tree" &&
            (slope > 0.85 || (this.region.kind === "alpine" && y > 280))
          )
            continue;
          if (
            this.region.kind === "coast" &&
            y < this.seaLevel + 0.5 &&
            role !== "rock"
          )
            continue;
          if (this.region.kind === "rainforest" && h.wet && role !== "rock")
            continue;
          if (
            this.region.kind === "alpine" &&
            role === "cover" &&
            (slope > 0.7 || y > 430)
          )
            continue;
          if (this.region.kind === "wetland") {
            if (role === "tree" && y < this.seaLevel + 0.4) continue;
            if (role === "cover" && y < this.seaLevel - 1.7) continue;
          }
          if (this.region.kind === "ocean" && role === "cover") {
            const patch =
              (Math.sin(x * 0.095 + Math.sin(z * 0.031) * 1.8) *
                Math.cos(z * 0.083) +
                1) *
              0.5;
            if (-y + this.seaLevel > 65 || patch < 0.24) continue;
          }
          if (
            role === "cover" &&
            this.region.kind !== "savanna" &&
            this.region.kind !== "wetland" &&
            this.region.kind !== "forest" &&
            this.region.kind !== "ocean" &&
            h.mosaic < 0.25
          )
            continue;
          const scale =
            role === "tree"
              ? 0.74 + random() * 0.49
              : role === "rock"
                ? 0.55 + random() * 1.2
                : 0.65 + random() * 0.9;
          positions.push({
            x: x - root.position.x,
            y: role === "rock" ? y - models.near.height * scale * 0.34 : y,
            nx:
              role === "rock"
                ? -(this.ground(x + 2, z) - this.ground(x - 2, z)) / 4
                : 0,
            nz:
              role === "rock"
                ? -(this.ground(x, z + 2) - this.ground(x, z - 2)) / 4
                : 0,
            z: z - root.position.z,
            scale,
            yaw: random() * Math.PI * 2,
          });
          if (role === "tree" && id !== "shrub_02")
            c.obstacles.push({
              x,
              z,
              radius: Math.max(0.25, models.near.radius * scale),
              height: 18 * scale,
            });
          if (role === "rock")
            c.obstacles.push({
              x,
              z,
              radius: Math.max(0.5, models.near.radius * scale),
              height: 2.3 * scale,
            });
        }
        if (!positions.length) continue;
        c.composition[id] = positions.length;
        c.instances += positions.length;
        this.totalInstances += positions.length;
        const near = this.batch(models.near, positions, c, role === "tree"),
          far =
            models.far === models.near
              ? role === "cover"
                ? new T.Group()
                : near
              : this.batch(models.far, positions, c, false);
        if (near !== far) {
          const lod = new T.LOD();
          lod.addLevel(near, 0);
          lod.addLevel(
            far,
            (role === "tree"
              ? 72
              : role === "cover"
                ? this.region.kind === "ocean"
                  ? 58
                  : 100
                : 85) * this.budget,
          );
          root.add(lod);
        } else root.add(near);
      }
    }
    return c;
  }
  batch(t: Template, p: Placement[], chunk: Chunk, shadow: boolean) {
    const group = new T.Group(),
      o = new T.Object3D();
    for (const part of t.parts) {
      const mesh = new T.InstancedMesh(part.geometry, part.material, p.length);
      p.forEach((a, i) => {
        o.position.set(a.x, a.y, a.z);
        o.quaternion
          .setFromUnitVectors(
            new T.Vector3(0, 1, 0),
            new T.Vector3(a.nx || 0, 1, a.nz || 0).normalize(),
          )
          .multiply(
            new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a.yaw),
          );
        o.scale.setScalar(a.scale);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.castShadow = shadow && this.quality !== "low";
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      chunk.meshes.push(mesh);
    }
    return group;
  }
  composition() {
    const counts: Record<string, number> = {};
    for (const chunk of this.chunks.values())
      for (const [id, n] of Object.entries(chunk.composition))
        counts[id] = (counts[id] || 0) + n;
    return counts;
  }
  collides(x: number, y: number, z: number, diving: boolean) {
    for (const c of this.chunks.values()) {
      if (
        Math.abs(c.root.position.x - x) > this.chunkSize ||
        Math.abs(c.root.position.z - z) > this.chunkSize
      )
        continue;
      for (const a of c.obstacles)
        if (
          Math.hypot(x - a.x, z - a.z) < a.radius + 0.35 &&
          (!diving || y < this.ground(a.x, a.z) + a.height)
        )
          return true;
    }
    return false;
  }
  release(c: Chunk) {
    this.scene.remove(c.root);
    this.totalInstances -= c.instances;
    c.meshes.forEach((m) => m.dispose());
    c.root.clear();
  }
  dispose() {
    this.disposed = true;
    this.queue = [];
    this.chunks.forEach((c) => this.release(c));
    this.chunks.clear();
    this.templates.clear();
  }
}

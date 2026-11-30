import * as T from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { loadTerrain, sampleTerrain, type TerrainData } from "../terrain";
import { ambient } from "../audio";
import type { Region } from "../data";
import type { Mode, Quality, WorldEnvironment } from "../Explore";
import {
  AssetRepository,
  disposeObjects,
  type Actor,
  type NatureUniforms,
} from "./assets";
import { HabitatStreamer, seeded } from "./streaming";
import { biomeLooks, assetSpecs } from "./biomes";
import { habitatProfile } from "./ecology";
import { WaterSystem } from "./WaterSystem";
import { smallAnimals, type AnimalKind, type AnimalJob } from "./fauna";
import { terrainMaterial, makeTerrain } from "./terrainMesh";
export type SceneDiagnostics = {
  id: string;
  position: number[];
  fps: number;
  distance: number;
  extent: number;
  chunks: number;
  instances: number;
  triangles: number;
  geometries: number;
  textures: number;
  budget: number;
  depth: number;
  microhabitat: string;
  loading: boolean;
  disposed?: boolean;
  actors: number;
  animatedActors: number;
  warnings: string[];
  composition: Record<string, number>;
  animalTypes: Record<string, number>;
  water?: ReturnType<WaterSystem["diagnostics"]>;
};
declare global {
  interface Window {
    __earthScene?: SceneDiagnostics;
    __earthSceneHistory?: SceneDiagnostics[];
  }
}
type Options = {
  host: HTMLDivElement;
  region: Region;
  quality: Quality;
  getMode: () => Mode;
  getEnvironment: () => WorldEnvironment;
  onMode?: (mode: Mode) => void;
  onProgress: (s: string) => void;
  onReady: () => void;
  onDiscover: (s: string) => void;
  onMetrics: (s: string) => void;
};
export class WorldRenderer {
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(66, innerWidth / innerHeight, 0.09, 42000);
  renderer: T.WebGLRenderer;
  sun = new T.DirectionalLight(0xffedd3, 2.5);
  hemi = new T.HemisphereLight(0xd8e3db, 0x43513e, 1.5);
  sky?: Sky;
  uniforms: NatureUniforms = {
    time: { value: 0 },
    wind: { value: 1 },
    underwater: { value: 0 },
  };
  repository: AssetRepository;
  streamer?: HabitatStreamer;
  resources: T.Object3D[] = [];
  actors: {
    actor: Actor;
    kind: AnimalKind;
    id: string;
    index: number;
    anchor: T.Vector3;
  }[] = [];
  terrain?: TerrainData;
  horizon?: TerrainData;
  base = 0;
  seaLevel = 0;
  frame = 0;
  disposed = false;
  ready = false;
  water?: WaterSystem;
  particles?: T.Points;
  rain?: T.Points;
  keys = new Set<string>();
  velocity = new T.Vector3();
  yaw = 0;
  pitch = 0;
  drag = false;
  lastMouse = [0, 0];
  lastTime = performance.now();
  elapsed = 0;
  distance = 0;
  fpsTime = 0;
  fpsFrames = 0;
  fps = 60;
  budget = 1;
  slowCount = 0;
  pmrem?: T.WebGLRenderTarget;
  skyTexture?: T.DataTexture;
  modeBeforeWater: Mode = "walk";
  warnings: string[] = [];
  constructor(private o: Options) {
    const r = o.region,
      look = biomeLooks[r.kind];
    this.scene.background = new T.Color(look.sky);
    this.scene.fog = new T.FogExp2(look.fog, look.fogDensity);
    this.camera.rotation.order = "YXZ";
    this.renderer = new T.WebGLRenderer({
      antialias: o.quality !== "low",
      powerPreference: "high-performance",
    });
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        o.quality === "high" ? 1.5 : o.quality === "medium" ? 1.2 : 1,
      ),
    );
    this.renderer.shadowMap.enabled = o.quality !== "low" && r.kind !== "ocean";
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = look.exposure;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    o.host.appendChild(this.renderer.domElement);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(o.quality === "high" ? 2048 : 1024);
    Object.assign(this.sun.shadow.camera, {
      left: -65,
      right: 65,
      top: 65,
      bottom: -65,
      near: 1,
      far: 550,
    });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.08;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.hemi.intensity = look.ambient;
    this.repository = new AssetRepository(
      this.uniforms,
      r.kind === "ocean",
      (object) => {
        if (this.disposed) disposeObjects([object]);
        else this.resources.push(object);
      },
    );
    if (r.kind !== "ocean") {
      this.sky = new Sky();
      this.sky.scale.setScalar(42000);
      this.sky.material.uniforms.turbidity.value = r.kind === "desert" ? 4 : 7;
      this.sky.material.uniforms.rayleigh.value = 1.6;
      this.scene.add(this.sky);
    }
    window.addEventListener("keydown", this.keydown);
    window.addEventListener("keyup", this.keyup);
    window.addEventListener("blur", this.blur);
    window.addEventListener("mousemove", this.mousemove);
    window.addEventListener("mouseup", this.mouseup);
    window.addEventListener("resize", this.resize);
    this.renderer.domElement.addEventListener("mousedown", this.mousedown);
    window.addEventListener("earth:travel", this.travel as EventListener);
    this.frame = requestAnimationFrame(this.animate);
    void this.initialize();
  }
  ground = (x: number, z: number) => {
    if (!this.terrain) return 0;
    const edge = this.terrain.size / 2,
      distance = Math.max(Math.abs(x), Math.abs(z));
    if (this.o.region.kind !== "ocean" || distance <= edge || !this.horizon)
      return sampleTerrain(this.terrain, x, z) - this.base;
    const outer = sampleTerrain(this.horizon, x, z);
    const inner = sampleTerrain(
      this.terrain,
      T.MathUtils.clamp(x, -edge, edge),
      T.MathUtils.clamp(z, -edge, edge),
    );
    return (
      T.MathUtils.lerp(
        inner,
        outer,
        T.MathUtils.smoothstep(distance, edge, edge + 600),
      ) - this.base
    );
  };
  keydown = (e: KeyboardEvent) => {
    if (e.code === "Tab") {
      this.keys.clear();
      this.velocity.set(0, 0, 0);
      this.drag = false;
      return;
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement
    )
      return;
    if (
      [
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
        "KeyQ",
        "KeyE",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "ShiftLeft",
        "ShiftRight",
      ].includes(e.code)
    ) {
      this.keys.add(e.code);
      e.preventDefault();
    }
  };
  keyup = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  blur = () => {
    this.keys.clear();
    this.drag = false;
  };
  mousemove = (e: MouseEvent) => {
    if (document.pointerLockElement === this.renderer.domElement) {
      this.yaw -= e.movementX * 0.002;
      this.pitch -= e.movementY * 0.002;
    } else if (this.drag) {
      this.yaw -= (e.clientX - this.lastMouse[0]) * 0.004;
      this.pitch -= (e.clientY - this.lastMouse[1]) * 0.004;
    }
    this.pitch = T.MathUtils.clamp(this.pitch, -1.48, 1.48);
    this.lastMouse = [e.clientX, e.clientY];
  };
  mousedown = (e: MouseEvent) => {
    this.lastMouse = [e.clientX, e.clientY];
    this.drag = true;
    if (e.button === 0) {
      try {
        const p = this.renderer.domElement.requestPointerLock?.();
        p?.catch(() => {});
      } catch {}
    }
  };
  mouseup = () => {
    this.drag = false;
  };
  resize = () => {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.water?.resize();
  };
  // Used by the route compass and by acceptance tests; movement remains inside the real region.
  travel = (event: CustomEvent<{ x: number; z: number }>) => {
    if (!this.ready || !event.detail) return;
    const limit = this.o.region.extent / 2 - 15,
      x = T.MathUtils.clamp(event.detail.x, -limit, limit),
      z = T.MathUtils.clamp(event.detail.z, -limit, limit);
    this.camera.position.set(
      x,
      this.ground(x, z) + (this.o.region.kind === "ocean" ? 3.4 : 1.7),
      z,
    );
    this.velocity.set(0, 0, 0);
    this.streamer?.update(this.camera);
  };
  async initialize() {
    try {
      const { region: r, quality } = this.o;
      this.o.onProgress("读取真实地形与远景");
      const [terrain, horizon] = await Promise.all([
        loadTerrain(r.id),
        loadTerrain(r.id, true),
      ]);
      if (this.disposed) return;
      this.terrain = terrain;
      this.horizon = horizon;
      this.base = sampleTerrain(terrain, 0, 0);
      this.seaLevel =
        r.kind === "ocean" || r.kind === "coast"
          ? -this.base
          : r.kind === "wetland"
            ? -0.15
            : -10000;
      const material = terrainMaterial(r, quality, this.uniforms),
        local = makeTerrain(
          terrain,
          this.base,
          r,
          material,
          quality === "low" ? 128 : 256,
        ),
        far = makeTerrain(horizon, this.base, r, material, 128, terrain);
      this.scene.add(local, far);
      this.resources.push(local, far);
      const spawn = this.findSpawn();
      this.camera.position.set(
        spawn.x,
        this.ground(spawn.x, spawn.z) + (r.kind === "ocean" ? 3.4 : 1.7),
        spawn.z,
      );
      if (r.kind === "ocean") this.pitch = -0.09;
      if (r.kind === "alpine") this.yaw = -0.8;
      if (r.kind === "coast" || r.kind === "wetland") {
        let best = Infinity;
        for (let i = 0; i < 24; i++) {
          const angle = (i / 24) * Math.PI * 2,
            dx = Math.cos(angle),
            dz = Math.sin(angle);
          for (const distance of [45, 90, 150]) {
            const floor = this.ground(
              spawn.x + dx * distance,
              spawn.z + dz * distance,
            );
            if (floor >= this.seaLevel - 0.35) continue;
            const score = distance + Math.abs(floor - this.seaLevel) * 0.3;
            if (score < best) {
              best = score;
              this.yaw = Math.atan2(-dx, -dz);
              this.pitch = -0.1;
            }
          }
        }
      }
      if (biomeLooks[r.kind].water)
        this.water = new WaterSystem(
          this.scene,
          this.renderer,
          this.camera,
          r,
          quality,
          this.ground,
          this.seaLevel,
        );
      this.o.onProgress("载入生态素材与空间层次");
      this.streamer = new HabitatStreamer(
        this.scene,
        r,
        quality,
        this.repository,
        this.ground,
        this.seaLevel,
      );
      this.warnings = await this.streamer.prepare();
      if (this.disposed) return;
      for (let i = 0; i < 9; i++) this.streamer.update(this.camera);
      this.addParticles();
      await this.addAnimals();
      if (this.disposed) return;
      this.ready = true;
      this.o.onReady();
      this.o.onDiscover(r.representativeSpecies[0]);
      void this.loadEnvironment();
      void this.addFarVegetation();
    } catch (e) {
      if (!this.disposed)
        this.o.onProgress(
          "场景未能加载：" +
            (e instanceof Error ? e.message : String(e)) +
            "。可以返回地球重试。",
        );
    }
  }
  findSpawn() {
    const r = this.o.region;
    let best = { x: 0, z: 18, score: Infinity };
    if (r.kind === "ocean") return { x: -100, z: 18, score: 0 };
    for (let x = -160; x <= 160; x += 16)
      for (let z = -144; z <= 176; z += 16) {
        const y = this.ground(x, z),
          slope =
            Math.hypot(
              this.ground(x + 5, z) - this.ground(x - 5, z),
              this.ground(x, z + 5) - this.ground(x, z - 5),
            ) / 10;
        if (
          (r.kind === "coast" || r.kind === "wetland") &&
          y < this.seaLevel + 0.3
        )
          continue;
        const score = slope * 150 + Math.hypot(x, z - 18) * 0.2;
        if (score < best.score) best = { x, z, score };
      }
    return best;
  }
  async loadEnvironment() {
    try {
      const hdr = await new RGBELoader().loadAsync(
        "/assets/v2/environments/sky.hdr",
      );
      if (this.disposed) {
        hdr.dispose();
        return;
      }
      const generator = new T.PMREMGenerator(this.renderer);
      this.pmrem = generator.fromEquirectangular(hdr);
      this.scene.environment = this.pmrem.texture;
      this.scene.environmentIntensity = 0.35;
      hdr.mapping = T.EquirectangularReflectionMapping;
      this.skyTexture = hdr;
      generator.dispose();
    } catch {
      /* Direct sky, hemisphere and PBR shading remain available. */
    }
  }
  async addFarVegetation() {
    const r = this.o.region,
      ids = biomeLooks[r.kind].trees.filter((a) => a[0] !== "shrub_02");
    if (!ids.length) return;
    const random = seeded(r.id.length * 5371 + 125);
    for (const [id, density] of ids) {
      try {
        const model = await this.repository.get(id, true);
        if (this.disposed) return;
        const groups = new Map<
          string,
          { x: number; z: number; s: number; yaw: number }[]
        >();
        const count = Math.min(
          r.kind === "forest" || r.kind === "rainforest" ? 1800 : 350,
          Math.round(density * 90),
        );
        for (let i = 0; i < count; i++) {
          const x = (random() - 0.5) * r.extent,
            z = (random() - 0.5) * r.extent;
          if (this.ground(x, z) < this.seaLevel + 0.2) continue;
          if (r.kind === "alpine" && this.ground(x, z) > 80) continue;
          const key = `${Math.floor(x / 512)},${Math.floor(z / 512)}`;
          const list = groups.get(key) || [];
          list.push({ x, z, s: 0.7 + random() * 0.5, yaw: random() * 6.28 });
          groups.set(key, list);
        }
        for (const list of groups.values()) {
          const group = new T.Group();
          for (const part of model.parts) {
            const mesh = new T.InstancedMesh(
                part.geometry,
                part.material,
                list.length,
              ),
              o = new T.Object3D();
            list.forEach((p, i) => {
              o.position.set(p.x, this.ground(p.x, p.z), p.z);
              o.rotation.y = p.yaw;
              o.scale.setScalar(p.s);
              o.updateMatrix();
              mesh.setMatrixAt(i, o.matrix);
            });
            mesh.computeBoundingSphere();
            mesh.castShadow = false;
            mesh.receiveShadow = true;
            group.add(mesh);
          }
          this.scene.add(group);
          this.resources.push(group);
        }
      } catch {}
    }
  }
  async addAnimals() {
    const kind = this.o.region.kind,
      spawn = this.camera.position.clone();
    const jobs: AnimalJob[] = [...smallAnimals(kind, this.o.quality)];
    if (kind === "ocean") {
      jobs.push(
        { id: "blue-whale", kind: "whale", count: 2 },
        {
          id: "fish-school",
          kind: "school",
          count: this.o.quality === "low" ? 3 : 7,
        },
        { id: "fish", kind: "fish", count: 18 },
        {
          id: "sea-turtle",
          kind: "turtle",
          count: this.o.quality === "low" ? 1 : 3,
        },
      );
    }
    if (kind === "coast")
      jobs.push({ id: "fish-school", kind: "school", count: 3 });
    if (kind === "rainforest")
      jobs.push({ id: "scarlet-macaw", kind: "bird", count: 3 });
    for (const job of jobs) {
      try {
        const first = await this.repository.actor(job.id);
        if (this.disposed) return;
        for (let i = 0; i < job.count; i++) {
          const actor = i === 0 ? first : await this.repository.actor(job.id);
          if (this.disposed) return;
          this.scene.add(actor.root);
          const angle = i * 2.39,
            range =
              job.kind === "whale"
                ? 145
                : job.kind === "bird"
                  ? 45
                  : 35 + i * 6;
          const anchor = new T.Vector3(
            spawn.x + Math.cos(angle) * range,
            0,
            spawn.z + Math.sin(angle) * range,
          );
          if (job.kind === "turtle") {
            anchor.x = spawn.x + 7 + i * 18;
            anchor.z = spawn.z - 28 - i * 22;
          }
          if (job.kind === "whale") {
            anchor.x = spawn.x - 32 + i * 170;
            anchor.z = spawn.z - 155 - i * 120;
          }
          if (kind === "coast" && job.kind === "school") {
            let found = false;
            for (let k = 0; k < 60; k++) {
              const x = spawn.x - 35 - k * 6,
                z = spawn.z + Math.sin(i * 2.2) * 45;
              if (this.ground(x, z) < this.seaLevel - 2) {
                anchor.x = x;
                anchor.z = z;
                found = true;
                break;
              }
            }
            if (!found) {
              actor.root.visible = false;
              continue;
            }
          }
          anchor.y =
            job.kind === "bird"
              ? this.ground(anchor.x, anchor.z) + 22
              : job.kind === "whale"
                ? this.seaLevel - 13
                : this.ground(anchor.x, anchor.z) + 3;
          if (["insect", "ground", "perched", "amphibian"].includes(job.kind)) {
            this.placeSmallAnimal(anchor, job.kind, i, spawn);
            anchor.y =
              this.ground(anchor.x, anchor.z) +
              (actor.root.userData.groundOffset || 0.08) +
              (job.kind === "perched" ? 0 : job.kind === "insect" ? 0.9 : 0);
            if (job.kind === "insect" && actor.mixer)
              actor.mixer.timeScale = 0.8 + i * 0.07;
          }
          actor.root.position.copy(anchor);
          this.actors.push({
            actor,
            id: job.id,
            kind: job.kind,
            index: i,
            anchor,
          });
        }
      } catch {
        this.warnings.push(job.id);
      }
    }
  }
  placeSmallAnimal(
    anchor: T.Vector3,
    kind: AnimalKind,
    index: number,
    near: T.Vector3,
  ) {
    const random = seeded(
      index * 721 +
        Math.floor(near.x / 96) * 937 +
        Math.floor(near.z / 96) * 113 +
        kind.length * 709,
    );
    if (kind === "amphibian" && this.o.region.kind !== "wetland") {
      const z = near.z - 14 - index * 18;
      anchor.set(55 + Math.sin(z * 0.005) * 28 + (index % 2 ? 3 : -3), 0, z);
      return;
    }
    for (let attempt = 0; attempt < 40; attempt++) {
      const range =
          attempt === 0
            ? (kind === "insect" ? 3.5 : kind === "perched" ? 6 : 8) + index * 4
            : 12 + random() * 65,
        angle = -Math.PI / 2 + (random() - 0.5) * 2.4;
      const x = near.x + Math.cos(angle) * range,
        z = near.z + Math.sin(angle) * range,
        y = this.ground(x, z);
      if (Math.max(Math.abs(x), Math.abs(z)) > this.o.region.extent / 2 - 20)
        continue;
      if (y < this.seaLevel + 0.1) continue;
      if (
        kind === "amphibian" &&
        this.o.region.kind === "wetland" &&
        y > this.seaLevel + 3
      )
        continue;
      if (this.streamer?.collides(x, y + 0.2, z, false)) continue;
      anchor.set(x, y, z);
      return;
    }
    anchor.set(near.x + 4 + index * 1.7, 0, near.z - 12 - index * 2);
  }
  addParticles() {
    const random = seeded(371);
    const n = this.o.quality === "low" ? 500 : 1200;
    const positions = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      positions[i * 3] = (random() - 0.5) * 180;
      positions[i * 3 + 1] = (random() - 0.5) * 70;
      positions[i * 3 + 2] = (random() - 0.5) * 180;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
    this.particles = new T.Points(
      geometry,
      new T.PointsMaterial({
        color: 0xc3ddd2,
        size: 0.065,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
    );
    this.scene.add(this.particles);
    this.resources.push(this.particles);
    const rainGeo = geometry.clone();
    this.rain = new T.Points(
      rainGeo,
      new T.PointsMaterial({
        color: 0xc6d5da,
        size: 0.045,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    this.rain.visible = false;
    this.scene.add(this.rain);
    this.resources.push(this.rain);
  }
  animate = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.animate);
    const raw = Math.max(0.001, (now - this.lastTime) / 1000),
      dt = Math.min(0.05, raw);
    this.lastTime = now;
    this.elapsed += dt;
    this.uniforms.time.value = this.elapsed;
    const r = this.o.region,
      env = this.o.getEnvironment(),
      look = biomeLooks[r.kind],
      hour = (env.hour + (env.cycle ? this.elapsed / 180 : 0)) % 24;
    this.uniforms.wind.value =
      env.weather === "rain" ? 2 : env.weather === "mist" ? 0.6 : 1;
    const depth = Math.max(0, this.seaLevel - this.camera.position.y),
      submerged =
        r.kind === "ocean" ||
        ((r.kind === "coast" || r.kind === "wetland") && depth > 0.08);
    this.uniforms.underwater.value = submerged ? Math.exp(-depth * 0.035) : 0;
    if (this.sky) this.sky.visible = !submerged;
    const sunAngle = ((hour - 6) / 12) * Math.PI,
      day = T.MathUtils.clamp(Math.sin(sunAngle), 0, 1),
      atmosphere =
        env.weather === "rain" ? 0.63 : env.weather === "mist" ? 0.82 : 1;
    this.sun.intensity =
      (submerged ? 2.3 * Math.exp(-depth * 0.021) : look.sun) *
      Math.max(0.025, day) *
      atmosphere;
    this.hemi.intensity =
      look.ambient *
      (0.12 + 0.88 * day) *
      atmosphere *
      (submerged ? Math.exp(-depth * 0.012) : 1);
    this.scene.environmentIntensity = (0.025 + 0.325 * day) * atmosphere;
    const sdir = new T.Vector3(
      Math.cos(sunAngle) * 160,
      Math.max(10, Math.sin(sunAngle) * 220),
      -100,
    );
    this.sun.position.copy(this.camera.position).add(sdir);
    this.sun.target.position.copy(this.camera.position);
    if (this.sky) {
      this.sky.visible = !submerged && !this.skyTexture && day > 0.015;
      this.sky.material.uniforms.sunPosition.value.set(
        Math.cos(sunAngle) * 160,
        Math.sin(sunAngle) * 220,
        -100,
      );
      this.sky.material.uniforms.turbidity.value =
        env.weather === "rain" ? 15 : env.weather === "mist" ? 11 : 6;
    }
    this.sun.color.set(submerged ? 0xadd7dd : day < 0.35 ? 0xf2c494 : 0xfff0d8);
    const fog = this.scene.fog as T.FogExp2;
    fog.color.set(submerged ? "#0c4356" : look.fog);
    if (submerged)
      fog.color.lerp(new T.Color("#031b32"), Math.min(0.85, depth / 150));
    else fog.color.multiplyScalar(0.18 + 0.82 * day);
    fog.density = submerged
      ? 0.008 + Math.min(0.015, depth * 0.00012)
      : look.fogDensity *
        (env.weather === "mist" ? 2.1 : env.weather === "rain" ? 1.7 : 1);
    if (this.skyTexture && !submerged) {
      this.scene.background = this.skyTexture;
      this.scene.backgroundIntensity = (0.018 + 0.982 * day) * atmosphere;
      this.scene.backgroundBlurriness =
        env.weather === "rain" ? 0.16 : env.weather === "mist" ? 0.07 : 0.015;
      this.scene.backgroundRotation.y = this.elapsed * 0.0007;
    } else this.scene.background = fog.color;
    if (this.ready) {
      this.move(dt, submerged);
      this.streamer?.update(this.camera);
      ambient.setEnvironment?.({
        hour,
        weather: env.weather,
        depth,
        position: this.camera.position,
        region: r.id,
      });
      ambient.update(this.camera);
      this.fpsFrames++;
      this.fpsTime += raw;
      if (this.fpsTime > 1.5) {
        this.fps = this.fpsFrames / this.fpsTime;
        this.fpsFrames = 0;
        this.fpsTime = 0;
        if (this.fps < 34) this.slowCount++;
        else this.slowCount = Math.max(0, this.slowCount - 1);
        if (this.slowCount >= 2 && this.budget > 0.58) {
          this.budget = Math.max(0.55, this.budget - 0.15);
          this.streamer?.setBudget(this.budget);
          this.renderer.setPixelRatio(
            Math.max(0.85, Math.min(devicePixelRatio, 1.2) * this.budget),
          );
          this.slowCount = 0;
        }
        const diagnostic = this.diagnostics(depth);
        window.__earthScene = diagnostic;
        this.o.onMetrics(
          `${Math.round(this.fps)} FPS · ${this.distance.toFixed(0)} m · ${r.extent / 1000} km${submerged ? " · 深度 " + depth.toFixed(1) + " m" : ""}${this.budget < 1 ? " · 动态降级" : ""}`,
        );
      }
    }
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.actors.forEach(({ actor, kind, index, anchor }) => {
      if (["insect", "ground", "perched", "amphibian"].includes(kind)) {
        if (
          Math.hypot(
            anchor.x - this.camera.position.x,
            anchor.z - this.camera.position.z,
          ) > 130
        ) {
          this.placeSmallAnimal(anchor, kind, index, this.camera.position);
          anchor.y =
            this.ground(anchor.x, anchor.z) +
            (actor.root.userData.groundOffset || 0.08) +
            (kind === "perched" ? 0 : kind === "insect" ? 0.9 : 0);
        }
        const t = this.elapsed + index * 2.73;
        const active = kind === "ground" && Math.sin(t * 0.18) > 0.4;
        actor.mixer &&
          (actor.mixer.timeScale =
            kind === "ground" ? (active ? 0.6 : 0) : 0.9 + index * 0.035);
        actor.mixer?.update(dt);
        const walkPhase =
          (actor.root.userData.walkPhase ?? index * 0.7) +
          (active ? dt * 0.18 : 0);
        actor.root.userData.walkPhase = walkPhase;
        const x =
          anchor.x +
          (kind === "insect"
            ? Math.sin(t * 0.35) * 1.7
            : kind === "ground"
              ? Math.sin(walkPhase) * 1.1
              : 0);
        const z =
          anchor.z +
          (kind === "insect"
            ? Math.cos(t * 0.23) * 1.4
            : kind === "ground"
              ? Math.cos(walkPhase) * 0.8
              : 0);
        const floor = this.ground(x, z);
        actor.root.position.set(
          x,
          kind === "insect"
            ? floor + 0.8 + Math.sin(t * 0.8) * 0.2
            : floor + (actor.root.userData.groundOffset || 0.08),
          z,
        );
        actor.root.rotation.y =
          kind === "insect"
            ? Math.atan2(Math.cos(t * 0.35), -Math.sin(t * 0.23))
            : kind === "ground"
              ? Math.atan2(
                  Math.cos(walkPhase) * 1.1,
                  -Math.sin(walkPhase) * 0.8,
                )
              : Math.sin(t * 0.12) * 0.12 + index * 1.8;
        actor.root.visible = floor >= this.seaLevel + 0.05;
        return;
      }
      // Recycle a bounded animal pool only beyond underwater visibility. A long
      // dive keeps meeting reef-associated schools without loading all 4 km.
      if (
        (kind === "school" || kind === "fish" || kind === "turtle") &&
        r.kind === "ocean" &&
        Math.hypot(
          anchor.x - this.camera.position.x,
          anchor.z - this.camera.position.z,
        ) > 230
      ) {
        const random = seeded(
          Math.floor(this.camera.position.x / 160) * 397 +
            Math.floor(this.camera.position.z / 160) * 157 +
            index * 719,
        );
        for (let attempt = 0; attempt < 24; attempt++) {
          const x = this.camera.position.x + (random() - 0.5) * 260,
            z = this.camera.position.z + (random() - 0.5) * 260;
          if (Math.max(Math.abs(x), Math.abs(z)) > r.extent / 2 - 30) continue;
          if (
            habitatProfile(x, z, "ocean").reef < 0.25 ||
            this.seaLevel - this.ground(x, z) > 65
          )
            continue;
          anchor.set(x, this.ground(x, z) + (kind === "school" ? 2.8 : 1.6), z);
          break;
        }
      }

      actor.mixer?.update(dt);
      const time = this.elapsed;
      if (kind === "whale") {
        const phase = time * 0.012 + index * 2.8;
        actor.root.position.set(
          anchor.x + Math.sin(phase) * 160,
          Math.min(
            this.seaLevel - 6,
            anchor.y + Math.sin(time * 0.05 + index) * 3,
          ),
          anchor.z + Math.cos(phase) * 90,
        );
        actor.root.rotation.y = phase + Math.PI * 0.5;
      } else if (kind === "turtle") {
        const phase = time * 0.032 + index * 2.1;
        const x = anchor.x + Math.sin(phase) * 16,
          z = anchor.z + Math.cos(phase) * 10;
        actor.root.position.set(
          x,
          Math.min(
            this.seaLevel - 1.5,
            this.ground(x, z) + 2.2 + Math.sin(phase * 0.7) * 0.2,
          ),
          z,
        );
        actor.root.rotation.y = Math.atan2(
          Math.cos(phase) * 16,
          -Math.sin(phase) * 10,
        );
      } else if (kind === "bird") {
        const phase = time * 0.15 + index * 2;
        actor.root.position.set(
          anchor.x + Math.sin(phase) * 35,
          anchor.y + Math.sin(phase) * 4,
          anchor.z + Math.cos(phase) * 35,
        );
        actor.root.rotation.y = phase + Math.PI * 0.5;
      } else {
        const phase = time * (kind === "school" ? 0.05 : 0.12) + index;
        actor.root.position.set(
          anchor.x + Math.sin(phase) * 18,
          Math.max(
            this.ground(
              anchor.x + Math.sin(phase) * 18,
              anchor.z + Math.cos(phase) * 18,
            ) + 0.8,
            anchor.y + Math.sin(phase * 1.7) * 0.6,
          ),
          anchor.z + Math.cos(phase) * 18,
        );
        actor.root.rotation.y = phase + Math.PI * 0.5;
      }
    });
    if (this.particles) {
      this.particles.position.copy(this.camera.position);
      this.particles.rotation.y = this.elapsed * 0.002;
      this.particles.visible = submerged;
    }
    if (this.rain) {
      this.rain.visible = env.weather === "rain" && !submerged;
      this.rain.position.copy(this.camera.position);
      this.rain.position.y -= (this.elapsed * 8) % 25;
    }
    this.water?.update(
      this.elapsed,
      this.skyTexture,
      Math.max(0.03, day) * atmosphere,
      sdir,
    );
    if (this.water) this.water.render();
    else this.renderer.render(this.scene, this.camera);
  };
  move(dt: number, submerged: boolean) {
    const mode = this.o.getMode(),
      r = this.o.region;
    let diving =
      mode === "dive" &&
      (r.kind === "ocean" ||
        this.ground(this.camera.position.x, this.camera.position.z) <
          this.seaLevel - 0.5);
    if (r.kind === "ocean") diving = true;
    const speed = diving ? 3.8 : mode === "cycle" ? 7.5 : 2.5,
      boost =
        this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") ? 1.8 : 1;
    const wish = new T.Vector3(),
      forward = new T.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)),
      right = new T.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) wish.add(forward);
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) wish.sub(forward);
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) wish.add(right);
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) wish.sub(right);
    if (diving) {
      if (this.keys.has("KeyE")) wish.y++;
      if (this.keys.has("KeyQ")) wish.y--;
    }
    if (wish.lengthSq()) wish.normalize().multiplyScalar(speed * boost);
    this.velocity.lerp(wish, 1 - Math.exp(-dt * (diving ? 2.3 : 10)));
    const next = this.camera.position
        .clone()
        .addScaledVector(this.velocity, dt),
      limit = r.extent * 0.5 - 6;
    next.x = T.MathUtils.clamp(next.x, -limit, limit);
    next.z = T.MathUtils.clamp(next.z, -limit, limit);
    const animalBlocked =
      diving &&
      this.actors.some((a) => {
        if (a.kind !== "whale") return false;
        const axis = new T.Vector3(0, 0, 1).applyQuaternion(
            a.actor.root.quaternion,
          ),
          delta = next.clone().sub(a.actor.root.position),
          along = T.MathUtils.clamp(delta.dot(axis), -8, 8),
          closest = a.actor.root.position.clone().addScaledVector(axis, along);
        return next.distanceTo(closest) < 2.9;
      });
    const horizontal = Math.hypot(
        next.x - this.camera.position.x,
        next.z - this.camera.position.z,
      ),
      slopeOk =
        diving ||
        Math.abs(
          this.ground(next.x, next.z) -
            this.ground(this.camera.position.x, this.camera.position.z),
        ) < Math.max(0.35, horizontal * 1.1);
    if (
      slopeOk &&
      !animalBlocked &&
      !this.streamer?.collides(next.x, next.y, next.z, diving)
    ) {
      this.camera.position.x = next.x;
      this.camera.position.z = next.z;
      this.distance += horizontal;
    } else {
      this.velocity.x *= 0.15;
      this.velocity.z *= 0.15;
    }
    if (diving)
      this.camera.position.y = T.MathUtils.clamp(
        next.y,
        this.ground(this.camera.position.x, this.camera.position.z) + 0.7,
        this.seaLevel - 0.15,
      );
    else
      this.camera.position.y = T.MathUtils.lerp(
        this.camera.position.y,
        this.ground(this.camera.position.x, this.camera.position.z) +
          (mode === "cycle" ? 1.95 : 1.7),
        1 - Math.exp(-dt * 20),
      );
    if (r.kind === "coast" || r.kind === "wetland") {
      const h = this.ground(this.camera.position.x, this.camera.position.z);
      if (h < this.seaLevel - 1.1 && mode !== "dive") {
        this.modeBeforeWater = mode;
        this.o.onMode?.("dive");
      } else if (h > this.seaLevel - 0.3 && mode === "dive")
        this.o.onMode?.("walk");
    }
  }
  diagnostics(depth = 0): SceneDiagnostics {
    const p = this.camera.position,
      habitat =
        this.o.region.kind === "forest" || this.o.region.kind === "ocean"
          ? habitatProfile(p.x, p.z, this.o.region.kind, this.ground(p.x, p.z))
              .name
          : this.o.region.microhabitats[
              Math.floor(Math.abs(p.z + p.x * 0.3) / 220) %
                this.o.region.microhabitats.length
            ];
    return {
      id: this.o.region.id,
      position: [p.x, p.y, p.z],
      fps: Math.round(this.fps),
      distance: this.distance,
      extent: this.o.region.extent,
      chunks: this.streamer?.chunks.size || 0,
      instances: this.streamer?.totalInstances || 0,
      triangles:
        this.water?.renderedTriangles ?? this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      budget: this.budget,
      depth,
      microhabitat: habitat,
      loading: !this.ready,
      actors: this.actors.length,
      animatedActors: this.actors.filter((a) => a.actor.mixer).length,
      warnings: [...this.warnings],
      composition: this.streamer?.composition() || {},
      water: this.water?.diagnostics(),
      animalTypes: Object.fromEntries(
        [...new Set(this.actors.map((a) => a.id))].map((id) => [
          id,
          this.actors.filter((a) => a.id === id).length,
        ]),
      ),
    };
  }
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.blur();
    window.removeEventListener("keydown", this.keydown);
    window.removeEventListener("keyup", this.keyup);
    window.removeEventListener("blur", this.blur);
    window.removeEventListener("mousemove", this.mousemove);
    window.removeEventListener("mouseup", this.mouseup);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("earth:travel", this.travel as EventListener);
    this.renderer.domElement.removeEventListener("mousedown", this.mousedown);
    if (document.pointerLockElement === this.renderer.domElement)
      document.exitPointerLock();
    this.actors.forEach((a) => a.actor.mixer?.stopAllAction());
    this.water?.dispose();
    this.streamer?.dispose();
    this.scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose();
    });
    disposeObjects([this.scene, ...this.resources]);
    this.repository.dispose();
    this.skyTexture?.dispose();
    this.sun.shadow.dispose();
    this.pmrem?.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    const after = { ...this.diagnostics(), disposed: true };
    window.__earthSceneHistory = (window.__earthSceneHistory || [])
      .concat(after)
      .slice(-16);
    window.__earthScene = undefined;
    this.scene.clear();
    this.resources = [];
    this.actors = [];
  }
}

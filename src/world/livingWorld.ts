import * as T from "three";
import type { Region } from "../data";
import type { Quality } from "../Explore";
import { forestTrailDistance, habitatProfile } from "./ecology";
import { seeded } from "./streaming";

function buildTuftGeometry(isOcean: boolean): T.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const blades = isOcean ? 5 : 7;
  const segs = 4;
  let vOffset = 0;

  for (let b = 0; b < blades; b++) {
    const angle = (b / blades) * Math.PI * 2 + (b % 3) * 0.41;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const spread = (isOcean ? 0.12 : 0.14) * (0.45 + (b % 3) * 0.35);
    const baseW = isOcean ? 0.022 : 0.017;
    const height = (isOcean ? 0.56 : 0.32) * (0.62 + ((b * 37) % 10) * 0.065);
    const lean = (isOcean ? 0.22 : 0.2) * (0.65 + (b % 3) * 0.3);

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const w = baseW * (1 - t * 0.92);
      const y = t * height - t * t * t * (height * 0.18);
      const bend = t * t * lean;
      const cx = ca * (spread + bend);
      const cz = sa * (spread + bend);
      const px = -sa * w;
      const pz = ca * w;

      positions.push(cx - px, y, cz - pz);
      positions.push(cx + px, y, cz + pz);

      const nx = ca * 0.35;
      const ny = 0.85;
      const nz = sa * 0.35;
      const len = Math.hypot(nx, ny, nz);
      normals.push(nx / len, ny / len, nz / len);
      normals.push(nx / len, ny / len, nz / len);

      uvs.push(0, t, 1, t);
    }
    for (let s = 0; s < segs; s++) {
      const r0 = vOffset + s * 2;
      const r1 = r0 + 2;
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
    }
    vOffset += (segs + 1) * 2;
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export class LivingGroundCover {
  mesh: T.InstancedMesh;
  material: T.ShaderMaterial;
  geometry: T.BufferGeometry;
  count: number;
  radius: number;
  lastCenter = new T.Vector2(1e9, 1e9);
  private colorAttr: T.InstancedBufferAttribute;
  private dummy = new T.Object3D();

  constructor(
    private scene: T.Scene,
    private region: Region,
    quality: Quality,
    private ground: (x: number, z: number) => number,
    private seaLevel: number,
  ) {
    const isOcean = region.kind === "ocean";
    this.count = isOcean
      ? quality === "low"
        ? 1800
        : quality === "high"
          ? 5200
          : 3400
      : quality === "low"
        ? 2600
        : quality === "high"
          ? 8500
          : 5500;
    this.radius = isOcean ? 42 : 46;
    this.geometry = buildTuftGeometry(isOcean);
    this.colorAttr = new T.InstancedBufferAttribute(
      new Float32Array(this.count * 3),
      3,
    );
    this.geometry.setAttribute("aTint", this.colorAttr);

    this.material = new T.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWind: { value: 1 },
        uPlayerPos: { value: new T.Vector3() },
        uSunDir: { value: new T.Vector3(0.4, 0.8, -0.3) },
        uFogColor: { value: new T.Color(isOcean ? "#0e4c5c" : "#b2c0ae") },
        uFogDensity: { value: isOcean ? 0.012 : 0.0035 },
        uRadius: { value: this.radius },
        uDaylight: { value: 1 },
        uIsOcean: { value: isOcean ? 1 : 0 },
      },
      vertexShader: `
        attribute vec3 aTint;
        uniform float uTime;
        uniform float uWind;
        uniform vec3 uPlayerPos;
        uniform float uRadius;
        uniform float uIsOcean;
        varying vec2 vUv;
        varying vec3 vTint;
        varying vec3 vWorldPos;
        varying float vEdgeFade;
        varying float vFogDepth;
        void main() {
          vUv = uv;
          vTint = aTint;
          vec3 pos = position;
          vec4 worldBase = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float h = uv.y;
          float wave = sin(uTime * (uIsOcean > 0.5 ? 1.45 : 2.15) + worldBase.x * 0.28 + worldBase.z * 0.22);
          float gust = 0.7 + 0.3 * sin(uTime * 0.45 + worldBase.x * 0.06 - worldBase.z * 0.05);
          float swayAmp = (uIsOcean > 0.5 ? 0.16 : 0.11) * uWind * gust;
          pos.x += wave * h * h * swayAmp;
          pos.z += cos(uTime * 1.35 + worldBase.z * 0.25) * h * h * swayAmp * 0.65;

          vec4 worldPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vec2 toBlade = worldPos.xz - uPlayerPos.xz;
          float pDist = length(toBlade);
          float bend = (1.0 - smoothstep(0.2, 1.9, pDist)) * h * h;
          if (bend > 0.001) {
            vec2 dir = toBlade / max(pDist, 0.001);
            worldPos.xz += dir * bend * (uIsOcean > 0.5 ? 0.45 : 0.55);
            worldPos.y -= bend * 0.18;
          }

          float camDist = length(worldBase.xz - uPlayerPos.xz);
          vEdgeFade = 1.0 - smoothstep(uRadius * 0.68, uRadius * 0.98, camDist);
          vWorldPos = worldPos.xyz;
          vec4 mvPos = viewMatrix * worldPos;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uDaylight;
        uniform float uIsOcean;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vTint;
        varying vec3 vWorldPos;
        varying float vEdgeFade;
        varying float vFogDepth;
        void main() {
          if (vEdgeFade < 0.04) discard;
          float h = vUv.y;
          vec3 rootCol = uIsOcean > 0.5 ? vec3(0.05, 0.18, 0.15) : vec3(0.11, 0.16, 0.07);
          vec3 tipCol = vTint;
          vec3 col = mix(rootCol, tipCol, smoothstep(0.0, 0.92, h));
          float ao = mix(0.42, 1.08, smoothstep(0.0, 0.85, h));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 sunDir = normalize(uSunDir);
          float sss = pow(clamp(dot(viewDir, -sunDir), 0.0, 1.0), 2.8) * h;
          float lit = (0.38 + 0.62 * max(0.0, sunDir.y)) * uDaylight;
          col *= ao * max(0.12, lit);
          col += (uIsOcean > 0.5 ? vec3(0.08, 0.24, 0.19) : vec3(0.28, 0.36, 0.10)) * sss * uDaylight * 0.55;
          if (uIsOcean > 0.5) {
            float shimmer = 0.5 + 0.5 * sin(vWorldPos.x * 1.4 + uTime * 1.6) * cos(vWorldPos.z * 1.3 - uTime * 1.3);
            col += vec3(0.03, 0.09, 0.08) * shimmer * h * uDaylight;
          }
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, vEdgeFade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: T.DoubleSide,
      transparent: false,
      depthWrite: true,
    });

    this.mesh = new T.InstancedMesh(this.geometry, this.material, this.count);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.scene.add(this.mesh);
  }

  private populate(cx: number, cz: number) {
    const isOcean = this.region.kind === "ocean";
    const cell = 6;
    const gx = Math.round(cx / cell) * cell;
    const gz = Math.round(cz / cell) * cell;
    const step = (this.radius * 2) / Math.sqrt(this.count);
    const cols = Math.ceil((this.radius * 2) / step);
    let idx = 0;

    for (let ix = 0; ix < cols && idx < this.count; ix++) {
      for (let iz = 0; iz < cols && idx < this.count; iz++) {
        const wxBase = gx - this.radius + ix * step;
        const wzBase = gz - this.radius + iz * step;
        const hSeed =
          Math.imul(Math.floor(wxBase * 1.7) + 19381, 73856093) ^
          Math.imul(Math.floor(wzBase * 1.7) + 41233, 19349663);
        const rnd = seeded(hSeed);
        const x = wxBase + (rnd() - 0.5) * step * 1.35;
        const z = wzBase + (rnd() - 0.5) * step * 1.35;
        const dist = Math.hypot(x - gx, z - gz);
        if (dist > this.radius) continue;

        const y = this.ground(x, z);
        const clump =
          (Math.sin(x * 0.17 + Math.cos(z * 0.13) * 1.4) *
            Math.cos(z * 0.15 - Math.sin(x * 0.11)) +
            1) *
          0.5;
        if (isOcean) {
          const depth = this.seaLevel - y;
          if (depth < 2 || depth > 55) continue;
          const h = habitatProfile(x, z, "ocean", y, 0);
          if (clump < 0.44 || (h.reef < 0.08 && rnd() > 0.25)) continue;
        } else {
          if (y < this.seaLevel + 0.15) continue;
          const trail = forestTrailDistance(x, z);
          if (trail < 1.85) continue;
          const stream = Math.abs(x - (55 + Math.sin(z * 0.005) * 28));
          if (stream < 2.2) continue;
          if (clump < 0.36 && rnd() > 0.25) continue;
        }

        const scale = isOcean
          ? (0.45 + rnd() * 0.85) * (0.7 + clump * 0.5)
          : (0.55 + rnd() * 0.95) * (0.75 + clump * 0.45);
        this.dummy.position.set(x, y - 0.03, z);
        this.dummy.rotation.set(
          (rnd() - 0.5) * 0.18,
          rnd() * Math.PI * 2,
          (rnd() - 0.5) * 0.18,
        );
        this.dummy.scale.set(scale, scale * (0.7 + rnd() * 0.55), scale);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(idx, this.dummy.matrix);

        const hueShift = rnd();
        if (isOcean) {
          // Natural olive-teal benthic seagrass tones
          this.colorAttr.setXYZ(
            idx,
            0.12 + hueShift * 0.08,
            0.31 + hueShift * 0.12,
            0.22 + (1 - hueShift) * 0.09,
          );
        } else {
          // Natural woodland moss, olive, and dry-tip forest floor palette
          this.colorAttr.setXYZ(
            idx,
            0.2 + hueShift * 0.15,
            0.31 + hueShift * 0.13,
            0.11 + hueShift * 0.06,
          );
        }
        idx++;
      }
    }
    this.mesh.count = idx;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.lastCenter.set(gx, gz);
  }

  update(
    time: number,
    wind: number,
    playerPos: T.Vector3,
    sunDir: T.Vector3,
    fogColor: T.Color,
    fogDensity: number,
    daylight: number,
  ) {
    if (
      Math.hypot(playerPos.x - this.lastCenter.x, playerPos.z - this.lastCenter.y) >
      6
    ) {
      this.populate(playerPos.x, playerPos.z);
    }
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uWind.value = wind;
    this.material.uniforms.uPlayerPos.value.copy(playerPos);
    this.material.uniforms.uSunDir.value.copy(sunDir).normalize();
    this.material.uniforms.uFogColor.value.copy(fogColor);
    this.material.uniforms.uFogDensity.value = fogDensity;
    this.material.uniforms.uDaylight.value = daylight;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}

type Boid = {
  pos: T.Vector3;
  vel: T.Vector3;
  school: number;
  speed: number;
  scale: number;
  phase: number;
};

function buildBoidGeometry(isFish: boolean): T.BufferGeometry {
  if (isFish) {
    // Sleek reef fish: nose (+z), dorsal/ventral fins, forked tail (-z)
    const p = new Float32Array([
      0, 0, 0.24,
      0.045, 0.055, 0.04,
      -0.045, 0.055, 0.04,
      0.045, -0.055, 0.04,
      -0.045, -0.055, 0.04,
      0, 0.095, -0.02,
      0, 0, -0.14,
      0, 0.085, -0.26,
      0, -0.085, -0.26,
    ]);
    const idx = [
      0, 1, 2, 0, 2, 4, 0, 4, 3, 0, 3, 1,
      1, 6, 2, 2, 6, 4, 4, 6, 3, 3, 6, 1,
      1, 5, 6, 2, 6, 5,
      6, 7, 8,
    ];
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(p, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  // Forest songbird / swift silhouette with wings along X axis for vertex flapping
  const p = new Float32Array([
    0, 0, 0.22,
    0, 0.03, -0.02,
    0, 0, -0.22,
    -0.28, 0.01, -0.03,
    -0.12, 0.02, 0.05,
    0.28, 0.01, -0.03,
    0.12, 0.02, 0.05,
  ]);
  const idx = [
    0, 4, 1, 4, 3, 1, 3, 2, 1,
    0, 1, 6, 6, 1, 5, 5, 1, 2,
  ];
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(p, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export class AmbientFlockSystem {
  mesh: T.InstancedMesh;
  geometry: T.BufferGeometry;
  material: T.ShaderMaterial;
  boids: Boid[] = [];
  anchors: T.Vector3[] = [];
  isFish: boolean;
  private dummy = new T.Object3D();
  private up = new T.Vector3(0, 1, 0);
  private lookTarget = new T.Vector3();

  constructor(
    private scene: T.Scene,
    private region: Region,
    quality: Quality,
    private ground: (x: number, z: number) => number,
    private seaLevel: number,
    spawn: T.Vector3,
  ) {
    this.isFish = region.kind === "ocean";
    const count = this.isFish
      ? quality === "low"
        ? 110
        : quality === "high"
          ? 240
          : 170
      : quality === "low"
        ? 16
        : 30;
    const schools = this.isFish ? 4 : 3;
    const rnd = seeded(this.isFish ? 8421 : 3197);

    for (let s = 0; s < schools; s++) {
      const a = (s / schools) * Math.PI * 2 + 0.4;
      const r = this.isFish ? 16 + s * 10 : 28 + s * 14;
      const ax = spawn.x + Math.cos(a) * r;
      const az = spawn.z + Math.sin(a) * r;
      const ay = this.isFish
        ? Math.min(this.seaLevel - 2.5, this.ground(ax, az) + 2.4 + s * 0.7)
        : this.ground(ax, az) + 17 + s * 4;
      this.anchors.push(new T.Vector3(ax, ay, az));
    }

    this.geometry = buildBoidGeometry(this.isFish);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);

    const reefPalette = [
      [0.98, 0.56, 0.18], // orange anthias
      [0.24, 0.78, 0.96], // blue chromis
      [0.95, 0.84, 0.24], // yellow tang
      [0.86, 0.92, 0.95], // silver fusilier
    ];
    const birdPalette = [
      [0.24, 0.26, 0.29],
      [0.36, 0.31, 0.25],
      [0.19, 0.23, 0.27],
    ];

    for (let i = 0; i < count; i++) {
      const school = i % schools;
      const anchor = this.anchors[school];
      const pos = anchor
        .clone()
        .add(
          new T.Vector3(
            (rnd() - 0.5) * (this.isFish ? 9 : 18),
            (rnd() - 0.5) * (this.isFish ? 2.5 : 5),
            (rnd() - 0.5) * (this.isFish ? 9 : 18),
          ),
        );
      const ang = rnd() * Math.PI * 2;
      const speed = this.isFish ? 2.2 + rnd() * 1.4 : 6.2 + rnd() * 2.2;
      this.boids.push({
        pos,
        vel: new T.Vector3(Math.cos(ang) * speed, 0, Math.sin(ang) * speed),
        school,
        speed,
        scale: this.isFish ? 0.65 + rnd() * 0.7 : 0.85 + rnd() * 0.45,
        phase: rnd() * 6.283,
      });
      const pal = this.isFish
        ? reefPalette[school % reefPalette.length]
        : birdPalette[school % birdPalette.length];
      colors[i * 3] = pal[0] * (0.85 + rnd() * 0.25);
      colors[i * 3 + 1] = pal[1] * (0.85 + rnd() * 0.25);
      colors[i * 3 + 2] = pal[2] * (0.85 + rnd() * 0.25);
      phases[i] = rnd() * 6.283;
    }

    this.geometry.setAttribute(
      "aColor",
      new T.InstancedBufferAttribute(colors, 3),
    );
    this.geometry.setAttribute(
      "aPhase",
      new T.InstancedBufferAttribute(phases, 1),
    );

    this.material = new T.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIsFish: { value: this.isFish ? 1 : 0 },
        uFogColor: {
          value: new T.Color(this.isFish ? "#0e4c5c" : "#b2c0ae"),
        },
        uFogDensity: { value: this.isFish ? 0.012 : 0.0035 },
        uDaylight: { value: 1 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aPhase;
        uniform float uTime;
        uniform float uIsFish;
        varying vec3 vColor;
        varying vec3 vNormal;
        varying float vFogDepth;
        void main() {
          vColor = aColor;
          vec3 p = position;
          if (uIsFish > 0.5) {
            float tail = smoothstep(0.05, -0.26, p.z);
            p.x += sin(uTime * 11.0 + aPhase) * 0.075 * tail;
          } else {
            float wing = abs(p.x);
            float flap = sin(uTime * 8.5 + aPhase);
            p.y += flap * wing * 0.55;
          }
          vec4 worldPos = modelMatrix * instanceMatrix * vec4(p, 1.0);
          vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vec4 mvPos = viewMatrix * worldPos;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uDaylight;
        varying vec3 vColor;
        varying vec3 vNormal;
        varying float vFogDepth;
        void main() {
          float ndl = 0.52 + 0.48 * max(0.0, vNormal.y * 0.8 + 0.2);
          vec3 col = vColor * ndl * max(0.18, uDaylight);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: T.DoubleSide,
    });

    this.mesh = new T.InstancedMesh(this.geometry, this.material, count);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  getNearestToRay(origin: T.Vector3, dir: T.Vector3, maxDist: number) {
    let bestDist = maxDist;
    let bestPos: T.Vector3 | null = null;
    for (const anchor of this.anchors) {
      const to = anchor.clone().sub(origin);
      const along = to.dot(dir);
      if (along < 2 || along > bestDist) continue;
      const perp = to.addScaledVector(dir, -along).length();
      if (perp < (this.isFish ? 5.5 : 8.5)) {
        bestDist = along;
        bestPos = anchor.clone();
      }
    }
    return bestPos ? { distance: bestDist, position: bestPos } : null;
  }

  update(
    dt: number,
    time: number,
    playerPos: T.Vector3,
    fogColor: T.Color,
    fogDensity: number,
    daylight: number,
  ) {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uFogColor.value.copy(fogColor);
    this.material.uniforms.uFogDensity.value = fogDensity;
    this.material.uniforms.uDaylight.value = daylight;

    // Relocate distant school anchors so the player always encounters life
    const maxRange = this.isFish ? 78 : 95;
    for (let s = 0; s < this.anchors.length; s++) {
      const a = this.anchors[s];
      if (Math.hypot(a.x - playerPos.x, a.z - playerPos.z) > maxRange) {
        const ang = time * 0.23 + s * 2.1;
        const dist = this.isFish ? 22 + s * 6 : 30 + s * 10;
        const nx = playerPos.x + Math.cos(ang) * dist;
        const nz = playerPos.z + Math.sin(ang) * dist;
        const ny = this.isFish
          ? Math.min(this.seaLevel - 2.2, this.ground(nx, nz) + 2.5)
          : this.ground(nx, nz) + 18 + s * 4;
        a.set(nx, ny, nz);
      }
    }

    const steer = new T.Vector3();
    const diff = new T.Vector3();
    const n = this.boids.length;

    for (let i = 0; i < n; i++) {
      const b = this.boids[i];
      const anchor = this.anchors[b.school];
      // Orbiting target around school anchor
      const orbitAng = time * (this.isFish ? 0.32 : 0.42) + b.school * 1.9;
      const orbitR = this.isFish ? 7.5 : 22;
      const targetX = anchor.x + Math.cos(orbitAng) * orbitR;
      const targetZ = anchor.z + Math.sin(orbitAng) * orbitR;
      const targetY =
        anchor.y + Math.sin(time * 0.7 + b.phase) * (this.isFish ? 1.1 : 2.6);

      steer.set(targetX - b.pos.x, targetY - b.pos.y, targetZ - b.pos.z);
      steer.multiplyScalar(this.isFish ? 0.85 : 0.65);

      // Lightweight neighbor separation + alignment (sample stride keeps O(N) fast)
      for (let k = 1; k <= 6; k++) {
        const other = this.boids[(i + k * 7) % n];
        if (other.school !== b.school) continue;
        diff.subVectors(b.pos, other.pos);
        const d2 = diff.lengthSq();
        if (d2 > 0.0001 && d2 < (this.isFish ? 2.4 : 16)) {
          steer.addScaledVector(diff, (this.isFish ? 2.2 : 1.4) / d2);
        } else if (d2 < (this.isFish ? 25 : 90)) {
          steer.addScaledVector(other.vel, 0.08);
        }
      }

      // Reactive diver/player avoidance
      diff.subVectors(b.pos, playerPos);
      const pDist = diff.length();
      const fleeRadius = this.isFish ? 7.5 : 10;
      if (pDist < fleeRadius && pDist > 0.01) {
        const urgency = (1 - pDist / fleeRadius) * (this.isFish ? 18 : 10);
        steer.addScaledVector(diff.divideScalar(pDist), urgency);
      }

      b.vel.addScaledVector(steer, dt);
      const curSpd = b.vel.length();
      const targetSpd = pDist < fleeRadius ? b.speed * 1.75 : b.speed;
      if (curSpd > 0.001) {
        b.vel.multiplyScalar(
          T.MathUtils.lerp(curSpd, targetSpd, Math.min(1, dt * 4)) / curSpd,
        );
      }
      b.pos.addScaledVector(b.vel, dt);

      // Terrain / sea-surface bounds
      const floor = this.ground(b.pos.x, b.pos.z);
      if (this.isFish) {
        const minY = floor + 0.65;
        const maxY = this.seaLevel - 1.0;
        if (b.pos.y < minY) {
          b.pos.y = minY;
          b.vel.y = Math.abs(b.vel.y) + 0.4;
        } else if (b.pos.y > maxY) {
          b.pos.y = maxY;
          b.vel.y = -Math.abs(b.vel.y) - 0.4;
        }
      } else {
        const minY = floor + 11;
        if (b.pos.y < minY) {
          b.pos.y = minY;
          b.vel.y = Math.abs(b.vel.y) + 0.5;
        }
      }

      this.dummy.position.copy(b.pos);
      this.lookTarget.copy(b.pos).add(b.vel);
      this.dummy.up.copy(this.up);
      this.dummy.lookAt(this.lookTarget);
      this.dummy.scale.setScalar(b.scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}

export class UnderwaterGodRays {
  group = new T.Group();
  geometry: T.PlaneGeometry;
  material: T.ShaderMaterial;
  rays: { mesh: T.Mesh; offset: T.Vector3; phase: number }[] = [];

  constructor(private scene: T.Scene, quality: Quality) {
    const count = quality === "low" ? 6 : quality === "high" ? 14 : 10;
    this.geometry = new T.PlaneGeometry(1, 1);
    this.material = new T.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float horiz = sin(vUv.x * 3.14159265);
          horiz = pow(max(0.0, horiz), 2.4);
          float vert = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
          float shimmer = 0.65 + 0.35 * sin(vUv.x * 9.0 + uTime * 0.9) * cos(vUv.y * 4.0 - uTime * 0.6);
          float alpha = horiz * vert * shimmer * 0.15 * uIntensity;
          vec3 col = vec3(0.46, 0.88, 0.86);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    });

    const rnd = seeded(9021);
    for (let i = 0; i < count; i++) {
      const mesh = new T.Mesh(this.geometry, this.material);
      const w = 4.5 + rnd() * 6.5;
      const h = 28 + rnd() * 22;
      mesh.scale.set(w, h, 1);
      mesh.rotation.z = -0.18 + (rnd() - 0.5) * 0.08;
      mesh.rotation.y = rnd() * Math.PI;
      const offset = new T.Vector3(
        (rnd() - 0.5) * 62,
        0,
        (rnd() - 0.5) * 62,
      );
      this.group.add(mesh);
      this.rays.push({ mesh, offset, phase: rnd() * 6.28 });
    }
    this.scene.add(this.group);
  }

  update(time: number, cameraPos: T.Vector3, seaLevel: number, daylight: number) {
    const depth = Math.max(0, seaLevel - cameraPos.y);
    const atten = Math.exp(-depth * 0.04) * Math.max(0.05, daylight);
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uIntensity.value = atten;
    this.group.visible = depth > 0.25 && atten > 0.04;
    for (const r of this.rays) {
      r.mesh.position.set(
        cameraPos.x + r.offset.x + Math.sin(time * 0.14 + r.phase) * 3.5,
        seaLevel - r.mesh.scale.y * 0.42,
        cameraPos.z + r.offset.z + Math.cos(time * 0.11 + r.phase) * 3.5,
      );
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.geometry.dispose();
    this.material.dispose();
  }
}

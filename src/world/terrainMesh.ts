import * as T from "three";
import { sampleTerrain, type TerrainData } from "../terrain";
import type { Region } from "../data";
import type { Quality } from "../Explore";
import { biomeLooks, pathX } from "./biomes";
import { forestTrail, forestTrailDistance } from "./ecology";
import { animateMaterial, type NatureUniforms } from "./assets";
export const textureSets: Record<string, string> = {
  ground: "/assets/environments/ground",
  sand: "/assets/environments/sand",
  grass: "/assets/v2/textures/withered_grass",
  mud: "/assets/v2/textures/brown_mud_03",
  desert: "/assets/v2/textures/coast_sand_03",
  rock: "/assets/v2/textures/rocky_terrain_02",
  meadow: "/assets/v2/textures/grass_ground",
  snow: "/assets/v2/textures/snow_03",
};
export function terrainMaterial(
  region: Region,
  quality: Quality,
  uniforms: NatureUniforms,
) {
  const look = biomeLooks[region.kind],
    loader = new T.TextureLoader(),
    prefix = textureSets[look.ground],
    map = loader.load(prefix + "-color.jpg"),
    normal = loader.load(prefix + "-normal.jpg"),
    arm = loader.load(prefix + "-arm.jpg");
  map.colorSpace = T.SRGBColorSpace;
  [map, normal, arm].forEach((t) => {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = quality === "high" ? 8 : 4;
  });
  const material = new T.MeshStandardMaterial({
    map,
    normalMap: normal,
    aoMap: arm,
    roughnessMap: arm,
    metalness: 0,
    roughness: 1,
    vertexColors: true,
    normalScale: new T.Vector2(0.5, 0.5),
    aoMapIntensity: 0.65,
  });
  animateMaterial(material, uniforms, false, region.kind === "ocean");
  if (region.kind === "forest" || region.kind === "ocean") {
    const detail = loader.load(
      textureSets[region.kind === "forest" ? "meadow" : "rock"] + "-color.jpg",
    );
    detail.colorSpace = T.SRGBColorSpace;
    detail.wrapS = detail.wrapT = T.RepeatWrapping;
    detail.anisotropy = 4;
    const soil =
      region.kind === "forest"
        ? loader.load(textureSets.mud + "-color.jpg")
        : null;
    if (soil) {
      soil.colorSpace = T.SRGBColorSpace;
      soil.wrapS = soil.wrapT = T.RepeatWrapping;
      soil.anisotropy = 4;
    }
    material.userData.extraTextures = [detail, ...(soil ? [soil] : [])];
    const before = material.onBeforeCompile;
    material.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);
      shader.uniforms.habitatTexture = { value: detail };
      if (soil) shader.uniforms.forestSoil = { value: soil };
      const trackShader = soil
        ? "uniform sampler2D forestSoil;\nfloat forestTrack(vec2 p){float d=abs(p.x-(sin(p.y*.004)*35.+sin(p.y*.011)*8.));" +
          forestTrail
            .slice(1)
            .map((b, i) => {
              const a = forestTrail[i];
              return `{vec2 a=vec2(${a[0].toFixed(4)},${a[1].toFixed(4)}),b=vec2(${b[0].toFixed(4)},${b[1].toFixed(4)});vec2 v=b-a;float t=clamp(dot(p-a,v)/dot(v,v),0.,1.);d=min(d,length(p-a-v*t));}`;
            })
            .join("") +
          "return d;}\n"
        : "";
      shader.fragmentShader =
        "uniform sampler2D habitatTexture;\n" +
        trackShader +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
      vec2 habitatUV=vNatureWorld.xz;
      float habitatBlend=${region.kind === "forest" ? `(sin(habitatUV.x*.023+sin(habitatUV.y*.011))*cos(habitatUV.y*.019)+1.)*.08 + (1.-smoothstep(80.,150.,length(habitatUV-vec2(350.,-80.))))*.6` : `(sin(habitatUV.x*.095+sin(habitatUV.y*.031)*1.8)*cos(habitatUV.y*.083)+1.)*.3`};
      ${region.kind === "forest" ? "float trailDistance=forestTrack(habitatUV);habitatBlend*=smoothstep(1.2,3.5,trailDistance);" : ""}
      diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(habitatTexture,vMapUv*.84).rgb,habitatBlend);
      ${region.kind === "forest" ? "float trackMix=(1.-smoothstep(1.05,2.4+sin(habitatUV.y*.3)*.2,trailDistance))*.72;diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(forestSoil,vMapUv*.8).rgb*.82,trackMix);" : ""}
      `,
      );
    };
    material.customProgramCacheKey = () =>
      "nature-terrain-polish-" + region.kind;
  }
  return material;
}
export function makeTerrain(
  data: TerrainData,
  base: number,
  region: Region,
  material: T.Material,
  segments: number,
  local?: TerrainData,
) {
  const geo = new T.PlaneGeometry(data.size, data.size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position,
    uv = geo.attributes.uv,
    colors = new Float32Array(pos.count * 3),
    look = biomeLooks[region.kind],
    color = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    let absolute = sampleTerrain(data, x, z);
    if (local) {
      const distance = Math.max(Math.abs(x), Math.abs(z)),
        edge = local.size / 2;
      if (distance < edge + 600) {
        const lx = T.MathUtils.clamp(x, -edge, edge),
          lz = T.MathUtils.clamp(z, -edge, edge),
          w = T.MathUtils.smoothstep(distance, edge, edge + 600);
        absolute = T.MathUtils.lerp(sampleTerrain(local, lx, lz), absolute, w);
      }
    }
    pos.setY(i, absolute - base);
    uv.setXY(i, x / 4, z / 4);
    color.set(look.groundColor);
    const slope =
      Math.hypot(
        sampleTerrain(data, x + 12, z) - sampleTerrain(data, x - 12, z),
        sampleTerrain(data, x, z + 12) - sampleTerrain(data, x, z - 12),
      ) / 24;
    const path =
      region.kind === "forest"
        ? forestTrailDistance(x, z)
        : Math.abs(x - pathX(z, region.kind));
    if (region.kind === "alpine") {
      const snow = T.MathUtils.smoothstep(absolute, 2600, 2980);
      color.lerp(new T.Color("#eef1ef"), snow);
      if (absolute < 2350 && slope < 0.48)
        color.lerp(new T.Color("#748a60"), 0.4);
    }
    if (region.kind === "forest" || region.kind === "rainforest") {
      color.multiplyScalar(path < 2.6 ? 1.04 : 0.92);
    }
    if (region.kind === "savanna" && slope < 0.25)
      color.lerp(new T.Color("#a3a775"), 0.2);
    colors.set([color.r, color.g, color.b], i * 3);
  }
  if (local) {
    const old = geo.index!,
      indices: number[] = [];
    for (let i = 0; i < old.count; i += 3) {
      const a = old.getX(i),
        b = old.getX(i + 1),
        c = old.getX(i + 2),
        cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3,
        cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      if (
        Math.abs(cx) < local.size / 2 - 200 &&
        Math.abs(cz) < local.size / 2 - 200
      )
        continue;
      indices.push(a, b, c);
    }
    geo.setIndex(indices);
  }
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}
export function streamSurface(
  region: Region,
  ground: (x: number, z: number) => number,
) {
  const width = region.kind === "rainforest" ? 13 : 3.4,
    length = region.extent,
    segments = 512,
    g = new T.PlaneGeometry(width, length, 1, segments);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      x = p.getX(i) + 55 + Math.sin(z * 0.005) * 28;
    p.setX(i, x);
    p.setY(i, ground(x, z) + 0.06);
  }
  g.computeVertexNormals();
  const m = new T.MeshPhysicalMaterial({
    color: region.kind === "rainforest" ? 0x617f6e : 0x94b0ab,
    metalness: 0.08,
    roughness: 0.19,
    transparent: true,
    opacity: 0.73,
    clearcoat: 0.8,
  });
  return new T.Mesh(g, m);
}
export function waterSurface(size: number, height: number) {
  const g = new T.PlaneGeometry(size, size, 80, 80);
  g.rotateX(-Math.PI / 2);
  const m = new T.MeshPhysicalMaterial({
    color: 0x739fa1,
    metalness: 0.12,
    roughness: 0.16,
    transparent: true,
    opacity: 0.55,
    side: T.DoubleSide,
    clearcoat: 1,
    envMapIntensity: 1.2,
  });
  const mesh = new T.Mesh(g, m);
  mesh.position.y = height;
  mesh.receiveShadow = true;
  return mesh;
}

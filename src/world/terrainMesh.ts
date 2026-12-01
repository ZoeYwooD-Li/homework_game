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
    const rock =
      region.kind === "forest"
        ? loader.load(textureSets.rock + "-color.jpg")
        : null;
    if (rock) {
      rock.colorSpace = T.SRGBColorSpace;
      rock.wrapS = rock.wrapT = T.RepeatWrapping;
      rock.anisotropy = 4;
    }
    material.userData.extraTextures = [
      detail,
      ...(soil ? [soil] : []),
      ...(rock ? [rock] : []),
    ];
    const before = material.onBeforeCompile;
    material.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);
      shader.uniforms.habitatTexture = { value: detail };
      if (soil) shader.uniforms.forestSoil = { value: soil };
      if (rock) shader.uniforms.slopeRock = { value: rock };
      const trackShader = soil
        ? "uniform sampler2D forestSoil;\nuniform sampler2D slopeRock;\nfloat forestTrack(vec2 p){float d=abs(p.x-(sin(p.y*.004)*35.+sin(p.y*.011)*8.));" +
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
        `uniform sampler2D habitatTexture;
float terrainNoise(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.0-2.0*f);
  float a=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453);
  float b=fract(sin(dot(i+vec2(1.0,0.0),vec2(127.1,311.7)))*43758.5453);
  float c=fract(sin(dot(i+vec2(0.0,1.0),vec2(127.1,311.7)))*43758.5453);
  float d=fract(sin(dot(i+vec2(1.0,1.0),vec2(127.1,311.7)))*43758.5453);
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
vec3 sampleAntiTile(sampler2D tex,vec2 uv,vec2 worldXZ,float dist){
  float w=terrainNoise(worldXZ*0.035);
  mat2 rot=mat2(0.8,-0.6,0.6,0.8);
  vec3 c1=texture2D(tex,uv).rgb;
  vec3 c2=texture2D(tex,rot*uv*0.53+vec2(1.73,0.91)).rgb;
  vec3 macro=texture2D(tex,uv*0.16+vec2(3.1,5.7)).rgb;
  vec3 fine=mix(c1,c2,smoothstep(0.25,0.75,w));
  return mix(fine,macro,smoothstep(18.0,95.0,dist)*0.55);
}\n` +
        trackShader +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
      vec2 habitatUV=vNatureWorld.xz;
      float camDist=length(cameraPosition-vNatureWorld);
      float macroN=terrainNoise(habitatUV*0.018)*0.6+terrainNoise(habitatUV*0.065)*0.4;
      float slopeFactor=1.0-clamp(vNatureWorldNormal.y,0.0,1.0);
      vec3 baseAnti=sampleAntiTile(map,vMapUv,habitatUV,camDist);
      diffuseColor.rgb=mix(diffuseColor.rgb,baseAnti,0.85);
      ${
        region.kind === "forest"
          ? `float trailDistance=forestTrack(habitatUV);
      float streamDist=abs(habitatUV.x-(55.0+sin(habitatUV.y*0.005)*28.0));
      float mossPatch=smoothstep(0.32,0.72,macroN)*0.68+(1.0-smoothstep(80.0,155.0,length(habitatUV-vec2(350.0,-80.0))))*0.55;
      mossPatch*=smoothstep(1.1,3.2,trailDistance);
      vec3 meadowCol=sampleAntiTile(habitatTexture,vMapUv*0.78,habitatUV,camDist)*vec3(0.86,0.96,0.78);
      diffuseColor.rgb=mix(diffuseColor.rgb,meadowCol,clamp(mossPatch,0.0,0.88));
      vec3 rockCol=sampleAntiTile(slopeRock,vMapUv*0.62,habitatUV,camDist)*vec3(0.76,0.78,0.72);
      float rockMix=smoothstep(0.14,0.34,slopeFactor)*0.82;
      diffuseColor.rgb=mix(diffuseColor.rgb,rockCol,rockMix);
      float trackMix=(1.0-smoothstep(0.95,2.35+sin(habitatUV.y*0.3)*0.25,trailDistance))*0.76;
      vec3 soilCol=sampleAntiTile(forestSoil,vMapUv*0.72,habitatUV,camDist)*0.82;
      diffuseColor.rgb=mix(diffuseColor.rgb,soilCol,trackMix);
      float wetBank=1.0-smoothstep(1.8,7.5,streamDist);
      diffuseColor.rgb=mix(diffuseColor.rgb,soilCol*0.58,wetBank*0.68);
      float dapple=0.82+0.26*smoothstep(0.38,0.68,terrainNoise(habitatUV*0.14+vec2(natureTime*0.015,0.0)));
      diffuseColor.rgb*=mix(dapple,1.0,clamp(trackMix+wetBank*0.5,0.0,1.0));`
          : `float reefPatch=smoothstep(0.38,0.74,macroN)*0.55+smoothstep(0.08,0.28,slopeFactor)*0.65;
      vec3 reefRockCol=sampleAntiTile(habitatTexture,vMapUv*0.68,habitatUV,camDist)*vec3(0.74,0.82,0.80);
      diffuseColor.rgb=mix(diffuseColor.rgb,reefRockCol,clamp(reefPatch,0.0,0.82));
      float ripple=sin(habitatUV.x*2.4+sin(habitatUV.y*0.45)*2.2+macroN*4.0)*0.5+0.5;
      diffuseColor.rgb*=mix(0.92+ripple*0.13,1.0,clamp(reefPatch,0.0,1.0));
      float macroTint=0.88+0.22*terrainNoise(habitatUV*0.008);
      diffuseColor.rgb*=macroTint;`
      }
      `,
      );
      if (region.kind === "forest") {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
        float wetRoughDist=abs(vNatureWorld.x-(55.0+sin(vNatureWorld.z*0.005)*28.0));
        roughnessFactor=mix(roughnessFactor,0.28,(1.0-smoothstep(1.5,6.0,wetRoughDist))*0.8);`,
        );
      }
    };
    material.customProgramCacheKey = () =>
      "nature-terrain-polish-v3-" + region.kind;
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
export function streamGeometry(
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
  return g;
}

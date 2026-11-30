import * as T from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { assetSpecs, type AssetSpec } from "./biomes";
export type NatureUniforms = {
  time: { value: number };
  wind: { value: number };
  underwater: { value: number };
};
export type TemplatePart = {
  geometry: T.BufferGeometry;
  material: T.Material | T.Material[];
};
export type Template = {
  id: string;
  parts: TemplatePart[];
  radius: number;
  height: number;
  scene: T.Group;
  animations: T.AnimationClip[];
};
export type Actor = { root: T.Group; mixer?: T.AnimationMixer; gltf: GLTF };
export function animateMaterial(
  material: T.Material,
  uniforms: NatureUniforms,
  wind: boolean,
  water: boolean,
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.natureTime = uniforms.time;
    shader.uniforms.natureWind = uniforms.wind;
    shader.uniforms.natureUnderwater = uniforms.underwater;
    shader.vertexShader =
      "uniform float natureTime;uniform float natureWind;varying vec3 vNatureWorld;\n" +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
 vec4 naturePosition=vec4(transformed,1.0);
 #ifdef USE_INSTANCING
 naturePosition=instanceMatrix*naturePosition;
 #endif
 vNatureWorld=(modelMatrix*naturePosition).xyz;
 ${wind ? "transformed.x+=sin(natureTime*.8+vNatureWorld.x*.21+vNatureWorld.z*.16)*min(max(position.y,0.),5.)*.022*natureWind;transformed.z+=cos(natureTime*.56+vNatureWorld.z*.23)*min(max(position.y,0.),5.)*.009*natureWind;" : ""}
 `,
    );
    shader.fragmentShader =
      "uniform float natureTime;uniform float natureUnderwater;varying vec3 vNatureWorld;\n" +
      shader.fragmentShader;
    if (water)
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `vec2 cw=vNatureWorld.xz*1.05;cw+=vec2(sin(cw.y*.63+natureTime*.23),cos(cw.x*.57-natureTime*.18))*1.6;float network=sin(cw.x)+sin(cw.y*1.17);float caustic=1.-smoothstep(.025,.17,abs(network));outgoingLight+=vec3(.012,.035,.029)*caustic*natureUnderwater;\n#include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `nature-v2-${wind}-${water}`;
  return material;
}
export class AssetRepository {
  loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loaded: T.Object3D[] = [];
  actorSources = new Map<string, Promise<GLTF>>();
  templates = new Map<string, Promise<Template>>();
  disposed = false;
  alphaMasks = new Map<string, Promise<T.Texture>>();
  constructor(
    private uniforms: NatureUniforms,
    private underwater: boolean,
    private register: (o: T.Object3D) => void,
  ) {}
  raw(id: string): Promise<GLTF> {
    const spec = assetSpecs[id];
    if (!spec) return Promise.reject(Error("Unknown asset " + id));
    let job = this.actorSources.get(id);
    if (!job) {
      job = this.loader.loadAsync(spec.url).then((g) => {
        this.loaded.push(g.scene);
        if (this.disposed) {
          disposeObjects([g.scene]);
          throw Error("Scene disposed");
        }
        return g;
      });
      this.actorSources.set(id, job);
    }
    return job;
  }
  get(id: string, distant = false): Promise<Template> {
    if (distant && !assetSpecs[id]?.distant) return this.get(id, false);
    const key = id + (distant ? ":distant" : "");
    let job = this.templates.get(key);
    if (job) return job;
    const spec = assetSpecs[id];
    if (!spec) return Promise.reject(Error("Unknown asset " + id));
    job = (async () => {
      let gltf: GLTF;
      try {
        gltf = await this.loader.loadAsync(
          distant && spec.distant ? spec.distant : spec.url,
        );
      } catch (e) {
        if (distant && spec.distant)
          gltf = await this.loader.loadAsync(spec.url);
        else throw e;
      }
      this.loaded.push(gltf.scene);
      if (this.disposed) {
        disposeObjects([gltf.scene]);
        throw Error("Scene disposed");
      }
      if (id === "rock_face_01" || id === "rock_face_02") {
        let best = Infinity,
          rotation = 0;
        for (const a of [0, -Math.PI / 2]) {
          gltf.scene.rotation.x = a;
          gltf.scene.updateMatrixWorld(true);
          const d = new T.Box3()
            .setFromObject(gltf.scene)
            .getSize(new T.Vector3());
          const ratio = d.y / Math.max(d.x, d.z);
          if (ratio < best) {
            best = ratio;
            rotation = a;
          }
        }
        gltf.scene.rotation.x = rotation;
      }
      const alphaId =
        spec.alphaId || (id.startsWith("fir") ? "fir_tree_01" : id);
      const maskIds = new Set([
        "fir_tree_01",
        "fern_02",
        "grass_bermuda_01",
        "grass_medium_02",
        "jacaranda_tree",
        "tree_small_02",
        "island_tree_02",
        "nettle_plant",
        "shrub_sorrel_01",
        "shrub_02",
        "wild_rooibos_bush",
      ]);
      let alpha: T.Texture | undefined;
      if (maskIds.has(alphaId)) {
        let mask = this.alphaMasks.get(alphaId);
        if (!mask) {
          mask = new T.TextureLoader().loadAsync(
            "/assets/v2/textures/" + alphaId + "-alpha.png",
          );
          this.alphaMasks.set(alphaId, mask);
        }
        try {
          alpha = await mask;
        } catch {}
      }

      gltf.scene.updateMatrixWorld(true);
      const sourceRoot =
        spec.variant !== undefined
          ? gltf.scene.children[spec.variant] || gltf.scene
          : gltf.scene;
      const bounds = new T.Box3().setFromObject(sourceRoot),
        size = bounds.getSize(new T.Vector3()),
        center = bounds.getCenter(new T.Vector3());
      const scale = spec.width
        ? spec.width / Math.max(size.x, size.z, 0.0001)
        : spec.height
          ? spec.height / Math.max(size.y, 0.0001)
          : 1;
      const normalize = new T.Matrix4()
        .makeScale(scale, scale, scale)
        .multiply(
          new T.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z),
        );
      const offset =
        (spec.groundOffset || 0) -
        size.y * scale * (spec.groundBury || 0) -
        (id === "coral" || id === "branching-coral" ? size.y * scale * 0.3 : 0);
      normalize.elements[13] += offset;
      const parts: TemplatePart[] = [];
      sourceRoot.traverse((o) => {
        const m = o as T.Mesh;
        if (!m.isMesh) return;
        const geometry = m.geometry.clone();
        // Quantized glTF positions must be expanded before baking world transforms.
        // Writing metre coordinates into normalized Int16 attributes wraps/clips them.
        for (const name of ["position", "normal", "tangent"]) {
          const attribute = geometry.getAttribute(name);
          if (
            attribute &&
            (!(attribute.array instanceof Float32Array) || attribute.normalized)
          ) {
            const values = new Float32Array(
              attribute.count * attribute.itemSize,
            );
            for (let i = 0; i < attribute.count; i++)
              for (let c = 0; c < attribute.itemSize; c++)
                values[i * attribute.itemSize + c] = attribute.getComponent(
                  i,
                  c,
                );
            geometry.setAttribute(
              name,
              new T.BufferAttribute(values, attribute.itemSize),
            );
          }
        }
        geometry.applyMatrix4(
          new T.Matrix4().multiplyMatrices(normalize, m.matrixWorld),
        );
        const materials = (
          Array.isArray(m.material) ? m.material : [m.material]
        ).map((mat) => {
          const copy = mat.clone() as T.MeshStandardMaterial;
          copy.side = T.DoubleSide;
          const leafMaterial =
            /leaf|leav|twig/i.test(copy.name) || !/tree|fir/.test(alphaId);
          if (alpha && leafMaterial) {
            const mask = alpha.clone();
            if (copy.map) {
              mask.flipY = copy.map.flipY;
              mask.offset.copy(copy.map.offset);
              mask.repeat.copy(copy.map.repeat);
              mask.rotation = copy.map.rotation;
              mask.channel = copy.map.channel;
              mask.wrapS = copy.map.wrapS;
              mask.wrapT = copy.map.wrapT;
            }
            mask.needsUpdate = true;
            copy.alphaMap = mask;
            copy.alphaTest = alphaId === "fir_tree_01" ? 0.06 : 0.32;
            copy.transparent = false;
            copy.alphaToCoverage = true;
          }

          if (
            copy.transparent &&
            /leaf|twig|grass|plant|fern|shrub/i.test(copy.name)
          ) {
            copy.alphaTest = 0.4;
            copy.transparent = false;
          }
          if (copy.aoMap) copy.aoMapIntensity = 0.85;
          animateMaterial(copy, this.uniforms, !!spec.wind, this.underwater);
          return copy;
        });
        parts.push({
          geometry,
          material: Array.isArray(m.material) ? materials : materials[0],
        });
      });
      const wrapper = new T.Group();
      parts.forEach((p) => wrapper.add(new T.Mesh(p.geometry, p.material)));
      this.register(wrapper);
      return {
        id,
        parts,
        height: size.y * scale,
        radius: spec.width ? spec.width * 0.28 : (spec.height || 1) * 0.025,
        scene: wrapper,
        animations: gltf.animations,
      };
    })();
    this.templates.set(key, job);
    return job;
  }
  async actor(id: string): Promise<Actor> {
    const gltf = await this.raw(id),
      spec = assetSpecs[id];
    const model = cloneSkeleton(gltf.scene) as T.Group;
    model.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(model),
      size = box.getSize(new T.Vector3()),
      center = box.getCenter(new T.Vector3());
    const scale = spec.width
      ? spec.width / Math.max(size.x, size.z)
      : spec.height
        ? spec.height / size.y
        : 1;
    const root = new T.Group();
    model.scale.multiplyScalar(scale);
    model.position.add(
      new T.Vector3(-center.x * scale, -center.y * scale, -center.z * scale),
    );
    root.add(model);
    root.userData.groundOffset = size.y * scale * 0.5;
    let mixer: T.AnimationMixer | undefined;
    if (gltf.animations.length) {
      mixer = new T.AnimationMixer(model);
      const clip =
        gltf.animations.find((a) => /swim|fly|animation/i.test(a.name)) ||
        gltf.animations[0];
      mixer.clipAction(clip).play();
    }
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.register(root);
    return { root, mixer, gltf };
  }
  dispose() {
    this.disposed = true;
    disposeObjects(this.loaded);
    this.alphaMasks.forEach(async (p) => {
      try {
        (await p).dispose();
      } catch {}
    });
    this.alphaMasks.clear();
    this.templates.clear();
    this.actorSources.clear();
    this.loaded = [];
  }
}
export function disposeObjects(objects: T.Object3D[]) {
  const skeletons = new Set<T.Skeleton>();
  const geos = new Set<T.BufferGeometry>(),
    mats = new Set<T.Material>(),
    textures = new Set<T.Texture>();
  objects.forEach((root) =>
    root.traverse((o) => {
      const m = o as T.Mesh;
      if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
      if (m.geometry) geos.add(m.geometry);
      if (m.material)
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((a) => {
          mats.add(a);
          ((a.userData.extraTextures || []) as T.Texture[]).forEach((t) =>
            textures.add(t),
          );
          Object.values(a).forEach((v) => {
            if (v instanceof T.Texture) textures.add(v);
          });
        });
    }),
  );
  skeletons.forEach((s) => s.dispose());
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
  return {
    geometries: geos.size,
    materials: mats.size,
    textures: textures.size,
  };
}

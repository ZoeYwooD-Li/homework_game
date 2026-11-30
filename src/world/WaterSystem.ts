import * as T from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import type { BiomeId } from "../data";
import type { Quality } from "../Explore";
import { streamGeometry } from "./terrainMesh";
import type { Region } from "../data";

const vertexShader = `
#include <fog_pars_vertex>
uniform float time;
uniform float amplitude;
uniform bool nearPatch;
uniform bool openWater;
uniform vec2 patchCenter;
varying vec3 waterWorld;
varying float waterViewDepth;
float surfaceHeight(vec2 p) {
  return sin(dot(p,vec2(.19,.09))-time*1.1)*.55
       + sin(dot(p,vec2(-.11,.28))-time*1.45)*.28
       + sin(dot(p,vec2(.51,.37))-time*1.8)*.12;
}
void main(){
  vec3 transformed=position;
  vec4 world=modelMatrix*vec4(transformed,1.);
  float fade=openWater?(1.-smoothstep(380.,512.,max(abs(world.x-patchCenter.x),abs(world.z-patchCenter.y)))):1.;
  world.y+=surfaceHeight(world.xz)*amplitude*fade;
  waterWorld=world.xyz;
  vec4 mvPosition=viewMatrix*world;
  waterViewDepth=-mvPosition.z;
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`;
const fragmentShader = `
#include <common>
#include <packing>
#include <fog_pars_fragment>
uniform sampler2D sceneColor;
uniform sampler2D sceneDepth;
uniform sampler2D reflectionColor;
uniform sampler2D skyMap;
uniform bool hasSky;
uniform bool hasReflection;
uniform bool nearPatch;
uniform bool openWater;
uniform vec2 patchCenter;
uniform vec2 resolution;
uniform float time;
uniform float amplitude;
uniform float cameraNear;
uniform float cameraFar;
uniform float daylight;
uniform float reflectionStrength;
uniform float rippleStrength;
uniform vec3 sunDirection;
uniform vec3 absorption;
uniform vec3 waterTint;
uniform mat4 reflectionMatrix;
varying vec3 waterWorld;
varying float waterViewDepth;
vec3 sky(vec3 dir){
  if(!hasSky)return mix(vec3(.43,.59,.64),vec3(.19,.38,.52),clamp(dir.y,0.,1.))*daylight;
  vec2 uv=vec2(atan(dir.z,dir.x)*RECIPROCAL_PI2+.5,asin(clamp(dir.y,-1.,1.))*RECIPROCAL_PI+.5);
  return texture2D(skyMap,uv).rgb*daylight;
}
float depthAt(vec2 uv){return -perspectiveDepthToViewZ(texture2D(sceneDepth,uv).x,cameraNear,cameraFar);}
void main(){
  float patchDistance=max(abs(waterWorld.x-patchCenter.x),abs(waterWorld.z-patchCenter.y));
  if(openWater&&!nearPatch&&patchDistance<511.)discard;
  vec2 p=waterWorld.xz;
  // Long swell and small capillary ripples have separate frequencies and speeds.
  vec2 gradient=vec2(.19,.09)*cos(dot(p,vec2(.19,.09))-time*1.1)*.55
     +vec2(-.11,.28)*cos(dot(p,vec2(-.11,.28))-time*1.45)*.28
     +vec2(.51,.37)*cos(dot(p,vec2(.51,.37))-time*1.8)*.12;
  gradient*=amplitude;
  // A non-aligned spectrum with footprint filtering avoids striped moiré at
  // grazing angles and a repeating lattice when looking up from underwater.
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float detail=1.-smoothstep(.12,.8,footprint);
  vec2 warped=p+vec2(sin(p.y*.071+time*.13),sin(p.x*.053-time*.11))*1.7;
  gradient+=(vec2(.019,.011)*cos(dot(warped,vec2(2.31,1.37))-time*2.1)
           +vec2(-.012,.021)*cos(dot(warped,vec2(-1.73,3.19))+time*1.73)
           +vec2(.009,-.016)*cos(dot(warped,vec2(4.17,-2.63))-time*2.69)
           +vec2(-.011,-.007)*cos(dot(warped,vec2(-3.47,-1.91))+time*2.37))*rippleStrength*detail;
  gradient*=1.-smoothstep(2.,18.,footprint)*.75;
  vec3 n=normalize(vec3(-gradient.x,1.,-gradient.y));
  vec3 v=normalize(cameraPosition-waterWorld);
  vec2 uv=gl_FragCoord.xy/resolution;
  float rawThickness=max(0.,depthAt(uv)-waterViewDepth);
  vec2 distortion=(mat3(viewMatrix)*n).xy*.007*clamp(rawThickness*.6,0.,1.);
  vec2 refractUV=clamp(uv+distortion,vec2(.002),vec2(.998));
  if(depthAt(refractUV)<waterViewDepth+.02)refractUV=uv;
  vec3 behind=texture2D(sceneColor,refractUV).rgb;
  float rayScale=1./max(.13,abs(dot(normalize(cameraPosition-waterWorld),-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]))));
  float thickness=min(70.,max(0.,depthAt(refractUV)-waterViewDepth)*rayScale);
  vec3 transmission=exp(-absorption*thickness);
  vec3 color=behind*transmission+waterTint*(1.-transmission)*(.35+.65*daylight);
  bool below=cameraPosition.y<waterWorld.y;
  vec3 faceN=below?-n:n;
  float cosI=clamp(dot(v,faceN),0.,1.);
  float fresnel=.0204+.9796*pow(1.-cosI,5.);
  vec3 reflected=sky(reflect(-v,faceN));
  if(!below&&hasReflection){
    vec4 reflectionUV=reflectionMatrix*vec4(waterWorld,1.);
    vec2 ruv=reflectionUV.xy/reflectionUV.w+gradient*.007;
    float edge=step(0.,ruv.x)*step(ruv.x,1.)*step(0.,ruv.y)*step(ruv.y,1.);
    vec2 reflectionSample=clamp(ruv,vec2(.004),vec2(.996));
    vec3 planar=texture2D(reflectionColor,reflectionSample).rgb*.4;
    planar+=(texture2D(reflectionColor,reflectionSample+vec2(.002,0.)).rgb+texture2D(reflectionColor,reflectionSample-vec2(.002,0.)).rgb+texture2D(reflectionColor,reflectionSample+vec2(0.,.002)).rgb+texture2D(reflectionColor,reflectionSample-vec2(0.,.002)).rgb)*.15;
    reflected=mix(reflected,planar,reflectionStrength*edge);
  }
  if(below){
    float sinTransmission=1.333*1.333*(1.-cosI*cosI);
    vec3 toAir=refract(-v,faceN,1.333);
    float internalReflection=smoothstep(.82,1.1,sinTransmission);
    vec3 snell=sky(length(toAir)>.01?normalize(toAir):vec3(0.,1.,0.));
    vec3 attenuation=exp(-absorption*min(length(cameraPosition-waterWorld),80.));
    vec3 submergedReflection=mix(waterTint*.65,behind,.18);
    color=mix(snell*attenuation+waterTint*(1.-attenuation)*.55,submergedReflection,max(fresnel,internalReflection));
  }else{
    color=mix(color,reflected,fresnel);
    float sunGlint=pow(max(0.,dot(reflect(-normalize(sunDirection),n),v)),260.);
    color+=vec3(1.,.94,.78)*sunGlint*daylight*.6;
    float shore=(1.-smoothstep(.08,.38,thickness))*smoothstep(.005,.055,thickness);
    float ripple=.5+.5*sin(dot(p,vec2(4.1,2.7))-time*1.7);
    color+=vec3(.015)*shore*ripple;
  }
  gl_FragColor=vec4(max(color,vec3(0.)),1.);
  #include <fog_fragment>
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Screen-depth refraction + Beer absorption, dielectric Fresnel and bounded planar reflection.
 * Wave normals are analytic water simulation; all scene/HDRI imagery stays photographic.
 */
export class WaterSystem {
  surfaces: T.Mesh[] = [];
  target: T.WebGLRenderTarget;
  mirror: Reflector;
  material: T.ShaderMaterial;
  near?: T.Mesh;
  frame = 0;
  captures = 0;
  reflections = 0;
  disposed = false;
  renderedTriangles = 0;
  relevant = true;
  surfaceScene = new T.Scene();
  copyScene = new T.Scene();
  copyCamera = new T.Camera();
  copy: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  private size = new T.Vector2();
  constructor(
    private scene: T.Scene,
    private renderer: T.WebGLRenderer,
    private camera: T.PerspectiveCamera,
    private region: Region,
    private quality: Quality,
    private ground: (x: number, z: number) => number,
    private seaLevel: number,
  ) {
    const open = ["ocean", "coast", "wetland"].includes(region.kind);
    this.target = new T.WebGLRenderTarget(1, 1, {
      type: renderer.extensions.has("EXT_color_buffer_float") ? T.HalfFloatType : T.UnsignedByteType,
    });
    this.target.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
    this.target.samples =
      quality === "low" ? 0 : Math.min(4, renderer.capabilities.maxSamples);
    this.surfaceScene.fog = scene.fog;
    this.copy = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: {
          colorBuffer: { value: this.target.texture },
          depthBuffer: { value: this.target.depthTexture },
        },
        vertexShader:
          "varying vec2 screenUv;void main(){screenUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader: `uniform sampler2D colorBuffer;uniform sampler2D depthBuffer;varying vec2 screenUv;
      void main(){gl_FragColor=texture2D(colorBuffer,screenUv);gl_FragDepth=texture2D(depthBuffer,screenUv).x;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
        depthTest: true,
        depthWrite: true,
        depthFunc: T.AlwaysDepth,
      }),
    );
    this.copy.frustumCulled = false;
    this.copyScene.add(this.copy);
    const reflectionSize = quality === "high" ? 768 : 512;
    this.mirror = new Reflector(new T.PlaneGeometry(40000, 40000), {
      textureWidth: reflectionSize,
      textureHeight: reflectionSize,
      multisample: 0,
      clipBias: 0.004,
    });
    this.mirror.rotation.x = -Math.PI / 2;
    this.material = new T.ShaderMaterial({
      name: "LivingWater",
      vertexShader,
      fragmentShader,
      uniforms: {
        ...T.UniformsUtils.clone(T.UniformsLib.fog),
        sceneColor: { value: this.target.texture },
        sceneDepth: { value: this.target.depthTexture },
        reflectionColor: { value: this.mirror.getRenderTarget().texture },
        reflectionMatrix: { value: new T.Matrix4() },
        skyMap: { value: null },
        hasSky: { value: false },
        hasReflection: { value: false },
        resolution: { value: new T.Vector2() },
        patchCenter: { value: new T.Vector2() },
        time: { value: 0 },
        amplitude: {
          value: region.kind === "wetland" ? 0.025 : open ? 0.32 : 0.012,
        },
        nearPatch: { value: true },
        openWater: { value: open },
        cameraNear: { value: camera.near },
        cameraFar: { value: camera.far },
        daylight: { value: 1 },
        reflectionStrength: { value: open ? 0.86 : 0.6 },
        rippleStrength: {
          value: region.kind === "wetland" ? 0.25 : open ? 1 : 0.6,
        },
        sunDirection: { value: new T.Vector3(1, 2, -1) },
        absorption: {
          value: new T.Vector3(
            ...((region.kind === "wetland"
              ? [0.9, 0.5, 0.3]
              : open
                ? [0.22, 0.065, 0.035]
                : [0.36, 0.22, 0.12]) as [number, number, number]),
          ),
        },
        waterTint: {
          value: new T.Color(
            region.kind === "wetland"
              ? "#334b39"
              : open
                ? "#16515b"
                : "#3c675e",
          ),
        },
      },
      side: T.DoubleSide,
      fog: true,
      depthWrite: false,
    });
    if (open) {
      const segments =
        quality === "high" ? 256 : quality === "medium" ? 192 : 128;
      const nearGeometry = new T.PlaneGeometry(1024, 1024, segments, segments);
      nearGeometry.rotateX(-Math.PI / 2);
      this.near = new T.Mesh(nearGeometry, this.material);
      this.near.position.y = seaLevel;
      this.add(this.near);
      const farGeometry = new T.PlaneGeometry(40000, 40000, 4, 4);
      farGeometry.rotateX(-Math.PI / 2);
      const farMaterial = this.material.clone();
      // Share live uniforms, except the patch flag; clone only the material state.
      farMaterial.uniforms = {
        ...this.material.uniforms,
        nearPatch: { value: false },
      };
      const far = new T.Mesh(farGeometry, farMaterial);
      far.position.y = seaLevel;
      this.add(far);
    } else {
      const stream = new T.Mesh(streamGeometry(region, ground), this.material);
      this.add(stream);
    }
    this.resize();
  }
  private add(mesh: T.Mesh) {
    mesh.renderOrder = 1000;
    mesh.frustumCulled = false;
    this.surfaces.push(mesh);
    this.surfaceScene.add(mesh);
  }
  resize() {
    this.renderer.getDrawingBufferSize(this.size);
    this.target.setSize(
      Math.max(1, Math.round(this.size.x)),
      Math.max(1, Math.round(this.size.y)),
    );
    this.material.uniforms.resolution.value.copy(this.size);
  }
  update(
    time: number,
    sky: T.Texture | undefined,
    daylight: number,
    sun: T.Vector3,
  ) {
    if (this.disposed) return;
    this.renderer.getDrawingBufferSize(this.size);
    if (!this.material.uniforms.resolution.value.equals(this.size))
      this.resize();
    const u = this.material.uniforms;
    u.time.value = time;
    u.skyMap.value = sky || null;
    u.hasSky.value = !!sky;
    u.daylight.value = daylight;
    u.sunDirection.value.copy(sun);
    if (this.near) {
      this.near.position.x = Math.round(this.camera.position.x / 64) * 64;
      this.near.position.z = Math.round(this.camera.position.z / 64) * 64;
      u.patchCenter.value.set(this.near.position.x, this.near.position.z);
    }
    const streamX = 55 + Math.sin(this.camera.position.z * 0.005) * 28;
    this.relevant =
      !!this.near || Math.abs(this.camera.position.x - streamX) < 150;
  }
  render() {
    if (!this.relevant) {
      this.renderer.render(this.scene, this.camera);
      this.renderedTriangles = this.renderer.info.render.triangles;
      return;
    }
    this.frame++;
    const renderer = this.renderer,
      target = renderer.getRenderTarget(),
      autoClear = renderer.autoClear,
      shadow = renderer.shadowMap.autoUpdate,
      xr = renderer.xr.enabled;
    const u = this.material.uniforms;
    try {
      renderer.xr.enabled = false;
      renderer.autoClear = true;
      // Opaque scene is drawn once, at full resolution. The copy also restores
      // its depth so water never paints over a foreground rock, animal or bank.
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, this.camera);
      this.renderedTriangles = renderer.info.render.triangles;
      this.captures++;
      const streamX = 55 + Math.sin(this.camera.position.z * 0.005) * 28;
      const height = this.near
        ? this.seaLevel
        : this.ground(streamX, this.camera.position.z) + 0.06;
      if (
        this.quality !== "low" &&
        this.camera.position.y > height + 0.1 &&
        (!this.reflections || this.frame % 6 === 0)
      ) {
        renderer.shadowMap.autoUpdate = false;
        this.mirror.position.y = height;
        this.mirror.updateMatrixWorld(true);
        this.mirror.onBeforeRender(
          renderer,
          this.scene,
          this.camera,
          this.mirror.geometry,
          this.mirror.material as T.Material,
          null!,
        );
        u.reflectionMatrix.value
          .copy(
            (this.mirror.material as T.ShaderMaterial).uniforms.textureMatrix
              .value,
          )
          .multiply(new T.Matrix4().copy(this.mirror.matrixWorld).invert());
        this.reflections++;
        u.hasReflection.value = true;
      }
      renderer.setRenderTarget(target);
      renderer.render(this.copyScene, this.copyCamera);
      renderer.autoClear = false;
      renderer.render(this.surfaceScene, this.camera);
      this.renderedTriangles += renderer.info.render.triangles;
    } finally {
      renderer.setRenderTarget(target);
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = shadow;
      renderer.xr.enabled = xr;
    }
  }
  diagnostics() {
    return {
      model: "depth-refraction-fresnel",
      captures: this.captures,
      reflections: this.reflections,
      resolution: [this.target.width, this.target.height],
    };
  }
  dispose() {
    this.disposed = true;
    const mats = new Set<T.Material>();
    this.surfaces.forEach((m) => {
      this.surfaceScene.remove(m);
      m.geometry.dispose();
      mats.add(m.material as T.Material);
    });
    mats.forEach((m) => m.dispose());
    this.surfaces = [];
    this.copy.geometry.dispose();
    this.copy.material.dispose();
    this.copyScene.clear();
    this.surfaceScene.clear();
    this.mirror.dispose();
    this.mirror.geometry.dispose();
    this.target.depthTexture?.dispose();
    this.target.dispose();
  }
}

import * as THREE from "three";
import { regions } from "./data";
export type SoundSource = {
  id: string;
  file: string;
  layer: 1 | 2 | 3 | 4;
  position: [number, number, number];
  radius: number;
  maxDistance: number;
  volume: number;
  loop: boolean;
  probability: number;
  interval: number;
  region: string;
  lat: number;
  lon: number;
  license: string;
  source: string;
  medium?: "air" | "water";
  spatial?: boolean;
  author?: string;
  period?: "day" | "night" | "rain" | "any";
  role?: "bed" | "stream" | "individual";
};
export const sources: SoundSource[] = [
  {
    id: "forest",
    file: "forest.mp3",
    layer: 2,
    position: [-8, 6, -15],
    radius: 12,
    maxDistance: 100,
    volume: 0.6,
    loop: true,
    probability: 1,
    interval: 0,
    region: "forest",
    lat: 52.72,
    lon: 23.86,
    license: "CC0",
    source: "https://freesound.org/people/Magnesus/sounds/723913/",
  },
  {
    id: "ocean",
    file: "ocean.mp3",
    layer: 1,
    position: [0, 4, 0],
    radius: 35,
    maxDistance: 180,
    volume: 0.35,
    loop: true,
    probability: 1,
    interval: 0,
    region: "ocean",
    lat: -16.5,
    lon: 145.9,
    license: "CC0",
    source: "https://freesound.org/people/KaleidacousticsAudio/sounds/630436/",
  },
  {
    id: "whale",
    file: "humpback.mp3",
    layer: 3,
    position: [-26, 12, -24],
    radius: 15,
    maxDistance: 140,
    volume: 0.65,
    loop: false,
    probability: 1,
    interval: 120,
    region: "ocean",
    lat: -16.5,
    lon: 145.9,
    license: "Public Domain / NOAA",
    source:
      "https://www.fisheries.noaa.gov/national/science-data/sounds-ocean-mammals",
  },
];
const recordings: Record<
  string,
  {
    file: string;
    author: string;
    url: string;
    volume: number;
    period?: SoundSource["period"];
    role?: SoundSource["role"];
  }
> = {
  rainforest: {
    file: "rainforest",
    author: "felix.blume",
    url: "felix.blume/sounds/408650",
    volume: 0.45,
    period: "day",
  },
  "rainforest-night": {
    file: "rainforest-night",
    author: "sethlind",
    url: "sethlind/sounds/332722",
    volume: 0.42,
    period: "night",
  },
  savanna: {
    file: "savanna",
    author: "flumpytripod",
    url: "flumpytripod/sounds/845415",
    volume: 0.4,
  },
  "savanna-night": {
    file: "savanna-night",
    author: "AugustSandberg",
    url: "AugustSandberg/sounds/202876",
    volume: 0.35,
    period: "night",
  },
  alpine: {
    file: "alpine",
    author: "kyles",
    url: "kyles/sounds/454092",
    volume: 0.4,
  },
  wetland: {
    file: "wetland",
    author: "bmacphail",
    url: "bmacphail/sounds/569543",
    volume: 0.42,
  },
  desert: {
    file: "desert",
    author: "Benbojangles",
    url: "Benbojangles/sounds/457159",
    volume: 0.35,
  },
  coast: {
    file: "coast",
    author: "felix.blume",
    url: "felix.blume/sounds/500171",
    volume: 0.45,
  },
  stream: {
    file: "stream",
    author: "caquet",
    url: "caquet/sounds/486299",
    volume: 0.38,
    role: "stream",
  },
  rain: {
    file: "rain",
    author: "INNORECORDS",
    url: "INNORECORDS/sounds/457447",
    volume: 0.3,
    period: "rain",
  },
};
for (const r of regions) {
  const names =
    r.kind === "forest"
      ? ["stream", "rain"]
      : r.kind === "rainforest"
        ? ["rainforest", "rainforest-night", "stream", "rain"]
        : r.kind === "savanna"
          ? ["savanna", "savanna-night"]
          : r.kind === "alpine"
            ? ["alpine", "stream"]
            : r.kind === "wetland"
              ? ["wetland", "stream", "rain"]
              : r.kind === "desert"
                ? ["desert"]
                : r.kind === "coast"
                  ? ["coast"]
                  : [];
  for (const name of names) {
    const a = recordings[name];
    sources.push({
      id: r.id + "-" + name,
      file: "/assets/v2/audio/" + a.file + ".mp3",
      region: r.id,
      lat: r.lat,
      lon: r.lon,
      position: [-12, 3, -18],
      layer: a.role === "stream" ? 1 : 2,
      radius: a.role === "stream" ? 15 : 120,
      maxDistance: a.role === "stream" ? 180 : 600,
      volume: a.volume,
      loop: true,
      probability: 1,
      interval: 0,
      license: "CC0-1.0",
      author: a.author,
      source: "https://freesound.org/people/" + a.url + "/",
      period: a.period || "any",
      role: a.role || "bed",
    });
  }
}
sources.find((s) => s.id === "forest")!.role = "bed";
sources.find((s) => s.id === "forest")!.period = "day";
sources.find((s) => s.id === "forest")!.radius = 90;
sources.find((s) => s.id === "forest")!.maxDistance = 600;
sources.find((s) => s.id === "forest")!.author = "Magnesus";
sources.find((s) => s.id === "ocean")!.role = "bed";
sources.find((s) => s.id === "ocean")!.radius = 160;
sources.find((s) => s.id === "ocean")!.maxDistance = 900;
for (const r of regions) {
  if (
    r.kind !== "ocean" &&
    !sources.some((s) => s.region === r.id && s.period === "rain")
  ) {
    const a = recordings.rain;
    sources.push({
      id: r.id + "-rain",
      file: "/assets/v2/audio/rain.mp3",
      region: r.id,
      lat: r.lat,
      lon: r.lon,
      position: [0, 4, 0],
      layer: 1,
      radius: 120,
      maxDistance: 800,
      volume: 0.27,
      loop: true,
      probability: 1,
      interval: 0,
      license: "CC0-1.0",
      author: a.author,
      source: "https://freesound.org/people/" + a.url + "/",
      period: "rain",
      role: "bed",
      medium: "air",
    });
  }
}
const coastSource = sources.find((s) => s.region === "coast");
if (coastSource) coastSource.medium = "air";
sources.push({
  ...sources.find((s) => s.id === "ocean")!,
  id: "coast-underwater",
  region: "coast",
  lat: 36.52,
  lon: -121.94,
  medium: "water",
});
// A representative soundscape for browsing, not a recording of space or of
// the arbitrary coordinate under the globe cursor. Original sources stay credited.
export const globalSources: SoundSource[] = [
  {
    ...sources.find((s) => s.id === "forest")!,
    id: "global-birds",
    region: "global",
    position: [0, 0, 0],
    volume: 0.22,
    period: "any",
    spatial: false,
  },
  {
    ...sources.find((s) => s.id === "forest-stream")!,
    id: "global-stream",
    region: "global",
    position: [0, 0, 0],
    volume: 0.15,
    period: "any",
    role: "bed",
    spatial: false,
  },
];
sources.push(...globalSources);
class AmbientEngine {
  ctx?: AudioContext;
  master?: GainNode;
  filter?: BiquadFilterNode;
  environment = {
    hour: 9,
    weather: "clear",
    depth: 0,
    region: "forest",
    position: new THREE.Vector3(),
  };
  setEnvironment(e: {
    hour: number;
    weather: string;
    depth: number;
    region: string;
    position: THREE.Vector3;
  }) {
    this.environment = { ...e, position: e.position.clone() };
    this.filter?.frequency.setTargetAtTime(
      e.depth > 0.1 ? Math.max(2000, 11000 - e.depth * 70) : 20000,
      this.ctx!.currentTime,
      1,
    );
  }
  buffers = new Map<string, AudioBuffer>();
  active: {
    node: AudioBufferSourceNode;
    gain: GainNode;
    panner: PannerNode;
    config: SoundSource;
    targetVolume?: number;
  }[] = [];
  generation = 0;
  currentRegion = "";
  requestedRegion = "";
  pending?: Promise<void>;
  request?: AbortController;
  retiring = new Set<AmbientEngine["active"][number]>();
  globalCamera = new THREE.PerspectiveCamera();
  timers: number[] = [];
  volume = 0.35;
  muted = false;
  status = "尚未开启";
  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.frequency.value = 20000;
      this.master.connect(this.filter).connect(this.ctx.destination);
      this.setVolume(this.volume);
    }
    void this.ctx.resume().catch(() => {});
  }
  setVolume(v: number) {
    this.volume = v;
    this.master?.gain.setTargetAtTime(
      this.muted ? 0 : v,
      this.ctx!.currentTime,
      0.15,
    );
  }
  mute() {
    this.muted = !this.muted;
    this.setVolume(this.volume);
  }
  enterGlobal(onStatus: (s: string) => void = () => {}) {
    return this.enter("global", onStatus);
  }
  enter(
    region: string,
    onStatus: (s: string) => void = () => {},
  ): Promise<void> {
    this.unlock();
    if (this.requestedRegion === region && this.pending) return this.pending;
    if (this.currentRegion === region && this.active.length) {
      // Cancel a pending journey if the user returns before it finishes loading.
      if (this.requestedRegion !== region) {
        this.generation++;
        this.request?.abort();
      }
      this.requestedRegion = region;
      this.pending = undefined;
      return Promise.resolve();
    }
    const gen = ++this.generation;
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    this.requestedRegion = region;
    this.status = "正在加载真实录音";
    onStatus(this.status);
    const job = this.loadSoundscape(region, gen, request, onStatus);
    this.pending = job;
    void job.finally(() => {
      if (this.pending === job) this.pending = undefined;
    });
    return job;
  }
  private retire(items: AmbientEngine["active"]) {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const item of items) {
      this.retiring.add(item);
      item.gain.gain.cancelScheduledValues(ctx.currentTime);
      item.gain.gain.setTargetAtTime(0, ctx.currentTime, 1.2);
      try {
        item.node.stop(ctx.currentTime + 6);
      } catch {}
    }
  }
  private async loadSoundscape(
    region: string,
    gen: number,
    request: AbortController,
    onStatus: (s: string) => void,
  ) {
    let failures = 0;
    const timeout = window.setTimeout(() => request.abort(), 15000);
    const loaded = await Promise.all(
      sources
        .filter((s) => s.region === region)
        .map(async (config) => {
          try {
            let buffer = this.buffers.get(config.file);
            if (!buffer) {
              const response = await fetch(
                config.file.startsWith("/")
                  ? config.file
                  : "/assets/audio/" + config.file,
                { signal: request.signal },
              );
              if (!response.ok) throw Error("Recording unavailable");
              buffer = await this.ctx!.decodeAudioData(
                await response.arrayBuffer(),
              );
              if (gen !== this.generation) return;
              this.buffers.set(config.file, buffer);
              while (this.buffers.size > 6)
                this.buffers.delete(this.buffers.keys().next().value!);
            }
            return { config, buffer };
          } catch {
            failures++;
            return;
          }
        }),
    );
    clearTimeout(timeout);
    if (gen !== this.generation) return;
    const ready = loaded.filter((x): x is NonNullable<typeof x> => !!x);
    if (!ready.some(({ config }) => config.period !== "rain")) {
      this.requestedRegion = this.currentRegion;
      this.status = "录音暂不可用 · 保留当前自然声景";
      onStatus(this.status);
      return;
    }
    // Keep the old soundscape alive during fetching/decoding, then crossfade.
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.retire(this.active);
    this.active = [];
    this.currentRegion = region;
    this.filter?.frequency.setTargetAtTime(20000, this.ctx!.currentTime, 1.2);
    for (const { config, buffer } of ready) {
      const play = () => {
        if (this.currentRegion !== region) return;
        if (Math.random() <= config.probability) {
          const ctx = this.ctx!,
            node = ctx.createBufferSource(),
            gain = ctx.createGain(),
            panner = ctx.createPanner();
          node.buffer = buffer;
          node.loop = config.loop;
          panner.panningModel = "HRTF";
          panner.distanceModel = "inverse";
          panner.refDistance = config.radius;
          panner.maxDistance = config.maxDistance;
          panner.rolloffFactor = 1.4;
          panner.positionX.value = config.position[0];
          panner.positionY.value = config.position[1];
          panner.positionZ.value = config.position[2];
          gain.gain.value = 0;
          gain.gain.setTargetAtTime(config.volume, ctx.currentTime, 1.2);
          node.connect(gain);
          if (config.spatial === false) gain.connect(this.master!);
          else gain.connect(panner).connect(this.master!);
          node.start();
          const item = { node, gain, panner, config };
          this.active.push(item);
          node.onended = () => {
            this.active = this.active.filter((x) => x !== item);
            this.retiring.delete(item);
            node.disconnect();
            gain.disconnect();
            panner.disconnect();
          };
        }
        if (!config.loop)
          this.timers.push(window.setTimeout(play, config.interval * 1000));
      };
      play();
    }
    if (region === "global") {
      this.setEnvironment({
        hour: 12,
        weather: "clear",
        depth: 0,
        region,
        position: new THREE.Vector3(),
      });
      this.update(this.globalCamera);
    }
    this.status = failures
      ? "部分录音不可用 · 保留可用声源"
      : region === "global"
        ? "浏览声景 · 真实自然录音选编"
        : "真实野外录音 · 空间声音已开启";
    onStatus(this.status);
  }
  update(camera: THREE.Camera) {
    if (!this.ctx) return;
    const l = this.ctx.listener,
      p = camera.position,
      d = new THREE.Vector3();
    for (const source of this.active) {
      if (source.config.spatial === false) continue;
      const distance = p.distanceTo(
        new THREE.Vector3(
          source.panner.positionX.value,
          source.panner.positionY.value,
          source.panner.positionZ.value,
        ),
      );
      const edge = THREE.MathUtils.clamp(
        (source.config.maxDistance - distance) /
          (source.config.maxDistance * 0.2),
        0,
        1,
      );
      const env = this.environment,
        c = source.config;
      const night =
        1 -
        THREE.MathUtils.smoothstep(
          Math.sin(((env.hour - 6) / 12) * Math.PI),
          0.05,
          0.35,
        );
      const period =
        c.period === "night"
          ? night
          : c.period === "day"
            ? 1 - night
            : c.period === "rain"
              ? env.weather === "rain"
                ? 1
                : 0
              : 1;
      let depthMix = 1;
      if (c.role === "bed") {
        const grid = c.region === "ocean" ? 400 : 220;
        const x = Math.round(p.x / grid) * grid + c.position[0],
          z = Math.round(p.z / grid) * grid + c.position[2];
        source.panner.positionX.setTargetAtTime(x, this.ctx.currentTime, 1.5);
        source.panner.positionZ.setTargetAtTime(z, this.ctx.currentTime, 1.5);
        source.panner.positionY.setTargetAtTime(
          p.y + 2,
          this.ctx.currentTime,
          1.5,
        );
      } else if (c.role === "stream") {
        const z = p.z,
          x = 55 + Math.sin(z * 0.005) * 28;
        source.panner.positionX.setTargetAtTime(x, this.ctx.currentTime, 1);
        source.panner.positionZ.setTargetAtTime(z, this.ctx.currentTime, 1);
        source.panner.positionY.setTargetAtTime(
          p.y - 1.6,
          this.ctx.currentTime,
          1,
        );
        depthMix = THREE.MathUtils.clamp(1 - Math.abs(p.x - x) / 150, 0, 1);
      }
      const target =
        source.config.volume *
        edge *
        period *
        depthMix *
        (c.medium === "water"
          ? THREE.MathUtils.smoothstep(env.depth, 0.05, 1.8)
          : c.medium === "air"
            ? 1 - 0.95 * THREE.MathUtils.smoothstep(env.depth, 0.1, 2)
            : 1);
      if (
        source.targetVolume === undefined ||
        Math.abs(source.targetVolume - target) > 0.015
      ) {
        source.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.8);
        source.targetVolume = target;
      }
    }
    camera.getWorldDirection(d);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    if (l.positionX) {
      [l.positionX.value, l.positionY.value, l.positionZ.value] = [
        p.x,
        p.y,
        p.z,
      ];
      [l.forwardX.value, l.forwardY.value, l.forwardZ.value] = [d.x, d.y, d.z];
      [l.upX.value, l.upY.value, l.upZ.value] = [up.x, up.y, up.z];
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(d.x, d.y, d.z, up.x, up.y, up.z);
    }
  }
  playFootstep(surface: "soil" | "grass" | "water") {
    if (!this.ctx || !this.master || this.muted || this.ctx.state !== "running")
      return;
    const ctx = this.ctx,
      now = ctx.currentTime,
      dur = surface === "water" ? 0.16 : 0.085,
      buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate),
      data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.pow(1 - i / data.length, surface === "water" ? 1.5 : 2.6);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = surface === "grass" ? "bandpass" : "lowpass";
    filter.frequency.value =
      surface === "water"
        ? 950 + Math.random() * 260
        : surface === "grass"
          ? 1450 + Math.random() * 450
          : 420 + Math.random() * 140;
    filter.Q.value = surface === "grass" ? 1.6 : 0.9;
    const gain = ctx.createGain();
    gain.gain.value = surface === "water" ? 0.11 : surface === "grass" ? 0.075 : 0.095;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }
  playSwimStroke() {
    if (!this.ctx || !this.master || this.muted || this.ctx.state !== "running")
      return;
    const ctx = this.ctx,
      now = ctx.currentTime,
      dur = 0.24,
      buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate),
      data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const env = Math.sin(t * Math.PI) * (1 - t * 0.4);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(340 + Math.random() * 120, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + dur);
    filter.Q.value = 1.8;
    const gain = ctx.createGain();
    gain.gain.value = 0.08;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }
  playDiscoverChime() {
    if (!this.ctx || !this.master || this.muted || this.ctx.state !== "running")
      return;
    const ctx = this.ctx,
      now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.07 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.55);
      osc.connect(gain).connect(this.master!);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.6);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    });
  }
  stop() {
    this.generation++;
    this.request?.abort();
    this.requestedRegion = this.currentRegion = "";
    this.pending = undefined;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.retire(this.active);
    this.active = [];
  }
}
export const ambient = new AmbientEngine();

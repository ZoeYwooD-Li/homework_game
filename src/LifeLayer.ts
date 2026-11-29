import * as C from "cesium";
import {
  clusterLifeRecords,
  isValidLifeObservation,
  lifeCategories,
  type LifeCategory,
  type LifeObservation,
} from "./lifeData";

/** A schematic aggregate or an occurrence location, never a simulated individual. */
export type LifePick = {
  kind: "cluster" | "observation";
  records: LifeObservation[];
  lat: number;
  lon: number;
  count: number;
  speciesCount: number;
  category: string;
};
type DisplayRecord = LifePick & { position: C.Cartesian3 };
type LayerMode = "overview" | "regional" | "local" | "records" | "species";
const DISPLAY_BUDGET = 1800;
const LABEL_BUDGET = 180;
const SYMBOLS: Record<LifeCategory, string> = {
  plants: '<path d="M8 23c-2-9 4-16 17-17 1 11-4 18-13 18m-3 3L22 11"/>',
  birds:
    '<path d="M3 14c7-6 11-5 13 1 3-7 7-8 13-5-5 3-7 6-9 11l-4 5-3-5C10 19 6 17 3 14z"/>',
  mammals:
    '<path d="m7 14-2-7 8 4h7l7-4-1 9-2 10H10z"/><path d="m13 21 3 2 4-2M11 16h1m9 0h1"/>',
  amphibians: '<path d="m7 25 5-8-6-5 4-5 6 5 7-5 4 5-6 5 5 8-6-3-4 5-4-5z"/>',
  reptiles:
    '<path d="m5 25 4-7 6-1 5-8 6-2-1 6-5 4-3 8-6-1-5 4m9-10-6-6m12 4 6 5"/>',
  insects:
    '<ellipse cx="16" cy="18" rx="5" ry="8"/><path d="m13 10-3-5m9 5 3-5M5 13l6 3m10 0 6-3M4 21h7m10 0h7M8 28l5-5m7 0 5 5"/>',
  marine:
    '<path d="M4 17C11 5 21 7 25 15l5-5v14l-5-5C19 27 10 26 4 17z"/><path d="M11 16h1m3-6 3-5 3 6"/>',
  benthic:
    '<path d="M16 28V11m0 8L8 13V6m0 6L3 9m13 13 8-6V6m0 7 5-4m-13 5 5-6V3m-5 10-5-5"/>',
};

/** Category glyphs are native SVG UI symbols, not species/animal model assets. */
function symbol(category: LifeCategory): string {
  const color =
    lifeCategories.find((item) => item.id === category)?.color || "#c8d5b6";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 32 32"><g fill="${color}" fill-opacity=".2" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SYMBOLS[category] || SYMBOLS.plants}</g></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/** Two GPU collections, no per-record Entities, no random display coordinates. */
export class LifeLayer {
  private readonly viewer: C.Viewer;
  private readonly symbols = new C.BillboardCollection({
    blendOption: C.BlendOption.TRANSLUCENT,
  });
  private readonly labels = new C.LabelCollection({
    blendOption: C.BlendOption.TRANSLUCENT,
  });
  private readonly images = new Map(
    lifeCategories.map((category) => [category.id, symbol(category.id)]),
  );
  private readonly owner = Symbol("living-earth-life-layer");
  private readonly removers: (() => void)[] = [];
  private records: LifeObservation[] = [];
  private selectedSpecies?: number;
  private visible = false;
  private destroyed = false;
  private timer?: ReturnType<typeof setTimeout>;
  private lastBuild = 0;
  private rendered = 0;
  private displayedLabels = 0;
  private mode: LayerMode = "overview";

  constructor(viewer: C.Viewer) {
    this.viewer = viewer;
    this.symbols.show = this.labels.show = false;
    this.viewer.scene.primitives.add(this.symbols);
    this.viewer.scene.primitives.add(this.labels);
    this.removers.push(
      viewer.camera.changed.addEventListener(() => this.schedule()),
    );
    this.removers.push(
      viewer.camera.moveEnd.addEventListener(() => this.schedule(true)),
    );
    this.removers.push(
      viewer.scene.globe.tileLoadProgressEvent.addEventListener(
        (remaining: number) => {
          if (remaining === 0) this.schedule();
        },
      ),
    );
  }

  setRecords(records: LifeObservation[], speciesKey?: number): void {
    if (this.destroyed) return;
    this.selectedSpecies = speciesKey;
    const unique = new Map<string, LifeObservation>();
    for (const record of records) {
      if (
        isValidLifeObservation(record) &&
        (!speciesKey || record.speciesKey === speciesKey)
      ) {
        unique.set(record.id || String(record.key), record);
      }
    }
    this.records = [...unique.values()];
    this.schedule(true);
  }

  setVisible(visible: boolean): void {
    if (this.destroyed) return;
    this.visible = visible;
    this.symbols.show = this.labels.show = visible;
    if (visible) this.schedule(true);
    else if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.viewer.scene.requestRender();
  }

  /** Integrates with the Globe's existing click/hover event handlers. */
  pick(position: C.Cartesian2): LifePick | null {
    if (!this.visible || this.destroyed || this.viewer.isDestroyed())
      return null;
    const result = this.viewer.scene.pick(position);
    const id = result?.id as { owner?: symbol; value?: LifePick } | undefined;
    return id?.owner === this.owner ? id.value || null : null;
  }

  screenTargets(limit = 40): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    if (!this.visible || this.destroyed) return out;
    for (let i = 0; i < this.symbols.length && out.length < limit; i++) {
      const b = this.symbols.get(i);
      if (!b.show) continue;
      const p = C.SceneTransforms.worldToWindowCoordinates(
        this.viewer.scene,
        b.position,
      );
      if (
        p &&
        p.x > 380 &&
        p.x < innerWidth - 330 &&
        p.y > 210 &&
        p.y < innerHeight - 240
      )
        out.push({ x: p.x, y: p.y });
    }
    return out;
  }
  getStats(): {
    rendered: number;
    mode: LayerMode;
    sourceRecords: number;
    labels: number;
    visible: boolean;
  } {
    return {
      rendered: this.rendered,
      mode: this.mode,
      sourceRecords: this.records.length,
      labels: this.displayedLabels,
      visible: this.visible,
    };
  }

  private schedule(immediate = false): void {
    if (!this.visible || this.destroyed || this.viewer.isDestroyed()) return;
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    const delay = immediate
      ? 0
      : Math.max(0, 180 - (performance.now() - this.lastBuild));
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.destroyed && this.visible && !this.viewer.isDestroyed())
        this.rebuild();
    }, delay);
  }

  private rebuild(): void {
    const camera = this.viewer.camera;
    const height = Math.max(0, camera.positionCartographic.height);
    const cell = this.selectedSpecies
      ? 0
      : height > 8000000
        ? 12
        : height > 1600000
          ? 4
          : height > 250000
            ? 1
            : 0;
    this.mode = this.selectedSpecies
      ? "species"
      : cell === 12
        ? "overview"
        : cell === 4
          ? "regional"
          : cell === 1
            ? "local"
            : "records";
    const items: LifePick[] =
      cell > 0
        ? clusterLifeRecords(this.records, cell).map((cluster) => ({
            kind: cluster.count > 1 ? "cluster" : "observation",
            records: cluster.records,
            lat: cluster.lat,
            lon: cluster.lon,
            count: cluster.count,
            speciesCount: cluster.speciesCount,
            category: cluster.category,
          }))
        : this.records.map((record) => ({
            kind: "observation",
            records: [record],
            lat: record.decimalLatitude,
            lon: record.decimalLongitude,
            count: 1,
            speciesCount: 1,
            category: record.category,
          }));
    const frustum = camera.frustum.computeCullingVolume(
      camera.positionWC,
      camera.directionWC,
      camera.upWC,
    );
    const occluder = new C.EllipsoidalOccluder(
      this.viewer.scene.globe.ellipsoid,
      camera.positionWC,
    );
    const lift = Math.min(5000, Math.max(12, height * 0.0003));
    const candidates: DisplayRecord[] = [];
    for (const item of items) {
      const cartographic = C.Cartographic.fromDegrees(item.lon, item.lat);
      const terrainHeight =
        this.viewer.scene.globe.getHeight(cartographic) || 0;
      const position = C.Cartesian3.fromDegrees(
        item.lon,
        item.lat,
        Math.max(0, terrainHeight) + lift,
      );
      if (
        this.viewer.scene.mode === C.SceneMode.SCENE3D &&
        !occluder.isPointVisible(position)
      )
        continue;
      if (
        frustum.computeVisibility(
          new C.BoundingSphere(position, Math.min(20000, height * 0.01)),
        ) === C.Intersect.OUTSIDE
      )
        continue;
      candidates.push({ ...item, position });
    }
    // Densest groups win only if a visible collection exceeds its fixed draw budget.
    // Group coordinates remain actual representative observation coordinates.
    if (candidates.length > DISPLAY_BUDGET)
      candidates.sort((a, b) => b.count - a.count);
    const visible = candidates.slice(0, DISPLAY_BUDGET);
    this.symbols.removeAll();
    this.labels.removeAll();
    let labels = 0;
    for (const item of visible) {
      const category = item.category as LifeCategory;
      const color = C.Color.fromCssColorString(
        lifeCategories.find((c) => c.id === category)?.color || "#c8d5b6",
      );
      const id = { owner: this.owner, value: item as LifePick };
      const size =
        item.kind === "cluster"
          ? Math.min(25, 15 + Math.log2(item.count + 1) * 1.35)
          : cell > 0
            ? 15
            : 19;
      this.symbols.add({
        position: item.position,
        image: this.images.get(category) || this.images.get("plants"),
        width: size,
        height: size,
        color: C.Color.WHITE.withAlpha(0.95),
        verticalOrigin: C.VerticalOrigin.CENTER,
        horizontalOrigin: C.HorizontalOrigin.CENTER,
        disableDepthTestDistance: 0,
        id,
      });
      if (item.count >= 3 && labels < LABEL_BUDGET) {
        this.labels.add({
          position: item.position,
          text:
            item.count >= 1000
              ? (item.count / 1000).toFixed(1) + "k"
              : String(item.count),
          font: "11px sans-serif",
          fillColor: color.withAlpha(0.95),
          outlineColor: C.Color.fromCssColorString("#061216").withAlpha(0.9),
          outlineWidth: 3,
          style: C.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new C.Cartesian2(size * 0.65, -size * 0.15),
          horizontalOrigin: C.HorizontalOrigin.LEFT,
          verticalOrigin: C.VerticalOrigin.CENTER,
          disableDepthTestDistance: 0,
          id,
        });
        labels++;
      }
    }
    this.lastBuild = performance.now();
    this.rendered = visible.length;
    this.displayedLabels = labels;
    this.viewer.scene.requestRender();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.removers.forEach((remove) => remove());
    this.records = [];
    if (!this.viewer.isDestroyed()) {
      this.viewer.scene.primitives.remove(this.symbols);
      this.viewer.scene.primitives.remove(this.labels);
      this.viewer.scene.requestRender();
    } else {
      if (!this.symbols.isDestroyed()) this.symbols.destroy();
      if (!this.labels.isDestroyed()) this.labels.destroy();
    }
    this.rendered = this.displayedLabels = 0;
  }
}

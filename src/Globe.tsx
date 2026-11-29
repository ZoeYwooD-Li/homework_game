import { useEffect, useRef } from "react";
import * as C from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { regions, layers } from "./data";
import { LifeLayer, type LifePick } from "./LifeLayer";
import type { LifeObservation } from "./lifeData";
declare global {
  interface Window {
    __earthLife?: ReturnType<LifeLayer["getStats"]>;
    __earthLifeTargets?: { x: number; y: number }[];
  }
}
export type Place = { name: string; lat: number; lon: number };
export type GlobeControl = {
  fly: (p: Place, height?: number) => Promise<boolean>;
  home: () => void;
  zoom: (amount: number) => void;
};
export default function Globe({
  onSelect,
  onStatus,
  control,
  layer,
  active,
  viewMode = "earth",
  lifeRecords = [],
  focusSpecies,
  onLifePick,
  onLifeHover,
}: {
  onSelect: (p: Place) => void;
  onStatus: (s: string) => void;
  control: React.RefObject<GlobeControl | null>;
  layer: string;
  active: boolean;
  viewMode?: "earth" | "life";
  lifeRecords?: LifeObservation[];
  focusSpecies?: number;
  onLifePick?: (p: LifePick) => void;
  onLifeHover?: (p: { pick: LifePick; x: number; y: number } | null) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    viewer = useRef<C.Viewer | null>(null),
    selectRef = useRef(onSelect),
    statusRef = useRef(onStatus);
  const life = useRef<LifeLayer | null>(null),
    lifeCallbacks = useRef({ onLifePick, onLifeHover, viewMode });
  lifeCallbacks.current = { onLifePick, onLifeHover, viewMode };
  selectRef.current = onSelect;
  statusRef.current = onStatus;
  const overlay = useRef<C.ImageryLayer | null>(null);
  useEffect(() => {
    let disposed = false;
    const v = new C.Viewer(host.current!, {
      baseLayer: false,
      animation: false,
      timeline: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      selectionIndicator: false,
      infoBox: false,
      requestRenderMode: true,
      maximumRenderTimeChange: Infinity,
      contextOptions: { webgl: { alpha: false, antialias: true } },
    });
    viewer.current = v;
    life.current = new LifeLayer(v);
    const removeLifeDiagnostics = v.scene.postRender.addEventListener(() => {
      if (lifeCallbacks.current.viewMode === "life" && life.current) {
        window.__earthLife = life.current.getStats();
        window.__earthLifeTargets = life.current.screenTargets();
      }
    });
    v.scene.backgroundColor = C.Color.fromCssColorString("#050d14");
    v.scene.globe.baseColor = C.Color.fromCssColorString("#163546");
    v.scene.globe.enableLighting = false;
    v.scene.globe.showGroundAtmosphere = true;
    v.scene.fog.enabled = true;
    v.resolutionScale = Math.min(devicePixelRatio, 1.5);
    v.scene.screenSpaceCameraController.minimumZoomDistance = 10;
    C.SingleTileImageryProvider.fromUrl("/assets/environments/earth.jpg")
      .then((p) => {
        if (!disposed) {
          const a = v.imageryLayers.addImageryProvider(p, 0);
          a.brightness = lifeCallbacks.current.viewMode === "life" ? 0.52 : 1;
        }
      })
      .catch(() => statusRef.current("本地地球影像不可用"));
    v.camera.setView({
      destination: C.Cartesian3.fromDegrees(70, 18, 22500000),
    });
    regions.forEach((r) =>
      v.entities.add({
        id: r.id,
        name: r.name,
        position: C.Cartesian3.fromDegrees(r.lon, r.lat),
        point: {
          pixelSize: 8,
          color: C.Color.fromCssColorString("#dbeacb"),
          outlineColor: C.Color.fromCssColorString("#48756d"),
          outlineWidth: 5,
          heightReference: C.HeightReference.CLAMP_TO_GROUND,
        },
        label: {
          text: r.name,
          font: "12px sans-serif",
          pixelOffset: new C.Cartesian2(0, -25),
          fillColor: C.Color.WHITE,
          showBackground: true,
          backgroundColor: new C.Color(0.03, 0.08, 0.09, 0.65),
          distanceDisplayCondition: new C.DistanceDisplayCondition(0, 35000000),
          heightReference: C.HeightReference.CLAMP_TO_GROUND,
        },
      }),
    );
    const handler = new C.ScreenSpaceEventHandler(v.scene.canvas);
    handler.setInputAction((event: { position: C.Cartesian2 }) => {
      const living =
        lifeCallbacks.current.viewMode === "life" &&
        life.current?.pick(event.position);
      if (living) {
        lifeCallbacks.current.onLifePick?.(living);
        return;
      }
      const picked = v.scene.pick(event.position);
      if (picked?.id?.id) {
        const r = regions.find((x) => x.id === picked.id.id);
        if (r) {
          selectRef.current(r);
          return;
        }
      }
      const ray = v.camera.getPickRay(event.position);
      const p = ray && v.scene.globe.pick(ray, v.scene);
      if (p) {
        const c = C.Cartographic.fromCartesian(p);
        selectRef.current({
          name: "此刻，你选择的地方",
          lat: C.Math.toDegrees(c.latitude),
          lon: C.Math.toDegrees(c.longitude),
        });
      }
    }, C.ScreenSpaceEventType.LEFT_CLICK);
    let hoverTime = 0;
    handler.setInputAction((event: { endPosition: C.Cartesian2 }) => {
      if (
        lifeCallbacks.current.viewMode !== "life" ||
        performance.now() - hoverTime < 70
      )
        return;
      hoverTime = performance.now();
      const pick = life.current?.pick(event.endPosition);
      lifeCallbacks.current.onLifeHover?.(
        pick ? { pick, x: event.endPosition.x, y: event.endPosition.y } : null,
      );
    }, C.ScreenSpaceEventType.MOUSE_MOVE);
    control.current = {
      fly: (p, height = 1800) =>
        new Promise((resolve) =>
          v.camera.flyTo({
            destination: C.Cartesian3.fromDegrees(p.lon, p.lat, height),
            orientation: {
              heading: 0,
              pitch:
                height < 10000 ? C.Math.toRadians(-45) : C.Math.toRadians(-90),
              roll: 0,
            },
            duration: 3.2,
            complete: () => resolve(true),
            cancel: () => resolve(false),
          }),
        ),
      home: () =>
        v.camera.flyTo({
          destination: C.Cartesian3.fromDegrees(70, 18, 22500000),
          duration: 2.5,
        }),
      zoom: (amount) => {
        v.camera.zoomIn(v.camera.positionCartographic.height * amount);
        v.scene.requestRender();
      },
    };
    const token = import.meta.env.VITE_CESIUM_ION_TOKEN;
    async function online() {
      try {
        const p = await C.ArcGisMapServerImageryProvider.fromUrl(
          "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer",
        );
        if (disposed) return;
        const imagery = v.imageryLayers.addImageryProvider(p);
        imagery.brightness =
          lifeCallbacks.current.viewMode === "life" ? 0.52 : 1;
        let errors = 0;
        p.errorEvent.addEventListener(() => {
          if (++errors === 4 && !disposed) {
            v.imageryLayers.remove(imagery);
            statusRef.current("在线影像连接中断 · 已保留本地 NASA 地球影像");
          }
        });
        statusRef.current("Esri 卫星影像 · 本地 NASA 影像备用");
      } catch {
        if (!disposed)
          statusRef.current("离线模式 · 本地 NASA 地球影像 / 椭球地表");
      }
      if (token) {
        C.Ion.defaultAccessToken = token;
        try {
          const terrain = await C.createWorldTerrainAsync({
            requestVertexNormals: true,
          });
          if (!disposed) {
            v.terrainProvider = terrain;
            terrain.errorEvent.addEventListener(() => {
              if (!disposed) {
                v.terrainProvider = new C.EllipsoidTerrainProvider();
                statusRef.current("地形服务不可用 · 椭球地表降级");
              }
            });
            statusRef.current("真实卫星影像 · Cesium World Terrain");
          }
        } catch {
          if (!disposed)
            statusRef.current("地形授权不可用 · 卫星影像 / 椭球地表");
        }
      } else if (!disposed)
        statusRef.current("无 ion Token · 卫星影像 / 椭球地表");
    }
    void online();
    return () => {
      disposed = true;
      control.current = null;
      handler.destroy();
      removeLifeDiagnostics();
      delete window.__earthLife;
      delete window.__earthLifeTargets;
      life.current?.destroy();
      life.current = null;
      viewer.current = null;
      v.destroy();
    };
  }, []);
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.useDefaultRenderLoop = active;
    if (active) {
      v.resize();
      v.scene.requestRender();
    }
  }, [active]);
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    if (overlay.current) {
      v.imageryLayers.remove(overlay.current);
      overlay.current = null;
    }
    if (!layer) return;
    const config = layers.find((x) => x.id === layer);
    if (!config) return;
    const query = `&taxonKey=${config.key}`;
    const p = new C.UrlTemplateImageryProvider({
      url: `https://api.gbif.org/v2/map/occurrence/density/{z}/{x}/{y}@1x.png?srs=EPSG:3857&style=classic.point&bin=hex&hexPerTile=32${query}`,
      maximumLevel: 16,
      tilingScheme: new C.WebMercatorTilingScheme(),
      credit: "GBIF · 物种观测记录分布",
    });
    const online = v.imageryLayers.addImageryProvider(p);
    overlay.current = online;
    online.alpha = 0.75;
    online.show = lifeCallbacks.current.viewMode === "earth";
    let failed = false;
    p.errorEvent.addEventListener(() => {
      if (failed || v.isDestroyed() || !v.imageryLayers.contains(online))
        return;
      failed = true;
      setTimeout(() => {
        if (v.isDestroyed() || !v.imageryLayers.contains(online)) return;
        v.imageryLayers.remove(online);
        const local = new C.UrlTemplateImageryProvider({
          url: `/assets/density/${layer}/{z}/{x}/{y}.png`,
          maximumLevel: 2,
          tilingScheme: new C.WebMercatorTilingScheme(),
          credit: "GBIF · 本地观测密度快照 2026-11-29 / z0–2",
        });
        overlay.current = v.imageryLayers.addImageryProvider(local);
        overlay.current.alpha = 0.75;
        overlay.current.show = lifeCallbacks.current.viewMode === "earth";
        statusRef.current("GBIF 离线快照 · 低分辨率观测记录分布");
        v.scene.requestRender();
      }, 0);
    });
    v.scene.requestRender();
  }, [layer]);
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    life.current?.setRecords(lifeRecords, focusSpecies);
    life.current?.setVisible(viewMode === "life");
    if (overlay.current) overlay.current.show = viewMode === "earth";
    if (v.scene.skyBox) v.scene.skyBox.show = viewMode === "earth";
    for (let i = 0; i < v.imageryLayers.length; i++) {
      const a = v.imageryLayers.get(i);
      if (a !== overlay.current) a.brightness = viewMode === "life" ? 0.52 : 1;
    }
    v.scene.globe.baseColor = C.Color.fromCssColorString(
      viewMode === "life" ? "#0b2229" : "#163546",
    );
    v.scene.requestRender();
  }, [viewMode, lifeRecords, focusSpecies]);
  return (
    <div
      className="globe-canvas"
      ref={host}
      aria-label="可旋转缩放的三维地球"
    />
  );
}

import { useEffect, useRef } from "react";
import type { Region, TravelMode } from "./data";
import { WorldRenderer } from "./world/WorldRenderer";
import type { ObservationTarget } from "./world/wildlife";
export type Quality = "low" | "medium" | "high";
export type Mode = TravelMode;
export type WorldEnvironment = {
  hour: number;
  weather: "clear" | "mist" | "rain";
  cycle: boolean;
};
export default function Explore({
  region,
  quality,
  mode,
  environment = { hour: 9, weather: "clear", cycle: false },
  onMode,
  onProgress,
  onReady,
  onDiscover,
  onMetrics,
  onTarget,
  onLogSighting,
  onFocusChange,
}: {
  region: Region;
  quality: Quality;
  mode: Mode;
  environment?: WorldEnvironment;
  onMode?: (m: Mode) => void;
  onProgress: (s: string) => void;
  onReady: () => void;
  onDiscover: (s: string) => void;
  onMetrics: (s: string) => void;
  onTarget?: (target: ObservationTarget | null) => void;
  onLogSighting?: (target: ObservationTarget) => void;
  onFocusChange?: (focused: boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    modeRef = useRef(mode),
    envRef = useRef(environment);
  modeRef.current = mode;
  envRef.current = environment;
  useEffect(() => {
    const world = new WorldRenderer({
      host: host.current!,
      region,
      quality,
      getMode: () => modeRef.current,
      getEnvironment: () => envRef.current,
      onMode,
      onProgress,
      onReady,
      onDiscover,
      onMetrics,
      onTarget,
      onLogSighting,
      onFocusChange,
    });
    return () => world.dispose();
  }, [region.id, quality]);
  return (
    <div
      className="explore-canvas"
      ref={host}
      aria-label={
        region.kind === "ocean" ? "水下自由探索" : region.biome + "自由探索"
      }
    />
  );
}

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useMemo,
} from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Bike,
  ChevronDown,
  Compass,
  Earth,
  Footprints,
  Leaf,
  MapPin,
  Plus,
  Minus,
  Search,
  Settings2,
  Volume2,
  VolumeX,
  Waves,
  X,
  ExternalLink,
  LoaderCircle,
} from "lucide-react";
import { ambient } from "./audio";
import {
  biomeRegions,
  chinese,
  coordinate,
  layers,
  regions,
  type Region,
  type Species,
  findRegion,
} from "./data";
import { occurrences, searchPlaces } from "./api";
import type { GlobeControl, Place } from "./Globe";
import type { Mode, Quality, WorldEnvironment } from "./Explore";
import {
  LifeStats,
  LifeFilters,
  LifeInspector,
  type LifeFilter,
} from "./LifeView";
import {
  loadLifeData,
  filterLifeRecords,
  type LifeObservation,
} from "./lifeData";
import type { LifePick } from "./LifeLayer";
import { explorationSites } from "./world/ecology";
import type { ObservationTarget } from "./world/wildlife";
const Globe = lazy(() => import("./Globe")),
  Explore = lazy(() => import("./Explore"));
export default function App() {
  const globe = useRef<GlobeControl | null>(null),
    [started, setStarted] = useState(false),
    [place, setPlace] = useState<Place | null>(null),
    [region, setRegion] = useState<Region | null>(null),
    [layer, setLayer] = useState(""),
    [mapStatus, setMapStatus] = useState("正在唤醒地球…"),
    [query, setQuery] = useState(""),
    [searching, setSearching] = useState(false),
    [searchError, setSearchError] = useState(""),
    [searchResults, setSearchResults] = useState<Place[]>([]),
    [transition, setTransition] = useState(false),
    [ready, setReady] = useState(false),
    [progress, setProgress] = useState(""),
    [mode, setMode] = useState<Mode>("walk"),
    [quality, setQuality] = useState<Quality>("medium"),
    [settings, setSettings] = useState(false),
    [volume, setVolume] = useState(0.35),
    [muted, setMuted] = useState(false),
    [audioStatus, setAudioStatus] = useState(""),
    [discovered, setDiscovered] = useState(""),
    [metrics, setMetrics] = useState(""),
    [journal, setJournal] = useState(false),
    [species, setSpecies] = useState<Species[]>([]),
    [speciesLoading, setSpeciesLoading] = useState(false),
    [offline, setOffline] = useState(false),
    [selectedSpecies, setSelectedSpecies] = useState<Species | null>(null),
    [biomes, setBiomes] = useState(false),
    [terrain, setTerrain] = useState(false);
  const [viewMode, setViewMode] = useState<"earth" | "life">("earth"),
    [lifeRecords, setLifeRecords] = useState<LifeObservation[]>([]),
    [lifeLoading, setLifeLoading] = useState(false),
    [lifeError, setLifeError] = useState(""),
    [lifeFilter, setLifeFilter] = useState<LifeFilter>({
      categories: [],
      regions: [],
    }),
    [lifePick, setLifePick] = useState<LifePick | null>(null),
    [lifeHover, setLifeHover] = useState<{
      pick: LifePick;
      x: number;
      y: number;
    } | null>(null),
    [focusSpecies, setFocusSpecies] = useState<number>(),
    [focusName, setFocusName] = useState(""),
    [distributionRecords, setDistributionRecords] = useState<
      LifeObservation[] | null
    >(null),
    [environment, setEnvironment] = useState<WorldEnvironment>({
      hour: 9,
      weather: "clear",
      cycle: false,
    }),
    [routes, setRoutes] = useState(false),
    [obsTarget, setObsTarget] = useState<ObservationTarget | null>(null),
    [focusMode, setFocusMode] = useState(false),
    [sightings, setSightings] = useState<Record<string, string[]>>({}),
    [sightingToast, setSightingToast] = useState("");
  const filteredLife = useMemo(
    () =>
      filterLifeRecords(lifeRecords, lifeFilter.categories, lifeFilter.regions),
    [lifeRecords, lifeFilter],
  );
  const shownLife = distributionRecords || filteredLife;
  useEffect(() => {
    if (viewMode !== "life" || lifeRecords.length) return;
    let alive = true;
    setLifeLoading(true);
    loadLifeData()
      .then((r) => {
        if (alive) {
          setLifeRecords(r);
          setLifeError("");
        }
      })
      .catch(() => {
        if (alive) setLifeError("本地生命数据未能读取，请重试");
      })
      .finally(() => {
        if (alive) setLifeLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [viewMode, lifeRecords.length]);
  const suppressUnlock = useRef(false);
  const releasePointer = useCallback(() => {
    suppressUnlock.current = true;
    document.exitPointerLock?.();
  }, []);
  const requestId = useRef(0),
    navId = useRef(0),
    regionRef = useRef(region);
  regionRef.current = region;
  useEffect(() => {
    // Any first interaction can unlock audio; there is no autoplay before consent.
    const startSound = () => {
      ambient.unlock();
      if (!regionRef.current) void ambient.enterGlobal(setAudioStatus);
      document.removeEventListener("pointerdown", startSound, true);
      document.removeEventListener("keydown", startSound, true);
    };
    document.addEventListener("pointerdown", startSound, true);
    document.addEventListener("keydown", startSound, true);
    return () => {
      document.removeEventListener("pointerdown", startSound, true);
      document.removeEventListener("keydown", startSound, true);
      ambient.stop();
    };
  }, []);
  const select = useCallback((p: Place) => {
    setPlace(p);
    setTerrain(false);
    setSearchResults([]);
  }, []);
  const returnEarth = useCallback(() => {
    navId.current++;
    void ambient.enterGlobal(setAudioStatus);
    setPlace(null);
    setRegion(null);
    setTransition(false);
    setReady(false);
    setJournal(false);
    setSelectedSpecies(null);
    setTerrain(false);
    setRoutes(false);
    setObsTarget(null);
    setFocusMode(false);
    setSightingToast("");
    releasePointer();
  }, [releasePointer]);
  useEffect(() => {
    let wasLocked = false;
    const changed = () => {
      const locked = !!document.pointerLockElement;
      if (wasLocked && !locked) {
        if (suppressUnlock.current) suppressUnlock.current = false;
        else if (regionRef.current) returnEarth();
      }
      if (locked) suppressUnlock.current = false;
      wasLocked = locked;
    };
    document.addEventListener("pointerlockchange", changed);
    return () => document.removeEventListener("pointerlockchange", changed);
  }, [returnEarth]);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        e.code === "Tab" &&
        regionRef.current &&
        document.pointerLockElement
      ) {
        e.preventDefault();
        releasePointer();
        return;
      }
      if (e.code === "Escape") {
        if (regionRef.current) {
          returnEarth();
          return;
        }
        if (selectedSpecies) {
          setSelectedSpecies(null);
          return;
        }
        if (journal) {
          setJournal(false);
          return;
        }
        if (regionRef.current) returnEarth();
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [returnEarth, releasePointer, journal, selectedSpecies]);
  useEffect(() => {
    if (!place) return;
    const id = ++requestId.current;
    setSpeciesLoading(true);
    setSpecies([]);
    const curated = findRegion(place.lat, place.lon);
    const taxon =
      layers.find((x) => x.id === layer)?.key ||
      (curated?.kind === "ocean" ? 587 : undefined);
    occurrences(place.lat, place.lon, taxon)
      .then((d) => {
        if (requestId.current === id) {
          setSpecies(d.items);
          setOffline(d.offline);
        }
      })
      .finally(() => {
        if (requestId.current === id) setSpeciesLoading(false);
      });
  }, [place, layer]);
  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearchError("");
    setSearching(true);
    const local = regions.filter((r) =>
      (r.name + r.en).toLowerCase().includes(query.toLowerCase()),
    );
    try {
      const matches = await searchPlaces(query);
      setSearchResults([...local, ...matches]);
      if (!matches.length && !local.length)
        setSearchError("没有找到地点，可输入 纬度,经度");
    } catch (e) {
      if (local.length) setSearchResults(local);
      else
        setSearchError(
          e instanceof Error
            ? e.message
            : "地名服务暂不可用，可直接输入 纬度,经度",
        );
    } finally {
      setSearching(false);
    }
  }
  async function enter(target?: Region) {
    const p = target || place;
    if (!p || transition) return;
    void ambient.enterGlobal(setAudioStatus);
    setLifePick(null);
    setLifeHover(null);
    setStarted(true);
    select(p);
    const id = ++navId.current;
    setTransition(true);
    setProgress("从轨道，慢慢靠近这片土地…");
    const match = target || findRegion(p.lat, p.lon);
    await globe.current?.fly(p, match ? 2500 : 1400);
    if (id !== navId.current) return;
    if (match) {
      setMode(match.kind === "ocean" ? "dive" : "walk");
      setReady(false);
      setRegion(match);
      void ambient.enter(match.id, setAudioStatus);
    } else {
      setTerrain(true);
      setTransition(false);
    }
  }
  const onReady = useCallback(() => {
    setReady(true);
    setTransition(false);
  }, []);
  const onProgress = useCallback((s: string) => setProgress(s), []);
  const onDiscover = useCallback((s: string) => setDiscovered(s), []);
  const onMetrics = useCallback((s: string) => setMetrics(s), []);
  const onLogSighting = useCallback((target: ObservationTarget) => {
    const rid = regionRef.current?.id;
    if (!rid) return;
    setSightings((prev) => {
      const list = prev[rid] || [];
      if (list.includes(target.key)) {
        setSightingToast(`再次观察到 ${target.name}（${target.behavior}）`);
        return prev;
      }
      setSightingToast(`已收录新发现：${target.name} · ${target.latin}`);
      return { ...prev, [rid]: [...list, target.key] };
    });
  }, []);
  useEffect(() => {
    if (!sightingToast) return;
    const t = window.setTimeout(() => setSightingToast(""), 3200);
    return () => clearTimeout(t);
  }, [sightingToast]);
  function observe() {
    releasePointer();
    setJournal(true);
  }
  const currentName = region?.name || place?.name;
  const discoveryRecord =
    species.find((s) => s.scientificName === discovered) || species[0];
  const matched = place && findRegion(place.lat, place.lon);
  const unique = species.filter(
    (s, i, a) =>
      a.findIndex((x) => x.scientificName === s.scientificName) === i,
  );
  const specimen = selectedSpecies as Species & { localPhoto?: string };
  const photo = specimen?.media?.find(
    (m) =>
      m.license?.includes("/licenses/by/") ||
      m.license?.includes("/publicdomain/zero/"),
  );
  return (
    <main
      data-metrics={metrics}
      className={
        region
          ? "world local"
          : "world " + (viewMode === "life" ? "life-mode" : "earth-mode")
      }
    >
      <Suspense
        fallback={
          <div className="boot">
            <LoaderCircle className="spin" />
            正在载入地球
          </div>
        }
      >
        <div className={region ? "globe-wrap hidden" : "globe-wrap"}>
          <Globe
            onSelect={select}
            onStatus={setMapStatus}
            control={globe}
            layer={layer}
            active={!region}
            viewMode={viewMode}
            lifeRecords={shownLife}
            focusSpecies={focusSpecies}
            onLifePick={(p) => {
              setLifePick(p);
              setPlace(null);
              setLifeHover(null);
            }}
            onLifeHover={setLifeHover}
          />
        </div>
        {region && (
          <Explore
            region={region}
            quality={quality}
            mode={mode}
            environment={environment}
            onMode={setMode}
            onProgress={onProgress}
            onReady={onReady}
            onDiscover={onDiscover}
            onMetrics={onMetrics}
            onTarget={setObsTarget}
            onLogSighting={onLogSighting}
            onFocusChange={setFocusMode}
          />
        )}
      </Suspense>
      <div className="vignette" />
      <header className="topbar">
        <button
          className="brand"
          aria-label="返回全球地球"
          onClick={() => {
            returnEarth();
            globe.current?.home();
          }}
        >
          <span className="brand-symbol">
            <Earth size={23} />
          </span>
          <span>
            A LIVING EARTH<small>万 物 有 声</small>
          </span>
        </button>
        <div className="top-right">
          <button
            className="icon-btn"
            title="画质设置"
            onClick={() => {
              releasePointer();
              setSettings(!settings);
            }}
          >
            <Settings2 size={17} />
          </button>
        </div>
      </header>
      {!region && (
        <div
          className="view-switch glass"
          role="group"
          aria-label="地球观察模式"
        >
          <button
            className={viewMode === "earth" ? "selected" : ""}
            onClick={() => {
              setViewMode("earth");
              setLifeHover(null);
              setLifePick(null);
            }}
          >
            Earth View
          </button>
          <button
            className={viewMode === "life" ? "selected" : ""}
            onClick={() => {
              setViewMode("life");
              setPlace(null);
            }}
          >
            Life View
          </button>
        </div>
      )}
      {!region && viewMode === "life" && (
        <>
          <LifeStats records={lifeRecords} filtered={shownLife} />
          <LifeFilters
            filter={lifeFilter}
            onChange={(f) => {
              setLifeFilter(f);
              setDistributionRecords(null);
              setFocusSpecies(undefined);
              setFocusName("");
              setLifePick(null);
            }}
            loading={lifeLoading}
            error={lifeError}
          />
          <LifeInspector
            pick={lifePick}
            allRecords={lifeRecords}
            focusName={focusName}
            onClose={() => {
              setLifePick(null);
              setFocusName("");
              setFocusSpecies(undefined);
              setDistributionRecords(null);
            }}
            onResetDistribution={() => {
              setFocusName("");
              setFocusSpecies(undefined);
              setDistributionRecords(null);
            }}
            onDistribution={(records, key, name) => {
              setDistributionRecords(records);
              setFocusSpecies(key);
              setFocusName(name);
            }}
            onFocusRegion={(p, h) => {
              void globe.current?.fly(p, h);
            }}
            onPlace={(p) => {
              setViewMode("earth");
              setLifePick(null);
              setLifeHover(null);
              select(p);
              void globe.current?.fly(p, 350000);
            }}
          />
          {lifeHover && !lifePick && (
            <div
              className="life-tooltip"
              style={{
                left: Math.min(innerWidth - 245, lifeHover.x + 16),
                top: lifeHover.y + 16,
              }}
            >
              {lifeHover.pick.kind === "cluster"
                ? `${lifeHover.pick.speciesCount} 种 · ${lifeHover.pick.count} 条观测`
                : chinese[lifeHover.pick.records[0]?.scientificName] ||
                  lifeHover.pick.records[0]?.scientificName}
            </div>
          )}
        </>
      )}
      {settings && (
        <div className="settings glass">
          <div className="section-label">
            体验设置
            <button className="icon-btn" onClick={() => setSettings(false)}>
              <X size={15} />
            </button>
          </div>
          <label>
            画面质量
            <select
              value={quality}
              onChange={(e) => {
                setQuality(e.target.value as Quality);
                if (region) {
                  setTransition(true);
                  setReady(false);
                }
              }}
            >
              <option value="low">低 · 更流畅</option>
              <option value="medium">中 · 平衡</option>
              <option value="high">高 · 更多细节</option>
            </select>
          </label>
          {region && (
            <>
              <label>
                时间{" "}
                <span>
                  {String(Math.floor(environment.hour)).padStart(2, "0")}:00
                </span>
              </label>
              <input
                className="time-slider"
                aria-label="昼夜时间"
                type="range"
                min="0"
                max="23.9"
                step=".1"
                value={environment.hour}
                onChange={(e) =>
                  setEnvironment({ ...environment, hour: +e.target.value })
                }
              />
              <label>
                天气
                <select
                  aria-label="天气"
                  value={environment.weather}
                  onChange={(e) =>
                    setEnvironment({
                      ...environment,
                      weather: e.target.value as WorldEnvironment["weather"],
                    })
                  }
                >
                  <option value="clear">晴朗</option>
                  <option value="mist">薄雾</option>
                  <option value="rain">雨</option>
                </select>
              </label>
              <label>
                昼夜流动
                <input
                  type="checkbox"
                  checked={environment.cycle}
                  onChange={(e) =>
                    setEnvironment({ ...environment, cycle: e.target.checked })
                  }
                />
              </label>
            </>
          )}
          <p>修改画质会重新加载场景。</p>
          {region && <p>{metrics}</p>}
          <a href="/credits.html" target="_blank">
            素材、录音与数据来源 <ExternalLink size={12} />
          </a>
        </div>
      )}
      {!region && (
        <>
          {viewMode === "earth" && (
            <section className="orbit-intro">
              <h1>地球，一直在呼吸。</h1>
              <p>
                The Earth is alive.
                <br />
                Take your time to listen.
              </p>
              {!started ? (
                <button
                  className="start-btn"
                  onClick={() => {
                    void ambient.enterGlobal(setAudioStatus);
                    setStarted(true);
                  }}
                >
                  进入世界 <ArrowRight size={18} />
                </button>
              ) : null}
            </section>
          )}
          {viewMode === "earth" && (
            <div className="map-tools">
              <form className="search-box glass" onSubmit={search}>
                <Search size={16} />
                <input
                  aria-label="搜索地点或纬度经度"
                  placeholder="寻找地点，或输入纬度, 经度"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button aria-label="搜索" type="submit">
                  {searching ? (
                    <LoaderCircle className="spin" size={15} />
                  ) : (
                    <ArrowRight size={16} />
                  )}
                </button>
              </form>
              {searchError && (
                <div className="search-message glass">{searchError}</div>
              )}
              {searchResults.length > 0 && (
                <div className="search-results glass">
                  {searchResults.map((p, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        select(p);
                        void globe.current?.fly(p, 700000);
                      }}
                    >
                      <MapPin size={14} />
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="layer-panel glass">
                <div className="section-label">
                  <Leaf size={14} /> 观察生命 <span>GBIF</span>
                </div>
                <div className="layer-list">
                  {layers.map((l) => (
                    <button
                      className={layer === l.id ? "selected" : ""}
                      key={l.id}
                      onClick={() => setLayer(layer === l.id ? "" : l.id)}
                    >
                      {l.name}
                    </button>
                  ))}
                </div>
                {layer && (
                  <p>
                    观测记录分布 · 不代表种群数量
                    <br />
                    {layer === "marine"
                      ? "海洋图层当前覆盖鲸豚类群。"
                      : "选中地点，可查看当地真实观测。"}
                  </p>
                )}
                <button
                  className={"biome-toggle " + (biomes ? "selected" : "")}
                  onClick={() => setBiomes(!biomes)}
                >
                  生态区域索引 <ChevronDown size={13} />
                </button>
                {biomes && (
                  <div className="biome-list">
                    {biomeRegions.map((b) => (
                      <button
                        key={b.name}
                        onClick={() => {
                          select({
                            ...b,
                            name: b.description + " · " + b.name,
                          });
                          void globe.current?.fly(b, 600000);
                        }}
                      >
                        {b.name}
                        <small>{b.description}</small>
                      </button>
                    ))}
                    <p>代表性地点索引，非全球生态区边界数据。</p>
                  </div>
                )}
              </div>
            </div>
          )}
          {place && (
            <section className="place-panel glass">
              <button
                className="close-place icon-btn"
                onClick={() => {
                  setPlace(null);
                  setTerrain(false);
                }}
                aria-label="取消选择"
              >
                <X size={15} />
              </button>
              <h2>{place.name}</h2>
              <div className="coordinates">
                <MapPin size={12} />
                {coordinate(place.lat, place.lon)}
              </div>
              <p>
                {matched
                  ? matched.description
                  : terrain
                    ? "正在观察所选坐标。此处尚无精细地面场景；滚轮可继续靠近，拖动可环顾。"
                    : "这个坐标可以进入卫星地表观察。精细森林和海底场景，请选择下方精选目的地。"}
              </p>
              <div className="place-actions">
                <button
                  className="primary"
                  disabled={transition}
                  onClick={() => void enter()}
                >
                  {matched
                    ? "走进这片自然"
                    : terrain
                      ? "再次靠近"
                      : "下降到这里"}
                  <ArrowDown size={15} />
                </button>
                <button className="quiet" onClick={observe}>
                  {speciesLoading ? (
                    <LoaderCircle className="spin" size={14} />
                  ) : (
                    <Leaf size={14} />
                  )}{" "}
                  生命记录
                </button>
              </div>
              {terrain && (
                <small className="coverage">精细场景未覆盖 · {mapStatus}</small>
              )}
            </section>
          )}
          {!place && (
            <section
              className={
                "destinations " +
                (viewMode === "life" ? "life-destinations" : "")
              }
            >
              <div className="destination-row">
                {regions.map((r) => (
                  <button
                    className={"destination " + r.kind}
                    title={r.name}
                    aria-label={r.name}
                    key={r.id}
                    disabled={transition}
                    onClick={() => void enter(r)}
                  >
                    <span className="destination-symbol" aria-hidden="true">
                      {r.kind === "ocean" || r.kind === "coast" ? (
                        <Waves size={16} />
                      ) : r.kind === "alpine" ? (
                        <Compass size={16} />
                      ) : (
                        <Leaf size={16} />
                      )}
                    </span>
                    <span className="destination-text">
                      <strong>
                        {
                          {
                            forest: "森林",
                            ocean: "海底",
                            rainforest: "雨林",
                            savanna: "草原",
                            alpine: "高山",
                            wetland: "湿地",
                            desert: "沙漠",
                            coast: "海岸",
                          }[r.kind]
                        }
                      </strong>
                      <span className="sr-only">{r.name}</span>
                    </span>
                    <ArrowRight size={13} />
                  </button>
                ))}
              </div>
            </section>
          )}
          <div className="zoom-controls glass">
            <button
              aria-label="放大地球"
              onClick={() => globe.current?.zoom(0.35)}
            >
              <Plus size={17} />
            </button>
            <button
              aria-label="缩小地球"
              onClick={() => globe.current?.zoom(-0.5)}
            >
              <Minus size={17} />
            </button>
            <button
              aria-label="返回太空"
              onClick={() => {
                setPlace(null);
                globe.current?.home();
              }}
            >
              <Compass size={17} />
            </button>
          </div>
          <footer className="orbit-footer">
            <span>
              <i /> {mapStatus}
            </span>
            <span>
              拖动旋转 <b>·</b> 滚轮缩放 <b>·</b> 点击选择地点
            </span>
          </footer>
        </>
      )}
      {region && (
        <>
          <div className="local-info">
            <button className="back-link" onClick={returnEarth}>
              <ArrowLeft size={14} /> 返回地球 <kbd>ESC</kbd>
            </button>
            <h2>{currentName}</h2>
            <div className="coordinates">
              {region.biome} <span>·</span> {coordinate(region.lat, region.lon)}
            </div>
            <small className="study-note">
              {(region.extent / 1000).toFixed(3)} ×{" "}
              {(region.extent / 1000).toFixed(3)} km ·{" "}
              {region.kind === "ocean" ? "实际水深" : "真实地形"} / 生态重建
            </small>
            <button
              className="route-toggle"
              onClick={() => {
                releasePointer();
                setRoutes(!routes);
              }}
            >
              <Compass size={13} /> {routes ? "收起路线" : "探索路线"}
            </button>
            {routes && (
              <div className="route-panel glass">
                {(explorationSites(region.kind).length
                  ? explorationSites(region.kind)
                  : region.microhabitats.map((name, i) => ({
                      name,
                      x: i === 0 ? 0 : Math.sin(i * 1.8) * 250,
                      z: i === 0 ? 18 : (i % 2 ? 1 : -1) * (300 + i * 210),
                    }))
                ).map((site, i) => (
                  <button
                    key={site.name}
                    onClick={() => {
                      const { x, z } = site;
                      window.dispatchEvent(
                        new CustomEvent("earth:travel", { detail: { x, z } }),
                      );
                      setRoutes(false);
                    }}
                  >
                    <span>{site.name}</span>
                    <small>
                      {i === 0
                        ? "起点"
                        : (Math.hypot(site.x, site.z) / 1000).toFixed(1) +
                          " km"}
                    </small>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="local-bottom">
            <div className="movement glass">
              {region.modes.map((m) => (
                <button
                  key={m}
                  className={mode === m ? "selected" : ""}
                  onClick={() => setMode(m)}
                >
                  {m === "walk" ? (
                    <Footprints size={16} />
                  ) : m === "cycle" ? (
                    <Bike size={17} />
                  ) : (
                    <Waves size={17} />
                  )}{" "}
                  {m === "walk" ? "徒步" : m === "cycle" ? "骑行" : "潜水"}
                </button>
              ))}
            </div>
            <div className="control-hint">
              点击或拖动环顾 <span>·</span> <kbd>W A S D</kbd> 移动{" "}
              <span>·</span> <kbd>SHIFT</kbd> 加速 <span>·</span> <kbd>F</kbd>
              /右键 聚焦观察 <span>·</span> <kbd>TAB</kbd> 鼠标
              {mode === "dive" && (
                <>
                  {" "}
                  <span>·</span> <kbd>Q</kbd> 下潜 <kbd>E</kbd> 上浮
                </>
              )}
            </div>
          </div>
          {focusMode && <div className="focus-vignette" aria-hidden="true" />}
          <div
            className={"focus-reticle " + (obsTarget ? "locked " : "") + (focusMode ? "zoomed" : "")}
            aria-hidden="true"
          />
          {obsTarget && (
            <div className="observation-pill glass">
              <div className="obs-head">
                <strong>{obsTarget.name}</strong>
                <span>{obsTarget.distance.toFixed(1)} m</span>
              </div>
              <em>
                {obsTarget.latin} · {obsTarget.behavior}
              </em>
              <button
                className="obs-log-btn"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("earth:log-sighting"))
                }
              >
                {(sightings[region.id] || []).includes(obsTarget.key)
                  ? "已收录至野外笔记 ✓"
                  : "按 SPACE 记录发现"}
              </button>
            </div>
          )}
          {sightingToast && (
            <div className="sighting-toast glass" role="status">
              {sightingToast}
            </div>
          )}
          {(region.kind === "forest" || region.kind === "ocean") && (
            <div className="field-counter glass">
              野外观察已收录{" "}
              <strong>{(sightings[region.id] || []).length}</strong> /{" "}
              {region.kind === "forest" ? 5 : 5} 类生灵
            </div>
          )}
          <button className="discovery glass" onClick={observe}>
            <span className="discovery-symbol">
              <Leaf size={19} />
            </span>
            <span>
              <strong>
                {discoveryRecord
                  ? chinese[discoveryRecord.scientificName] ||
                    discoveryRecord.vernacularName ||
                    discoveryRecord.scientificName
                  : "观察这里的生命"}
              </strong>
              <em>附近观测记录</em>
            </span>
            <ArrowRight size={16} />
          </button>
          <a
            className="audio-caption"
            href="/credits.html#recordings"
            target="_blank"
            rel="noreferrer"
            title={region.recording}
          >
            <AudioLines size={13} />
            <span>
              {audioStatus.includes("不可用") ? audioStatus : "录音来源"}
            </span>
          </a>
        </>
      )}
      <div
        className={"sound-control glass " + (!region ? "on-globe" : "")}
        title={
          !region ? "真实自然录音选编 · 浏览声景，并非当前坐标实录" : undefined
        }
      >
        {!region && (
          <a
            className="icon-btn"
            href="/credits.html#recordings"
            target="_blank"
            rel="noreferrer"
            aria-label="浏览声景录音来源"
          >
            <AudioLines size={13} />
          </a>
        )}
        <button
          className="icon-btn"
          aria-label={muted ? "开启声音" : "静音"}
          onClick={() => {
            ambient.unlock();
            ambient.mute();
            setMuted(ambient.muted);
          }}
        >
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <input
          aria-label="自然声音总音量"
          type="range"
          min="0"
          max="1"
          step=".01"
          value={volume}
          onChange={(e) => {
            const v = +e.target.value;
            setVolume(v);
            ambient.setVolume(v);
          }}
        />
        <span>{Math.round(volume * 100)}</span>
      </div>
      {journal && (
        <aside className="journal glass">
          <div className="section-label">
            <Leaf size={15} /> 地方生命志
            <button
              className="icon-btn"
              onClick={() => {
                setJournal(false);
                setSelectedSpecies(null);
              }}
            >
              <X size={18} />
            </button>
          </div>
          <h2>{place?.name}</h2>
          <p>
            附近约 0.7°
            范围内的公开观测记录。记录不等于当前在场，也不代表实际种群数量。
          </p>
          <div className="journal-status">
            {speciesLoading
              ? "正在查询 GBIF…"
              : offline
                ? "网络不可用 · 显示本地 GBIF 快照"
                : `GBIF · ${species.length} 条记录 / ${unique.length} 个分类单元`}
          </div>
          {!speciesLoading && unique.length === 0 && (
            <p>这里暂未取得记录。可以切换观察类别或选择其他地点。</p>
          )}
          <div className="species-list">
            {unique.map((s) => (
              <button key={s.key} onClick={() => setSelectedSpecies(s)}>
                <span className="species-leaf">
                  <Leaf size={17} />
                </span>
                <span>
                  <strong>
                    {chinese[s.scientificName] ||
                      s.vernacularName ||
                      s.scientificName}
                  </strong>
                  <em>{s.scientificName}</em>
                  <small>
                    {s.eventDate?.slice(0, 10) || "日期未提供"} ·{" "}
                    {s.basisOfRecord || "公开记录"}
                  </small>
                </span>
                <ArrowRight size={14} />
              </button>
            ))}
          </div>
          <a
            className="source-link"
            target="_blank"
            rel="noreferrer"
            href="https://www.gbif.org/occurrence/search"
          >
            GBIF.org · 数据提供者保有各记录许可 <ExternalLink size={12} />
          </a>
        </aside>
      )}
      {selectedSpecies && (
        <div className="modal-shade" onClick={() => setSelectedSpecies(null)}>
          <article
            className="species-modal glass"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close icon-btn"
              onClick={() => setSelectedSpecies(null)}
            >
              <X size={20} />
            </button>
            {specimen.localPhoto ? (
              <img src={specimen.localPhoto} alt={specimen.scientificName} />
            ) : photo ? (
              <img
                src={photo.identifier}
                onError={(e) => {
                  e.currentTarget.hidden = true;
                }}
                alt={specimen.scientificName}
              />
            ) : (
              <div className="specimen-empty">
                <Leaf size={45} />
                <small>这条观测未附可展示照片</small>
              </div>
            )}
            <div className="species-body">
              {photo && (
                <small className="photo-credit">
                  照片：
                  {photo.creator ||
                    photo.rightsHolder ||
                    specimen.recordedBy ||
                    "见原始观测署名"}{" "}
                  ·{" "}
                  <a href={photo.license} target="_blank" rel="noreferrer">
                    {photo.license?.includes("/publicdomain/zero/")
                      ? "CC0"
                      : "CC BY"}
                  </a>
                </small>
              )}
              <h2>
                {chinese[specimen.scientificName] ||
                  specimen.vernacularName ||
                  specimen.scientificName}
              </h2>
              <i>{specimen.scientificName}</i>
              <p>
                来自附近的真实公开观测。{region?.biome || "所属生态系统未判定"}
                参考物种；此记录不证明你眼前的模型就是该物种个体。
              </p>
              <dl>
                <dt>观测时间</dt>
                <dd>{specimen.eventDate || "未提供"}</dd>
                <dt>观测坐标</dt>
                <dd>
                  {specimen.decimalLatitude != null
                    ? coordinate(
                        specimen.decimalLatitude,
                        specimen.decimalLongitude!,
                      )
                    : "未提供"}
                </dd>
                <dt>记录来源</dt>
                <dd>{specimen.datasetName || "GBIF 数据发布者"}</dd>
                <dt>记录许可</dt>
                <dd>{specimen.license || "见原始记录"}</dd>
                <dt>声音录音</dt>
                <dd>
                  {specimen.scientificName === "Megaptera novaeangliae"
                    ? "有 · NOAA 真实座头鲸录音"
                    : "未绑定物种个体录音"}
                </dd>
              </dl>
              <a
                target="_blank"
                rel="noreferrer"
                href={`https://www.gbif.org/occurrence/${specimen.key}`}
              >
                查看原始观测与照片署名 <ExternalLink size={13} />
              </a>
            </div>
          </article>
        </div>
      )}
      {transition && (
        <div
          className={"transition " + (region && !ready ? "loading-scene" : "")}
        >
          <div>
            <div className="loader-orbit">
              <Earth size={26} />
            </div>
            <h2>
              {region ? "自然，正在你身边展开。" : "向着大地，慢慢下降。"}
            </h2>
            <p>{progress}</p>
            <button className="quiet" onClick={returnEarth}>
              返回地球
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

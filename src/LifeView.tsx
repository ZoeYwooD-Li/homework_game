import { useEffect, useMemo, useState } from "react";
import {
  Leaf,
  X,
  MapPin,
  Search,
  AudioLines,
  LoaderCircle,
  ExternalLink,
} from "lucide-react";
import {
  lifeCategories,
  lifeRegions,
  getLifeStats,
  groupLifeSpecies,
  filterLifeRecords,
  fetchSpeciesDistribution,
  type LifeObservation,
  type LifeCategory,
  type LifeRegionId,
  type LifeSpecies,
} from "./lifeData";
import type { LifePick } from "./LifeLayer";
import { coordinate, chinese } from "./data";
import type { Place } from "./Globe";
export type LifeFilter = {
  categories: LifeCategory[];
  regions: LifeRegionId[];
};
export function LifeStats({
  records,
  filtered,
}: {
  records: LifeObservation[];
  filtered: LifeObservation[];
}) {
  const stats = useMemo(() => getLifeStats(records), [records]);
  return (
    <div className="life-stats" aria-label="生命样本统计">
      <div>
        <strong>{stats.speciesCount.toLocaleString()}</strong>
        <span>收录物种</span>
      </div>
      <div>
        <strong>{stats.plants.toLocaleString()}</strong>
        <span>植物种</span>
      </div>
      <div>
        <strong>{stats.animals.toLocaleString()}</strong>
        <span>动物种</span>
      </div>
      <div>
        <strong>{stats.marine.toLocaleString()}</strong>
        <span>海洋种</span>
      </div>
      <div className="stat-records">
        <strong>{filtered.length.toLocaleString()}</strong>
        <span>筛选内观测记录</span>
      </div>
    </div>
  );
}
export function LifeFilters({
  filter,
  onChange,
  loading,
  error,
}: {
  filter: LifeFilter;
  onChange: (f: LifeFilter) => void;
  loading: boolean;
  error: string;
}) {
  const [toggle, setToggle] = useState(false);
  function category(id: LifeCategory) {
    onChange({
      ...filter,
      categories: filter.categories.includes(id)
        ? filter.categories.filter((x) => x !== id)
        : [...filter.categories, id],
    });
  }
  return (
    <div className="life-filters glass">
      <div className="section-label">
        <Leaf size={15} />
        生命分布{loading && <LoaderCircle size={14} className="spin" />}
      </div>
      <div className="life-category-grid">
        <button
          className={!filter.categories.length ? "active" : ""}
          onClick={() => onChange({ ...filter, categories: [] })}
        >
          全部生命
        </button>
        {lifeCategories.map((c) => (
          <button
            key={c.id}
            className={filter.categories.includes(c.id) ? "active" : ""}
            onClick={() => category(c.id)}
            aria-pressed={filter.categories.includes(c.id)}
          >
            <i style={{ background: c.color }} />
            {c.label}
          </button>
        ))}
      </div>
      <button
        className="region-filter-toggle"
        onClick={() => setToggle(!toggle)}
      >
        区域
        <span>
          {filter.regions.length
            ? filter.regions
                .map((id) => lifeRegions.find((r) => r.id === id)?.label)
                .join("、")
            : "全球"}
        </span>
      </button>
      {toggle && (
        <div className="life-region-grid">
          <button
            className={!filter.regions.length ? "active" : ""}
            onClick={() => onChange({ ...filter, regions: [] })}
          >
            全球
          </button>
          {lifeRegions.map((r) => (
            <button
              key={r.id}
              className={filter.regions.includes(r.id) ? "active" : ""}
              onClick={() =>
                onChange({
                  ...filter,
                  regions: filter.regions.includes(r.id)
                    ? filter.regions.filter((x) => x !== r.id)
                    : [...filter.regions, r.id],
                })
              }
              aria-pressed={filter.regions.includes(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
      <small>{error || "GBIF · 分层采样记录，非实际种群数量"}</small>
    </div>
  );
}
export function LifeInspector({
  pick,
  allRecords,
  onClose,
  onPlace,
  onDistribution,
  onFocusRegion,
  focusName,
  onResetDistribution,
}: {
  pick: LifePick | null;
  allRecords: LifeObservation[];
  onClose: () => void;
  onPlace: (p: Place) => void;
  onDistribution: (
    records: LifeObservation[],
    key: number,
    name: string,
  ) => void;
  onFocusRegion: (p: Place, height?: number) => void;
  focusName: string;
  onResetDistribution: () => void;
}) {
  const [selected, setSelected] = useState<LifeSpecies | null>(null),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState(""),
    [message, setMessage] = useState("");
  const options = useMemo(() => groupLifeSpecies(pick?.records || []), [pick]);
  useEffect(() => {
    setSelected(pick?.kind === "observation" ? options[0] || null : null);
    setMessage("");
  }, [pick]);
  const active = selected;
  const photo = active?.photo;
  const display = options.filter((s) =>
    (s.scientificName + (s.chineseName || ""))
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  async function distribution() {
    if (!active) return;
    setBusy(true);
    setMessage("");
    try {
      const d = await fetchSpeciesDistribution(active.speciesKey, allRecords);
      onDistribution(
        d.records,
        active.speciesKey,
        active.chineseName || active.scientificName,
      );
      setMessage(
        d.offline
          ? "本地已收录分布"
          : `${d.records.length} 个有效坐标${d.availableRecordCount != null ? " · GBIF 可检索 " + d.availableRecordCount.toLocaleString() + " 条记录" : ""}`,
      );
    } catch {
      setMessage("暂无法取得更多坐标，保留本地分布。");
    } finally {
      setBusy(false);
    }
  }
  if (!pick && !focusName) return null;
  return (
    <aside className="life-inspector glass">
      <button
        className="icon-btn life-close"
        onClick={onClose}
        aria-label="关闭生命资料"
      >
        <X size={17} />
      </button>
      {focusName && (
        <div className="distribution-banner">
          <span>{focusName} · 全球分布</span>
          <button onClick={onResetDistribution}>显示全部</button>
        </div>
      )}
      {active ? (
        <>
          {(active.localPhoto || photo?.identifier) && (
            <figure>
              <img
                src={active.localPhoto || photo!.identifier}
                alt={active.scientificName}
                onError={(e) => {
                  e.currentTarget.parentElement!.hidden = true;
                }}
              />
              <figcaption>
                {photo?.creator || photo?.rightsHolder || "原始观测者"} ·{" "}
                <a href={photo?.license} target="_blank" rel="noreferrer">
                  {photo?.license?.includes("/zero/") ? "CC0" : "CC BY"}
                </a>
              </figcaption>
            </figure>
          )}
          <div className="life-species-body">
            <button className="small-link" onClick={() => setSelected(null)}>
              附近物种
            </button>
            <h2>{active.chineseName || active.scientificName}</h2>
            {active.chineseName && <em>{active.scientificName}</em>}
            <div className="life-category-tags">
              {active.categories.map((id) => (
                <span
                  key={id}
                  style={{
                    color: lifeCategories.find((c) => c.id === id)?.color,
                  }}
                >
                  {lifeCategories.find((c) => c.id === id)?.label}
                </span>
              ))}
            </div>
            <p>{active.habitat}</p>
            <dl>
              <dt>区域</dt>
              <dd>
                {active.countries.slice(0, 4).join("、") ||
                  active.continents.join("、") ||
                  "见观测坐标"}
              </dd>
              <dt>视图中记录</dt>
              <dd>{active.recordCount} 条 · 非种群数</dd>
              <dt>声音</dt>
              <dd>
                {active.hasRecording ? "有可追溯真实录音" : "未绑定物种录音"}
              </dd>
            </dl>
            <div className="life-card-actions">
              <button
                className="primary"
                onClick={() => void distribution()}
                disabled={busy}
              >
                {busy ? (
                  <LoaderCircle size={14} className="spin" />
                ) : (
                  <Leaf size={14} />
                )}
                全球分布
              </button>
              <button
                className="quiet"
                onClick={() => {
                  const p = active.records[0];
                  onPlace({
                    name:
                      (active.chineseName || active.scientificName) +
                      " · 观测地",
                    lat: p.decimalLatitude,
                    lon: p.decimalLongitude,
                  });
                }}
              >
                <MapPin size={14} />
                前往观测地
              </button>
            </div>
            {message && <small className="life-message">{message}</small>}
            <a
              className="source-link"
              href={active.records[0].sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              GBIF · 原始记录与数据发布者 <ExternalLink size={12} />
            </a>
          </div>
        </>
      ) : pick ? (
        <>
          <div className="life-cluster-head">
            <h2>{pick.speciesCount} 种生命</h2>
            <p>
              {pick.count} 条观测 · {coordinate(pick.lat, pick.lon)}
            </p>
            <button
              className="quiet"
              onClick={() =>
                onFocusRegion(
                  { name: "生命观测区域", lat: pick.lat, lon: pick.lon },
                  900000,
                )
              }
            >
              靠近这个区域
            </button>
          </div>
          {options.length > 8 && (
            <div className="life-search">
              <Search size={14} />
              <input
                placeholder="在这片区域寻找物种"
                aria-label="搜索此区域物种"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}
          <div className="life-species-list">
            {display.slice(0, 60).map((s) => (
              <button key={s.speciesKey} onClick={() => setSelected(s)}>
                <span
                  className="life-species-dot"
                  style={{
                    background: lifeCategories.find((c) => c.id === s.category)
                      ?.color,
                  }}
                />
                <span>
                  <strong>{s.chineseName || s.scientificName}</strong>
                  {s.chineseName && <em>{s.scientificName}</em>}
                </span>
                <small>{s.recordCount}</small>
              </button>
            ))}
          </div>
          <small className="life-record-note">
            位置是观测坐标或其聚合符号，不代表此刻在场的真实个体。
          </small>
        </>
      ) : null}
    </aside>
  );
}

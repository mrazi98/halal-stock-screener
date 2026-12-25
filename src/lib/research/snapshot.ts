import fs from "node:fs";
import path from "node:path";
import { screenStock } from "@/lib/screen/apply";
import { DEFAULT_FILTERS } from "@/lib/screen/defaults";
import { getSampleUniverse, sampleAsOf } from "@/lib/data/materialize";
import type { ScreenedStock, UniversePayload } from "@/lib/screen/types";
import { asOfDate, defaultResearchPaths, ensureDir, type ResearchPaths } from "./paths";
import type { CompactScreenedName, WeeklySnapshot } from "./types";

function finite(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}

export function compactName(row: ScreenedStock): CompactScreenedName {
  return {
    symbol: row.symbol,
    name: row.name,
    market: row.market,
    exchange: row.exchange,
    tvSymbol: row.tvSymbol,
    sector: row.sector,
    industry: row.industry,
    passes: row.passes,
    shariah: row.shariah.status,
    quality: row.quality.status,
    trend: row.trend.status,
    debtToMcap: finite(row.shariah.debtToMcap),
    cashToMcap: finite(row.shariah.cashToMcap),
    receivablesToMcap: finite(row.shariah.receivablesToMcap),
    qualityScore: finite(row.quality.score),
    marketCap: finite(row.marketCap),
  };
}

export function compactSnapshotFromUniverse(
  stocks: UniversePayload["stocks"],
  asOf: string,
  source: UniversePayload["source"],
): WeeklySnapshot {
  return {
    asOf,
    source,
    names: stocks.map((stock) => compactName(screenStock(stock, DEFAULT_FILTERS))),
  };
}

export function shortlistOf(snapshot: WeeklySnapshot): CompactScreenedName[] {
  return snapshot.names.filter((row) => row.passes);
}

export function readUniverseCache(paths: ResearchPaths = defaultResearchPaths()): UniversePayload | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(paths.universeCachePath, "utf8")) as UniversePayload;
    if (!parsed?.stocks?.length || !parsed.asOf) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function sampleUniversePayload(): UniversePayload {
  return {
    source: "sample",
    asOf: sampleAsOf(),
    liveQuoteCount: 0,
    stocks: getSampleUniverse(),
    warning: "No saved scan; using bundled sample snapshots.",
    scan: null,
  };
}

/** CLI and tests: never start a live exchange scan. */
export function loadLocalUniverse(paths: ResearchPaths = defaultResearchPaths()): UniversePayload {
  return readUniverseCache(paths) ?? sampleUniversePayload();
}

export function loadBundledPrior(paths: ResearchPaths = defaultResearchPaths()): WeeklySnapshot {
  const parsed = JSON.parse(fs.readFileSync(paths.bundledPriorPath, "utf8")) as WeeklySnapshot;
  if (!parsed?.asOf || !Array.isArray(parsed.names)) {
    throw new Error("Bundled prior snapshot is missing asOf or names");
  }
  return parsed;
}

function snapshotFile(dir: string, asOf: string): string {
  return path.join(dir, `weekly-${asOfDate(asOf)}.json`);
}

export function snapshotIsUsable(snapshot: WeeklySnapshot | null | undefined): snapshot is WeeklySnapshot {
  return Boolean(snapshot?.asOf && Array.isArray(snapshot.names) && snapshot.names.length > 0);
}

export function universeReadyForSnapshot(payload: UniversePayload): boolean {
  if (!payload.stocks.length) return false;
  const stage = payload.scan?.stage;
  if (stage && stage !== "ready" && stage !== "error") return false;
  return true;
}

export function persistWeeklySnapshot(
  payload: UniversePayload,
  paths: ResearchPaths = defaultResearchPaths(),
): WeeklySnapshot {
  const snapshot = compactSnapshotFromUniverse(payload.stocks, payload.asOf, payload.source);
  if (!snapshotIsUsable(snapshot) || !universeReadyForSnapshot(payload)) return snapshot;
  const dir = ensureDir(paths.snapshotDir);
  fs.writeFileSync(snapshotFile(dir, snapshot.asOf), `${JSON.stringify(snapshot)}\n`);
  return snapshot;
}

export function listCachedSnapshots(paths: ResearchPaths = defaultResearchPaths()): WeeklySnapshot[] {
  let files: string[] = [];
  try {
    files = fs.readdirSync(paths.snapshotDir).filter((name) => name.endsWith(".json"));
  } catch {
    return [];
  }
  const snapshots: WeeklySnapshot[] = [];
  for (const name of files) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(path.join(paths.snapshotDir, name), "utf8"),
      ) as WeeklySnapshot;
      if (snapshotIsUsable(parsed)) snapshots.push(parsed);
    } catch {
      // Skip a corrupt cache file.
    }
  }
  return snapshots.sort((a, b) => b.asOf.localeCompare(a.asOf) || asOfDate(b.asOf).localeCompare(asOfDate(a.asOf)));
}

export function loadPreviousSnapshot(
  latest: WeeklySnapshot,
  paths: ResearchPaths = defaultResearchPaths(),
): { snapshot: WeeklySnapshot; source: "cache" | "bundled" } {
  const latestDay = asOfDate(latest.asOf);
  const cached = listCachedSnapshots(paths).find((row) => asOfDate(row.asOf) !== latestDay);
  if (cached) return { snapshot: cached, source: "cache" };
  return { snapshot: loadBundledPrior(paths), source: "bundled" };
}

export function latestOrBuildSnapshot(
  payload: UniversePayload,
  paths: ResearchPaths = defaultResearchPaths(),
): WeeklySnapshot {
  const built = compactSnapshotFromUniverse(payload.stocks, payload.asOf, payload.source);
  const sameDay = listCachedSnapshots(paths).find((row) => asOfDate(row.asOf) === asOfDate(built.asOf));
  return sameDay ?? built;
}

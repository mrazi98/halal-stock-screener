import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type ResearchPaths = {
  snapshotDir: string;
  briefDir: string;
  bundledPriorPath: string;
  universeCachePath: string;
};

const BUNDLED_PRIOR = path.join("data", "samples", "weekly-snapshot-prior.json");

export function defaultResearchPaths(cwd = process.cwd()): ResearchPaths {
  const cacheRoot = path.join(cwd, "data", "cache");
  return {
    snapshotDir: path.join(cacheRoot, "weekly-snapshots"),
    briefDir: path.join(cacheRoot, "briefs"),
    bundledPriorPath: path.join(cwd, BUNDLED_PRIOR),
    universeCachePath: path.join(cacheRoot, "universe.json"),
  };
}

export function ensureDir(dir: string): string {
  try {
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    const fallback = path.join(os.tmpdir(), "stock-screener", path.basename(dir));
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

export function asOfDate(iso: string): string {
  const stamp = new Date(iso);
  if (Number.isNaN(stamp.getTime())) return "unknown";
  return stamp.toISOString().slice(0, 10);
}

export function safeSymbol(symbol: string): string {
  return symbol.replace(/[^A-Za-z0-9._-]/g, "_");
}

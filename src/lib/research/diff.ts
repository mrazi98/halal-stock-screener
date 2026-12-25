import type { GateStatus } from "@/lib/screen/types";
import type {
  AddedName,
  BorderlineShariahName,
  CompactScreenedName,
  DroppedName,
  GateName,
  ShortlistDiff,
  WeeklySnapshot,
} from "./types";

function passingNames(snapshot: WeeklySnapshot): CompactScreenedName[] {
  return snapshot.names.filter((row) => row.passes);
}

const GATES: GateName[] = ["shariah", "quality", "trend"];

/** Default filters keep borderline names off the shortlist. */
export function gateBlocks(status: GateStatus): boolean {
  return status !== "pass";
}

export function flippedGates(
  previous: CompactScreenedName,
  current: CompactScreenedName | undefined,
): GateName[] {
  if (!current) return [];
  return GATES.filter((gate) => !gateBlocks(previous[gate]) && gateBlocks(current[gate]));
}

function bySymbol(names: CompactScreenedName[]): Map<string, CompactScreenedName> {
  return new Map(names.map((row) => [row.symbol, row]));
}

function gateRecord(row: CompactScreenedName): Record<GateName, GateStatus> {
  return { shariah: row.shariah, quality: row.quality, trend: row.trend };
}

export function diffShortlists(
  latest: WeeklySnapshot,
  previous: WeeklySnapshot,
  previousSource: ShortlistDiff["previousSource"] = "bundled",
): ShortlistDiff {
  const latestBySymbol = bySymbol(latest.names);
  const previousShortlist = passingNames(previous);
  const latestShortlist = passingNames(latest);
  const latestPass = new Set(latestShortlist.map((row) => row.symbol));
  const previousPass = new Set(previousShortlist.map((row) => row.symbol));

  const newly_added: AddedName[] = latestShortlist
    .filter((row) => !previousPass.has(row.symbol))
    .map((row) => ({
      symbol: row.symbol,
      name: row.name,
      market: row.market,
      shariah: row.shariah,
      quality: row.quality,
      trend: row.trend,
    }));

  const dropped: DroppedName[] = previousShortlist
    .filter((row) => !latestPass.has(row.symbol))
    .map((row) => {
      const current = latestBySymbol.get(row.symbol);
      return {
        symbol: row.symbol,
        name: row.name,
        market: row.market,
        flippedGates: flippedGates(row, current),
        previous: gateRecord(row),
        current: current ? gateRecord(current) : null,
      };
    });

  const borderline_shariah: BorderlineShariahName[] = latest.names
    .filter((row) => row.shariah === "borderline")
    .map((row) => ({
      symbol: row.symbol,
      name: row.name,
      market: row.market,
      passes: row.passes,
      debtToMcap: row.debtToMcap,
      cashToMcap: row.cashToMcap,
      receivablesToMcap: row.receivablesToMcap,
    }));

  newly_added.sort((a, b) => a.symbol.localeCompare(b.symbol));
  dropped.sort((a, b) => a.symbol.localeCompare(b.symbol));
  borderline_shariah.sort((a, b) => a.symbol.localeCompare(b.symbol));

  return {
    latestAsOf: latest.asOf,
    previousAsOf: previous.asOf,
    previousSource,
    newly_added,
    dropped,
    borderline_shariah,
  };
}

export type DiffFlag = "new" | "dropped" | "borderline";

export function flagsBySymbol(diff: ShortlistDiff): Record<string, DiffFlag[]> {
  const flags: Record<string, DiffFlag[]> = {};
  function add(symbol: string, flag: DiffFlag) {
    const list = flags[symbol] ?? [];
    if (!list.includes(flag)) list.push(flag);
    flags[symbol] = list;
  }
  for (const row of diff.newly_added) add(row.symbol, "new");
  for (const row of diff.dropped) add(row.symbol, "dropped");
  for (const row of diff.borderline_shariah) add(row.symbol, "borderline");
  return flags;
}

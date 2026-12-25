import type { UniversePayload } from "@/lib/screen/types";
import { buildTickerBrief, findStock } from "./brief";
import { digestBriefSymbols, renderWeeklyDigest } from "./digest";
import { diffShortlists } from "./diff";
import { llmConfigFromEnv } from "./llm";
import { defaultResearchPaths, type ResearchPaths } from "./paths";
import {
  compactSnapshotFromUniverse,
  listCachedSnapshots,
  loadLocalUniverse,
  loadPreviousSnapshot,
  persistWeeklySnapshot,
  universeReadyForSnapshot,
} from "./snapshot";
import type { ShortlistDiff, TickerBriefResponse } from "./types";

export function currentSnapshot(payload: UniversePayload, persist: boolean, paths?: ResearchPaths) {
  const resolved = paths ?? defaultResearchPaths();
  if (universeReadyForSnapshot(payload)) {
    return persist && payload.stocks.length > 0
      ? persistWeeklySnapshot(payload, resolved)
      : compactSnapshotFromUniverse(payload.stocks, payload.asOf, payload.source);
  }
  return (
    listCachedSnapshots(resolved)[0] ??
    compactSnapshotFromUniverse(payload.stocks, payload.asOf, payload.source)
  );
}

export function shortlistDiffFor(
  payload: UniversePayload,
  options?: { persist?: boolean; paths?: ResearchPaths },
): ShortlistDiff {
  const paths = options?.paths ?? defaultResearchPaths();
  const latest = currentSnapshot(payload, options?.persist !== false, paths);
  const previous = loadPreviousSnapshot(latest, paths);
  return diffShortlists(latest, previous.snapshot, previous.source);
}

export async function runWeeklyDigest(options?: {
  noLlm?: boolean;
  persist?: boolean;
  paths?: ResearchPaths;
  payload?: UniversePayload;
  env?: Record<string, string | undefined>;
}): Promise<{ markdown: string; diff: ShortlistDiff; briefs: TickerBriefResponse[] }> {
  const paths = options?.paths ?? defaultResearchPaths();
  const payload = options?.payload ?? loadLocalUniverse(paths);
  const latest = currentSnapshot(payload, options?.persist !== false, paths);
  const previous = loadPreviousSnapshot(latest, paths);
  const diff = diffShortlists(latest, previous.snapshot, previous.source);
  const symbols = digestBriefSymbols(diff);
  const config = options?.noLlm ? null : llmConfigFromEnv(options?.env ?? process.env);
  const briefs: TickerBriefResponse[] = [];
  for (const symbol of symbols) {
    const stock = findStock(payload.stocks, symbol);
    if (!stock) continue;
    briefs.push(
      await buildTickerBrief(stock, {
        asOf: payload.asOf,
        noLlm: options?.noLlm || !config,
        fetchContext: Boolean(config) && !options?.noLlm,
        paths,
        env: options?.env,
        llmConfig: config,
      }),
    );
  }
  return {
    markdown: renderWeeklyDigest({ latest, diff, briefs }),
    diff,
    briefs,
  };
}

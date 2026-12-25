import fs from "node:fs";
import path from "node:path";
import { screenStock } from "@/lib/screen/apply";
import { DEFAULT_FILTERS } from "@/lib/screen/defaults";
import type { StockSnapshot } from "@/lib/screen/types";
import { fetchCompanyContext } from "./context";
import { deterministicBrief } from "./fallback";
import { llmConfigFromEnv, requestQualitativeBrief, type LlmConfig } from "./llm";
import { asOfDate, defaultResearchPaths, ensureDir, safeSymbol, type ResearchPaths } from "./paths";
import { validateQualitativeBrief } from "./schema";
import type { QualitativeBrief, TickerBriefResponse } from "./types";

export type BriefOptions = {
  asOf: string;
  noLlm?: boolean;
  fetchContext?: boolean;
  paths?: ResearchPaths;
  env?: Record<string, string | undefined>;
  llmConfig?: LlmConfig | null;
};

function briefCacheFile(symbol: string, asOf: string, paths: ResearchPaths): string {
  return path.join(ensureDir(paths.briefDir), `${safeSymbol(symbol)}__${asOfDate(asOf)}.json`);
}

export function readCachedBrief(
  symbol: string,
  asOf: string,
  paths: ResearchPaths = defaultResearchPaths(),
): QualitativeBrief | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(briefCacheFile(symbol, asOf, paths), "utf8")) as unknown;
    const body = validateQualitativeBrief(parsed);
    if (!body) return null;
    const record = parsed as { source?: string; model?: string; warning?: string };
    return {
      ...body,
      source: "cache",
      model: typeof record.model === "string" ? record.model : undefined,
      warning: typeof record.warning === "string" ? record.warning : undefined,
    };
  } catch {
    return null;
  }
}

export function writeCachedBrief(
  symbol: string,
  asOf: string,
  brief: QualitativeBrief,
  paths: ResearchPaths = defaultResearchPaths(),
): void {
  const stored = { ...brief, cachedAt: new Date().toISOString() };
  fs.writeFileSync(briefCacheFile(symbol, asOf, paths), `${JSON.stringify(stored)}\n`);
}

function gatesOf(stock: StockSnapshot) {
  const screened = screenStock(stock, DEFAULT_FILTERS);
  return {
    screened,
    facts: {
      shariah: screened.shariah,
      quality: screened.quality,
      trend: screened.trend,
      passes: screened.passes,
    },
  };
}

export async function buildTickerBrief(
  stock: StockSnapshot,
  options: BriefOptions,
): Promise<TickerBriefResponse> {
  const paths = options.paths ?? defaultResearchPaths();
  const { screened, facts } = gatesOf(stock);
  const cached = readCachedBrief(stock.symbol, options.asOf, paths);
  if (cached) {
    return {
      symbol: stock.symbol,
      name: stock.name,
      asOf: options.asOf,
      gates: facts,
      brief: cached,
    };
  }

  const fallback = deterministicBrief(screened);
  const config = options.noLlm
    ? null
    : (options.llmConfig ?? llmConfigFromEnv(options.env ?? process.env));

  if (!config) {
    writeCachedBrief(stock.symbol, options.asOf, fallback, paths);
    return {
      symbol: stock.symbol,
      name: stock.name,
      asOf: options.asOf,
      gates: facts,
      brief: fallback,
    };
  }

  try {
    const context =
      options.fetchContext === false ? null : await fetchCompanyContext(stock.symbol).catch(() => null);
    const body = await requestQualitativeBrief(screened, context, config);
    const brief: QualitativeBrief = {
      ...body,
      source: "llm",
      model: `${config.provider}:${config.model}`,
    };
    writeCachedBrief(stock.symbol, options.asOf, brief, paths);
    return {
      symbol: stock.symbol,
      name: stock.name,
      asOf: options.asOf,
      gates: facts,
      brief,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "LLM failed";
    const brief: QualitativeBrief = {
      ...fallback,
      warning: `${message}. Using the deterministic brief.`,
    };
    writeCachedBrief(stock.symbol, options.asOf, brief, paths);
    return {
      symbol: stock.symbol,
      name: stock.name,
      asOf: options.asOf,
      gates: facts,
      brief,
    };
  }
}

export function findStock(stocks: StockSnapshot[], rawSymbol: string): StockSnapshot | null {
  const needle = decodeURIComponent(rawSymbol).trim();
  if (!needle) return null;
  const upper = needle.toUpperCase();
  return (
    stocks.find((row) => row.symbol.toUpperCase() === upper) ??
    stocks.find((row) => row.symbol.replace(/\.NS$/i, "").toUpperCase() === upper) ??
    null
  );
}

import { evaluateQuality } from "./fundamentals";
import { evaluateTrend } from "./minervini";
import { evaluateShariah } from "./shariah";
import type {
  GateStatus,
  ScreenedStock,
  ScreenFilters,
  StockSnapshot,
} from "./types";

export function meetsMinSize(stock: StockSnapshot, filters: ScreenFilters): boolean {
  if (!filters.requireMinSize) return true;
  if (!(stock.marketCap > 0)) return false;
  if (stock.market === "IN") return stock.marketCap >= filters.minMarketCapInr;
  return stock.marketCap >= filters.minMarketCapUsd;
}

function allowed(status: GateStatus, includeBorderline: boolean): boolean {
  if (status === "pass") return true;
  if (status === "borderline") return includeBorderline;
  return false;
}

export function screenStock(
  stock: StockSnapshot,
  filters: ScreenFilters,
): ScreenedStock {
  const shariah = evaluateShariah(stock, filters);
  const quality = evaluateQuality(stock, filters);
  const trend = evaluateTrend(stock, filters);

  const shariahOk = !filters.requireShariah || allowed(shariah.status, filters.includeBorderline);
  const qualityOk = !filters.requireQuality || allowed(quality.status, filters.includeBorderline);
  const alreadyChecked =
    filters.hideAlreadyGood &&
    filters.requireQuality &&
    filters.qualityMode === "not-bad" &&
    allowed(
      evaluateQuality(stock, { ...filters, qualityMode: "good" }).status,
      filters.includeBorderline,
    );
  const trendOk = !filters.requireTrend || allowed(trend.status, filters.includeBorderline);
  const marketOk = filters.market === "both" || stock.market === filters.market;
  const sizeOk = meetsMinSize(stock, filters);

  const shariahComfort =
    1 -
    Math.max(
      0,
      Math.max(shariah.debtToMcap, shariah.cashToMcap) / Math.max(filters.maxDebtToMcap, 0.01) -
        0.2,
    ) /
      1.2;

  const rankScore =
    0.42 * quality.score + 0.38 * trend.score + 0.2 * Math.min(1, Math.max(0, shariahComfort));

  return {
    ...stock,
    shariah,
    quality,
    trend,
    rankScore,
    passes: marketOk && sizeOk && shariahOk && qualityOk && trendOk && !alreadyChecked,
  };
}

export function applyScreen(
  stocks: StockSnapshot[],
  filters: ScreenFilters,
): ScreenedStock[] {
  return stocks
    .map((stock) => screenStock(stock, filters))
    .filter((row) => row.passes)
    .sort((a, b) => b.rankScore - a.rankScore || a.symbol.localeCompare(b.symbol));
}

export function marketCounts(stocks: StockSnapshot[]): { US: number; IN: number } {
  return stocks.reduce(
    (acc, stock) => {
      acc[stock.market] += 1;
      return acc;
    },
    { US: 0, IN: 0 },
  );
}

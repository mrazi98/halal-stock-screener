import type { ScreenFilters } from "./types";

/** US names under $300 million are microcaps and hard to sell in a normal holding. */
export const MIN_MARKET_CAP_USD = 300_000_000;
/** Indian names smaller than ₹2,000 crore sit below the Nifty Microcap 250 and are hard to sell. */
export const MIN_MARKET_CAP_INR = 2_000 * 10_000_000;

export const DEFAULT_FILTERS: ScreenFilters = {
  market: "both",
  requireShariah: true,
  requireQuality: true,
  qualityMode: "good",
  hideAlreadyGood: false,
  requireTrend: true,
  includeBorderline: false,
  requireMinSize: true,
  minMarketCapUsd: MIN_MARKET_CAP_USD,
  minMarketCapInr: MIN_MARKET_CAP_INR,
  maxDebtToMcap: 0.33,
  maxCashToMcap: 0.33,
  maxReceivablesToMcap: 0.49,
  useDebtCap: true,
  useCashCap: true,
  useReceivablesCap: true,
  minRoe: 0.12,
  minRoic: 0.06,
  minFcfYield: 0.02,
  maxPeg: 2.5,
  minOperatingMargin: 0.08,
  maxShareChange: 0.05,
  useRoeFloor: true,
  useAssetFloor: true,
  useFcfCushion: true,
  usePegCap: true,
  useMarginFloor: true,
  minPctAboveLow: 0.25,
  maxPctBelowHigh: 0.25,
  usePriceAboveWeeklyMas: true,
  useWeeklyMaOrder: true,
  useWeeklyMaSlope: true,
  useAbove52wLow: true,
  useNear52wHigh: true,
  requireRsOutperform: true,
};

export const BORDERLINE_BAND = 0.03;

import { BORDERLINE_BAND } from "./defaults";
import { ENTRY_WEEKS } from "./entry-weeks";
import type { GateStatus, ScreenFilters, StockSnapshot, TrendResult } from "./types";

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

export function evaluateTrend(
  stock: StockSnapshot,
  filters: ScreenFilters,
): TrendResult {
  const { price, ma10w, ma30w, ma40w, ma40wSlope, high52w, low52w, rsVsIndex } =
    stock;
  const pctAboveLow = low52w > 0 ? price / low52w - 1 : 0;
  const pctBelowHigh = high52w > 0 ? 1 - price / high52w : 1;
  const reasons: string[] = [];
  const hardFails: string[] = [];
  const borderlineNotes: string[] = [];

  if (filters.usePriceAboveWeeklyMas) {
    if (!(ma10w > 0 && ma30w > 0 && ma40w > 0)) {
      hardFails.push("Weekly moving averages not loaded yet");
    } else if (!(price > ma10w && price > ma30w && price > ma40w)) {
      hardFails.push(
        `Price is not above the ${ENTRY_WEEKS.fast} / ${ENTRY_WEEKS.mid} / ${ENTRY_WEEKS.slow}-week moving averages`,
      );
    }
  }
  if (filters.useWeeklyMaOrder && !(ma30w > ma40w)) {
    hardFails.push(`${ENTRY_WEEKS.mid}-week MA is not above the ${ENTRY_WEEKS.slow}-week MA`);
  }
  if (filters.useWeeklyMaSlope) {
    if (ma40wSlope <= 0) {
      hardFails.push(`${ENTRY_WEEKS.slow}-week MA is not sloping up`);
    } else if (ma40wSlope < 0.005) {
      borderlineNotes.push(`${ENTRY_WEEKS.slow}-week MA slope is barely positive`);
    }
  }

  if (filters.useAbove52wLow) {
    if (pctAboveLow < filters.minPctAboveLow) {
      hardFails.push(
        `Only ${(pctAboveLow * 100).toFixed(0)}% above 52-week low (need ${(filters.minPctAboveLow * 100).toFixed(0)}%)`,
      );
    } else if (pctAboveLow < filters.minPctAboveLow + BORDERLINE_BAND) {
      borderlineNotes.push("Distance from 52-week low is just over the floor");
    }
  }

  if (filters.useNear52wHigh) {
    if (pctBelowHigh > filters.maxPctBelowHigh) {
      hardFails.push(
        `${(pctBelowHigh * 100).toFixed(0)}% below 52-week high (max ${(filters.maxPctBelowHigh * 100).toFixed(0)}%)`,
      );
    } else if (pctBelowHigh > filters.maxPctBelowHigh - BORDERLINE_BAND) {
      borderlineNotes.push("Sitting near the allowed distance from 52-week high");
    }
  }

  if (filters.requireRsOutperform && rsVsIndex < 1) {
    hardFails.push(
      `Relative strength ${rsVsIndex.toFixed(2)} vs home index (S&P 500 or Nifty 50)`,
    );
  } else if (filters.requireRsOutperform && rsVsIndex < 1.05) {
    borderlineNotes.push("Barely beating the home index on relative strength");
  }

  let status: GateStatus = "pass";
  if (hardFails.length > 0) {
    status = "fail";
    reasons.push(...hardFails);
  } else if (borderlineNotes.length > 0) {
    status = "borderline";
    reasons.push(...borderlineNotes);
  } else {
    reasons.push("Weekly uptrend: price above the 10/30/40-week averages, 40-week rising, near highs");
  }

  const trendScore =
    0.3 * (price > ma10w && price > ma30w && price > ma40w ? 1 : 0) +
    0.15 * (ma30w > ma40w ? 1 : 0) +
    0.15 * clamp01(ma40wSlope / 0.04) +
    0.15 * clamp01(pctAboveLow / 0.5) +
    0.15 * clamp01(1 - pctBelowHigh / 0.25) +
    0.1 * clamp01((rsVsIndex - 0.8) / 0.5);

  return { status, reasons, score: trendScore, pctAboveLow, pctBelowHigh };
}

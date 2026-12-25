import { ENTRY_WEEKS } from "@/lib/screen/entry-weeks";
import { SHARIAH_QUARTER_WEEKS } from "@/lib/screen/shariah";
import type { StockSnapshot } from "@/lib/screen/types";
import { rawGetJson } from "./http";
import { isYahooThrottleStatus, YahooThrottleError } from "./yahoo-live";

const CONCURRENCY = 12;
const LIVE_TIMEOUT_MS = 8000;
const INDEX_SYMBOLS = { US: "SPY", IN: "^NSEI" } as const;

export type LiveQuote = {
  symbol: string;
  price: number;
  high52w: number | null;
  low52w: number | null;
  ma10w: number | null;
  ma30w: number | null;
  ma40w: number | null;
  ma40wSlope: number | null;
  quarterAvgPrice: number | null;
  return52w: number | null;
};

type ChartResponse = {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        regularMarketPrice?: number;
        fiftyTwoWeekHigh?: number;
        fiftyTwoWeekLow?: number;
      };
      indicators?: { quote?: Array<{ close?: Array<number | null> }> };
    }>;
  };
};

function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((sum, value) => sum + value, 0) / period;
}

export function weeklyMetrics(
  closes: Array<number | null | undefined>,
  price: number,
): Omit<LiveQuote, "symbol" | "price"> {
  const series = closes.filter((value): value is number => typeof value === "number" && value > 0);
  const last52 = series.slice(-52);
  const ma40 = sma(series, ENTRY_WEEKS.slow);
  const priorSeries = series.slice(0, -ENTRY_WEEKS.slopeLookback);
  const ma40Prev =
    series.length >= ENTRY_WEEKS.slow + ENTRY_WEEKS.slopeLookback
      ? sma(priorSeries, ENTRY_WEEKS.slow)
      : null;
  return {
    high52w: last52.length > 0 ? Math.max(...last52) : null,
    low52w: last52.length > 0 ? Math.min(...last52) : null,
    ma10w: sma(series, ENTRY_WEEKS.fast),
    ma30w: sma(series, ENTRY_WEEKS.mid),
    ma40w: ma40,
    quarterAvgPrice: sma(series, SHARIAH_QUARTER_WEEKS),
    ma40wSlope: ma40 && ma40Prev && ma40Prev > 0 ? (ma40 - ma40Prev) / ma40Prev : null,
    return52w:
      last52.length >= 2 && last52[0] && last52[0] > 0 ? price / last52[0] - 1 : null,
  };
}

export async function fetchWeeklyChart(symbol: string, _signal?: AbortSignal): Promise<LiveQuote | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1wk&range=5y`;
  const response = await rawGetJson<ChartResponse>(url, { timeoutMs: 15_000 });
  if (isYahooThrottleStatus(response.status)) throw new YahooThrottleError(response.status);
  if (response.status >= 400) return null;
  const result = response.data.chart?.result?.[0];
  const meta = result?.meta;
  const closes = result?.indicators?.quote?.[0]?.close ?? [];
  const lastClose = [...closes].reverse().find((value): value is number => typeof value === "number" && value > 0);
  const price = meta?.regularMarketPrice ?? lastClose;
  if (typeof price !== "number" || price <= 0) return null;
  return {
    symbol: meta?.symbol ?? symbol,
    price,
    ...weeklyMetrics(closes, price),
  };
}

export async function fetchYahooQuotes(symbols: string[]): Promise<Map<string, LiveQuote>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIVE_TIMEOUT_MS);
  const quotes = new Map<string, LiveQuote>();
  const unique = Array.from(new Set([...symbols, INDEX_SYMBOLS.US, INDEX_SYMBOLS.IN]));
  let cursor = 0;

  async function worker() {
    while (cursor < unique.length && !controller.signal.aborted) {
      const index = cursor;
      cursor += 1;
      const symbol = unique[index];
      if (!symbol) continue;
      try {
        const quote = await fetchWeeklyChart(symbol, controller.signal);
        if (quote) quotes.set(symbol, quote);
      } catch {
        // Skip a single-symbol failure; the universe still loads.
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  } finally {
    clearTimeout(timer);
  }
  return quotes;
}

export function mergeLiveQuotes(
  snapshots: StockSnapshot[],
  quotes: Map<string, LiveQuote>,
): StockSnapshot[] {
  const spy = quotes.get(INDEX_SYMBOLS.US);
  const nifty = quotes.get(INDEX_SYMBOLS.IN);

  return snapshots.map((stock) => {
    const live = quotes.get(stock.symbol);
    if (!live || !(live.price > 0) || !(stock.price > 0)) return stock;
    const nextMcap = stock.marketCap * (live.price / stock.price);
    const index = stock.market === "US" ? spy : nifty;
    const rsVsIndex =
      live.return52w !== null && index?.return52w !== null && index
        ? (1 + live.return52w) / (1 + index.return52w)
        : stock.rsVsIndex;

    return {
      ...stock,
      price: live.price,
      marketCap: nextMcap,
      fcfYield: nextMcap > 0 ? stock.fcf / nextMcap : stock.fcfYield,
      earningsYield: stock.earningsYield * (stock.price / live.price),
      high52w: live.high52w && live.high52w > 0 ? live.high52w : stock.high52w,
      low52w: live.low52w && live.low52w > 0 ? live.low52w : stock.low52w,
      ma10w: live.ma10w ?? stock.ma10w,
      ma30w: live.ma30w ?? stock.ma30w,
      ma40w: live.ma40w ?? stock.ma40w,
      ma40wSlope: live.ma40wSlope ?? stock.ma40wSlope,
      quarterAvgPrice: live.quarterAvgPrice ?? stock.quarterAvgPrice ?? 0,
      trendLoaded: true,
      rsVsIndex,
    };
  });
}

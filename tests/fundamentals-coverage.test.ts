import assert from "node:assert/strict";
import test from "node:test";
import { fundamentalsAttempted, markFundamentalsMiss } from "../src/lib/data/snapshot";
import { isYahooThrottleStatus } from "../src/lib/data/yahoo-live";
import type { StockSnapshot } from "../src/lib/screen/types";

function quoteOnly(symbol: string, market: "US" | "IN"): StockSnapshot {
  return {
    symbol,
    name: symbol,
    market,
    exchange: market === "IN" ? "NSE" : "NASDAQ",
    tvSymbol: symbol,
    sector: "",
    industry: "",
    currency: market === "IN" ? "INR" : "USD",
    excludedBusiness: null,
    price: 100,
    marketCap: 1_000_000_000,
    totalDebt: Number.NaN,
    cashAndSecurities: Number.NaN,
    receivables: Number.NaN,
    roe: Number.NaN,
    roic: Number.NaN,
    fcf: Number.NaN,
    fcfYield: Number.NaN,
    peg: null,
    earningsYield: Number.NaN,
    operatingMargin: Number.NaN,
    grossMargin: Number.NaN,
    revenueCagr3y: Number.NaN,
    epsCagr3y: Number.NaN,
    fcfCagr3y: Number.NaN,
    shareChange3y: 0,
    ma10w: 0,
    ma30w: 0,
    ma40w: 0,
    ma40wSlope: 0,
    high52w: 120,
    low52w: 80,
    rsVsIndex: 1,
  };
}

test("NSE quote-only snapshots still need a fundamentals fetch", () => {
  assert.equal(fundamentalsAttempted(quoteOnly("TCS.NS", "IN")), false);
});

test("a profile with sector counts as already fetched", () => {
  const stock = quoteOnly("TCS.NS", "IN");
  stock.sector = "Technology";
  stock.roe = 0.45;
  assert.equal(fundamentalsAttempted(stock), true);
});

test("a genuine Yahoo miss is not retried forever", () => {
  const stock = markFundamentalsMiss(quoteOnly("ZZZZ.NS", "IN"));
  assert.equal(stock.fundamentalsLoaded, true);
  assert.equal(fundamentalsAttempted(stock), true);
});

test("Yahoo 401 and 429 are retryable, a 404 is not", () => {
  assert.equal(isYahooThrottleStatus(401), true);
  assert.equal(isYahooThrottleStatus(429), true);
  assert.equal(isYahooThrottleStatus(503), true);
  assert.equal(isYahooThrottleStatus(404), false);
});

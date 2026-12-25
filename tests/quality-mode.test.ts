import assert from "node:assert/strict";
import test from "node:test";
import { applyScreen } from "../src/lib/screen/apply";
import { DEFAULT_FILTERS, MIN_MARKET_CAP_INR, MIN_MARKET_CAP_USD } from "../src/lib/screen/defaults";
import { evaluateQuality } from "../src/lib/screen/fundamentals";
import type { StockSnapshot } from "../src/lib/screen/types";

function stock(overrides: Partial<StockSnapshot> = {}): StockSnapshot {
  return {
    symbol: "WEAK",
    name: "Weak But Solvent",
    market: "US",
    exchange: "NASDAQ",
    tvSymbol: "NASDAQ:WEAK",
    sector: "Industrials",
    industry: "Machinery",
    currency: "USD",
    excludedBusiness: null,
    price: 100,
    marketCap: 5_000_000_000,
    totalDebt: 100_000_000,
    cashAndSecurities: 50_000_000,
    receivables: Number.NaN,
    roe: 0.03,
    roic: 0.01,
    fcf: 0,
    fcfYield: 0,
    peg: 9,
    earningsYield: 0,
    operatingMargin: 0.02,
    grossMargin: 0.2,
    revenueCagr3y: 0.02,
    epsCagr3y: 0.01,
    fcfCagr3y: 0.01,
    shareChange3y: 0,
    ma10w: 90,
    ma30w: 80,
    ma40w: 70,
    ma40wSlope: 0.02,
    quarterAvgPrice: 100,
    high52w: 105,
    low52w: 60,
    rsVsIndex: 1.2,
    ...overrides,
  };
}

test("a profitable but ordinary business fails the good-business bar", () => {
  const result = evaluateQuality(stock(), DEFAULT_FILTERS);
  assert.equal(result.status, "fail");
});

test("not-a-bad-business keeps a profitable ordinary name with a strong chart", () => {
  const rows = applyScreen([stock()], { ...DEFAULT_FILTERS, qualityMode: "not-bad" });
  assert.deepEqual(rows.map((row) => row.symbol), ["WEAK"]);
  assert.match(rows[0].quality.reasons.join(" "), /Not losing money/);
});

test("not-a-bad-business drops a company that is losing money", () => {
  const rows = applyScreen([stock({ operatingMargin: -0.2, roe: -0.15 })], {
    ...DEFAULT_FILTERS,
    qualityMode: "not-bad",
  });
  assert.equal(rows.length, 0);
});

test("not-a-bad-business can use margin alone when return on equity is missing", () => {
  const result = evaluateQuality(
    stock({ roe: Number.NaN, roic: Number.NaN, operatingMargin: 0.04 }),
    { ...DEFAULT_FILTERS, qualityMode: "not-bad" },
  );
  assert.equal(result.status, "pass");
});

test("not-a-bad-business fails when there are no profit figures", () => {
  const result = evaluateQuality(
    stock({ roe: Number.NaN, roic: Number.NaN, operatingMargin: Number.NaN }),
    { ...DEFAULT_FILTERS, qualityMode: "not-bad" },
  );
  assert.equal(result.status, "fail");
});

test("the size floor drops a small US name and a small Indian name", () => {
  const smallUs = stock({ symbol: "TINY", marketCap: MIN_MARKET_CAP_USD - 1 });
  const smallIndia = stock({
    symbol: "TINY.NS",
    market: "IN",
    currency: "INR",
    marketCap: MIN_MARKET_CAP_INR - 1,
  });
  const largeIndia = stock({
    symbol: "BIG.NS",
    market: "IN",
    currency: "INR",
    marketCap: MIN_MARKET_CAP_INR,
  });
  const rows = applyScreen([smallUs, smallIndia, largeIndia, stock()], {
    ...DEFAULT_FILTERS,
    qualityMode: "not-bad",
  });
  assert.deepEqual(rows.map((row) => row.symbol).sort(), ["BIG.NS", "WEAK"]);
});

test("turning the size floor off keeps the small US name", () => {
  const rows = applyScreen([stock({ marketCap: 50_000_000, totalDebt: 1_000_000, cashAndSecurities: 1_000_000 })], {
    ...DEFAULT_FILTERS,
    qualityMode: "not-bad",
    requireMinSize: false,
  });
  assert.equal(rows.length, 1);
});

test("not-bad can hide names that already pass as a good business", () => {
  const good = stock({
    symbol: "GOOD",
    roe: 0.25,
    roic: 0.16,
    operatingMargin: 0.22,
    fcfYield: 0.04,
    earningsYield: 0.04,
    peg: 1.4,
  });
  const filters = { ...DEFAULT_FILTERS, qualityMode: "not-bad" as const };
  assert.deepEqual(
    applyScreen([good, stock()], filters).map((row) => row.symbol).sort(),
    ["GOOD", "WEAK"],
  );
  assert.deepEqual(
    applyScreen([good, stock()], { ...filters, hideAlreadyGood: true }).map((row) => row.symbol),
    ["WEAK"],
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_FILTERS } from "../src/lib/screen/defaults";
import { evaluateShariah, shariahMarketValue } from "../src/lib/screen/shariah";
import type { StockSnapshot } from "../src/lib/screen/types";

function stock(overrides: Partial<StockSnapshot> = {}): StockSnapshot {
  return {
    symbol: "REPX",
    name: "Riley Exploration Permian",
    market: "US",
    exchange: "AMEX",
    tvSymbol: "AMEX:REPX",
    sector: "Energy",
    industry: "Oil & Gas E&P",
    currency: "USD",
    excludedBusiness: null,
    price: 100,
    marketCap: 1_000,
    totalDebt: 250,
    cashAndSecurities: 20,
    receivables: Number.NaN,
    roe: 0.2,
    roic: 0.1,
    fcf: 50,
    fcfYield: 0.05,
    peg: 1,
    earningsYield: 0.05,
    operatingMargin: 0.2,
    grossMargin: 0.4,
    revenueCagr3y: 0.1,
    epsCagr3y: 0.1,
    fcfCagr3y: 0.1,
    shareChange3y: 0,
    ma10w: 0,
    ma30w: 0,
    ma40w: 0,
    ma40wSlope: 0,
    high52w: 100,
    low52w: 50,
    rsVsIndex: 1,
    ...overrides,
  };
}

test("debt uses the quarter average price, not today's price", () => {
  const row = stock({ price: 100, marketCap: 1_000, quarterAvgPrice: 80, totalDebt: 280 });
  const value = shariahMarketValue(row);
  assert.equal(value.basis, "quarter");
  assert.equal(value.value, 800);
  const result = evaluateShariah(row, DEFAULT_FILTERS);
  assert.equal(result.debtToMcap, 280 / 800);
  assert.equal(result.status, "fail");
  assert.match(result.reasons.join(" "), /quarter average market value/);
});

test("today's price would have passed the same debt", () => {
  const spot = evaluateShariah(stock({ quarterAvgPrice: 100, totalDebt: 250 }), DEFAULT_FILTERS);
  assert.equal(spot.debtToMcap, 0.25);
  assert.equal(spot.status, "pass");
});

test("a stored 10-week average is used until the quarter average arrives", () => {
  const row = stock({ price: 100, marketCap: 1_000, ma10w: 90, totalDebt: 200 });
  const value = shariahMarketValue(row);
  assert.equal(value.basis, "ten-week");
  assert.equal(value.value, 900);
  assert.equal(evaluateShariah(row, DEFAULT_FILTERS).debtToMcap, 200 / 900);
});

test("with no average yet, the ratio stays on today's market value", () => {
  const row = stock({ quarterAvgPrice: 0, ma10w: 0, totalDebt: 200 });
  assert.equal(shariahMarketValue(row).basis, "spot");
  assert.equal(evaluateShariah(row, DEFAULT_FILTERS).debtToMcap, 0.2);
});

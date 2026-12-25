import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_FILTERS } from "../src/lib/screen/defaults";
import { evaluateQuality } from "../src/lib/screen/fundamentals";
import { evaluateTrend } from "../src/lib/screen/minervini";
import { evaluateShariah } from "../src/lib/screen/shariah";
import type { StockSnapshot } from "../src/lib/screen/types";

function stock(overrides: Partial<StockSnapshot> = {}): StockSnapshot {
  return {
    symbol: "TEST",
    name: "Test",
    market: "US",
    exchange: "NASDAQ",
    tvSymbol: "NASDAQ:TEST",
    sector: "Industrials",
    industry: "Machinery",
    currency: "USD",
    excludedBusiness: null,
    price: 100,
    marketCap: 5_000_000_000,
    totalDebt: 100_000_000,
    cashAndSecurities: 50_000_000,
    receivables: Number.NaN,
    roe: 0.2,
    roic: 0.12,
    fcf: 200_000_000,
    fcfYield: 0.04,
    peg: 1.5,
    earningsYield: 0.04,
    operatingMargin: 0.2,
    grossMargin: 0.4,
    revenueCagr3y: 0.1,
    epsCagr3y: 0.12,
    fcfCagr3y: 0.1,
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

test("the 52-week high rule can be switched off", () => {
  const farFromHigh = stock({ price: 70, high52w: 100, low52w: 40, ma10w: 60, ma30w: 55, ma40w: 50 });
  assert.equal(evaluateTrend(farFromHigh, DEFAULT_FILTERS).status, "fail");
  assert.equal(evaluateTrend(farFromHigh, { ...DEFAULT_FILTERS, useNear52wHigh: false }).status, "pass");
});

test("the 52-week low rule can be switched off", () => {
  const nearLow = stock({ price: 100, low52w: 95, high52w: 102 });
  assert.equal(evaluateTrend(nearLow, DEFAULT_FILTERS).status, "fail");
  assert.equal(evaluateTrend(nearLow, { ...DEFAULT_FILTERS, useAbove52wLow: false }).status, "pass");
});

test("the debt cap can be switched off", () => {
  const indebted = stock({ totalDebt: 2_500_000_000 });
  assert.equal(evaluateShariah(indebted, DEFAULT_FILTERS).status, "fail");
  assert.equal(evaluateShariah(indebted, { ...DEFAULT_FILTERS, useDebtCap: false }).status, "pass");
});

test("the ROE floor can be switched off without dropping the other business rules", () => {
  const lowRoe = stock({ roe: 0.02 });
  assert.equal(evaluateQuality(lowRoe, DEFAULT_FILTERS).status, "fail");
  assert.equal(evaluateQuality(lowRoe, { ...DEFAULT_FILTERS, useRoeFloor: false }).status, "pass");
});

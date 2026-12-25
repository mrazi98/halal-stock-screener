import type { Profile, StockSnapshot } from "@/lib/screen/types";
import { SAMPLE_AS_OF, SEEDS, type Seed } from "./seeds";

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function unit(symbol: string, salt: string): number {
  return (hash(`${symbol}:${salt}`) % 10000) / 10000;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function tvSymbolFor(seed: Seed): string {
  if (seed.tvSymbol) return seed.tvSymbol;
  if (seed.market === "IN") {
    return `NSE:${seed.symbol.replace(/\.NS$/, "")}`;
  }
  return `${seed.exchange}:${seed.symbol}`;
}

function stackedMas(price: number, u1: number, u2: number) {
  const high52w = price * lerp(1.03, 1.12, u1);
  const low52w = price / lerp(1.32, 1.58, u2);
  const ma10w = price * lerp(0.86, 0.94, u1);
  const ma30w = ma10w * lerp(0.88, 0.95, u2);
  const ma40w = Math.min(ma30w * lerp(0.9, 0.97, u1), ma30w * 0.99);
  return {
    high52w,
    low52w,
    ma10w,
    ma30w,
    ma40w,
    quarterAvgPrice: price,
    ma40wSlope: lerp(0.012, 0.045, u2),
    rsVsIndex: lerp(1.08, 1.45, u1),
  };
}

function brokenMas(price: number, u1: number, u2: number) {
  return {
    high52w: price * lerp(1.35, 1.7, u1),
    low52w: price * lerp(0.82, 0.96, u2),
    ma10w: price * lerp(1.04, 1.16, u1),
    ma30w: price * lerp(1.1, 1.22, u2),
    ma40w: price * lerp(1.14, 1.28, u1),
    quarterAvgPrice: price,
    ma40wSlope: lerp(-0.04, -0.008, u2),
    rsVsIndex: lerp(0.55, 0.92, u1),
  };
}

function trendFor(profile: Profile, price: number, u1: number, u2: number) {
  if (profile === "fail-trend") return brokenMas(price, u1, u2);
  const stacked = stackedMas(price, u1, u2);
  if (profile === "fail-rs") {
    return { ...stacked, rsVsIndex: lerp(0.72, 0.96, u1) };
  }
  return stacked;
}

function financialsFor(seed: Seed, u1: number, u2: number, u3: number) {
  const { profile, marketCap } = seed;
  let debtPct = lerp(0.08, 0.18, u1);
  let cashPct = lerp(0.04, 0.12, u2);
  let arPct = lerp(0.04, 0.14, u3);
  let roe = lerp(0.22, 0.42, u1);
  let roic = lerp(0.16, 0.32, u2);
  let fcfYield = lerp(0.028, 0.055, u3);
  let peg: number | null = lerp(1.1, 2.1, u1);
  let earningsYield = lerp(0.032, 0.055, u2);
  let operatingMargin = lerp(0.16, 0.34, u3);
  const grossMargin = lerp(0.38, 0.72, u1);
  const revenueCagr3y = lerp(0.08, 0.18, u2);
  let epsCagr3y = lerp(0.1, 0.22, u3);
  let fcfCagr3y = lerp(0.08, 0.2, u1);
  let shareChange3y = lerp(-0.08, 0.01, u2);

  switch (profile) {
    case "shariah-borderline":
      debtPct = lerp(0.305, 0.328, u1);
      break;
    case "fail-debt":
      debtPct = lerp(0.38, 0.55, u1);
      roe = lerp(0.1, 0.16, u2);
      fcfYield = lerp(0.015, 0.03, u3);
      break;
    case "fail-cash":
      cashPct = lerp(0.36, 0.48, u1);
      break;
    case "fail-receivables":
      arPct = lerp(0.5, 0.62, u1);
      break;
    case "fail-quality":
      roe = lerp(0.06, 0.12, u1);
      roic = lerp(0.04, 0.1, u2);
      operatingMargin = lerp(0.04, 0.09, u3);
      epsCagr3y = lerp(-0.08, 0.03, u1);
      fcfCagr3y = lerp(-0.06, 0.02, u2);
      fcfYield = lerp(0.012, 0.025, u3);
      break;
    case "fail-value":
      fcfYield = lerp(0.004, 0.012, u1);
      peg = lerp(3.4, 6.2, u2);
      earningsYield = lerp(0.008, 0.016, u3);
      roe = lerp(0.18, 0.38, u1);
      roic = lerp(0.14, 0.28, u2);
      break;
    case "fail-dilution":
      shareChange3y = lerp(0.08, 0.22, u1);
      fcfYield = lerp(0.0, 0.01, u2);
      peg = null;
      earningsYield = lerp(-0.01, 0.008, u3);
      roe = lerp(-0.04, 0.08, u1);
      break;
    case "fail-business":
      debtPct = lerp(0.4, 0.85, u1);
      cashPct = lerp(0.15, 0.4, u2);
      arPct = lerp(0.2, 0.45, u3);
      roe = lerp(0.08, 0.16, u1);
      break;
    default:
      break;
  }

  return {
    totalDebt: marketCap * debtPct,
    cashAndSecurities: marketCap * cashPct,
    receivables: marketCap * arPct,
    roe,
    roic,
    fcf: marketCap * fcfYield,
    fcfYield,
    peg,
    earningsYield,
    operatingMargin,
    grossMargin,
    revenueCagr3y,
    epsCagr3y,
    fcfCagr3y,
    shareChange3y,
  };
}

export function materializeSeed(seed: Seed): StockSnapshot {
  const u1 = unit(seed.symbol, "a");
  const u2 = unit(seed.symbol, "b");
  const u3 = unit(seed.symbol, "c");
  const trend = trendFor(seed.profile, seed.price, u1, u2);
  const financials = financialsFor(seed, u1, u2, u3);

  return {
    symbol: seed.symbol,
    name: seed.name,
    market: seed.market,
    exchange: seed.exchange,
    tvSymbol: tvSymbolFor(seed),
    sector: seed.sector,
    industry: seed.industry,
    currency: seed.market === "US" ? "USD" : "INR",
    excludedBusiness: seed.excludedBusiness ?? null,
    price: seed.price,
    marketCap: seed.marketCap,
    ...financials,
    ...trend,
  };
}

export function getSampleUniverse(): StockSnapshot[] {
  return SEEDS.map(materializeSeed);
}

export function sampleAsOf(): string {
  return SAMPLE_AS_OF;
}

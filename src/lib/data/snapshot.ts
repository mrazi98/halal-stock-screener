import type { ListedName } from "./listings";
import { excludedBusinessFromProfile } from "./business";
import type { StockSnapshot } from "@/lib/screen/types";

export type QuoteFields = {
  yahooSymbol: string;
  name?: string;
  price: number;
  marketCap: number;
  high52w: number | null;
  low52w: number | null;
  trailingPE: number | null;
  quoteType?: string;
};

export type FundamentalFields = {
  sector: string;
  industry: string;
  totalDebt: number;
  cashAndSecurities: number;
  receivables: number;
  roe: number;
  roic: number;
  fcf: number;
  peg: number | null;
  operatingMargin: number;
  grossMargin: number;
  revenueCagr3y: number;
  epsCagr3y: number;
  fcfCagr3y: number;
  shareChange3y: number;
};

export type WeeklyFields = {
  high52w: number | null;
  low52w: number | null;
  ma10w: number | null;
  ma30w: number | null;
  ma40w: number | null;
  ma40wSlope: number | null;
  quarterAvgPrice: number | null;
  return52w: number | null;
};

function tvSymbolFor(listing: ListedName): string {
  if (listing.exchange === "NSE") {
    const ticker = listing.symbol.replace(/\.NS$/, "").replace(/[&-]/g, "_");
    return `NSE:${ticker}`;
  }
  return `${listing.exchange}:${listing.symbol}`;
}

function nan(): number {
  return Number.NaN;
}

export function snapshotFromListing(listing: ListedName, quote: QuoteFields): StockSnapshot {
  const name = quote.name?.trim() || listing.name;
  return {
    symbol: listing.yahooSymbol,
    name,
    market: listing.market,
    exchange: listing.exchange,
    tvSymbol: tvSymbolFor(listing),
    sector: "",
    industry: "",
    currency: listing.market === "IN" ? "INR" : "USD",
    excludedBusiness: null,
    price: quote.price,
    marketCap: quote.marketCap,
    totalDebt: nan(),
    cashAndSecurities: nan(),
    receivables: nan(),
    roe: nan(),
    roic: nan(),
    fcf: nan(),
    fcfYield: nan(),
    peg: null,
    earningsYield: quote.trailingPE && quote.trailingPE > 0 ? 1 / quote.trailingPE : nan(),
    operatingMargin: nan(),
    grossMargin: nan(),
    revenueCagr3y: nan(),
    epsCagr3y: nan(),
    fcfCagr3y: nan(),
    shareChange3y: 0,
    high52w: quote.high52w && quote.high52w > 0 ? quote.high52w : quote.price,
    low52w: quote.low52w && quote.low52w > 0 ? quote.low52w : quote.price,
    ma10w: 0,
    ma30w: 0,
    ma40w: 0,
    ma40wSlope: 0,
    rsVsIndex: 1,
  };
}

export function applyFundamentals(stock: StockSnapshot, fund: FundamentalFields): StockSnapshot {
  const fcfYield = stock.marketCap > 0 && Number.isFinite(fund.fcf) ? fund.fcf / stock.marketCap : nan();
  return {
    ...stock,
    sector: fund.sector,
    industry: fund.industry,
    excludedBusiness: excludedBusinessFromProfile(fund.sector, fund.industry, stock.name),
    totalDebt: fund.totalDebt,
    cashAndSecurities: fund.cashAndSecurities,
    receivables: fund.receivables,
    roe: fund.roe,
    roic: fund.roic,
    fcf: fund.fcf,
    fcfYield,
    peg: fund.peg,
    operatingMargin: fund.operatingMargin,
    grossMargin: fund.grossMargin,
    revenueCagr3y: fund.revenueCagr3y,
    epsCagr3y: fund.epsCagr3y,
    fcfCagr3y: fund.fcfCagr3y,
    shareChange3y: fund.shareChange3y,
    fundamentalsLoaded: true,
  };
}

export function fundamentalsAttempted(stock: StockSnapshot): boolean {
  if (stock.fundamentalsLoaded === true) return true;
  if (stock.fundamentalsLoaded === false) return false;
  return (
    Boolean(stock.sector || stock.industry || stock.excludedBusiness) ||
    Number.isFinite(stock.roe) ||
    Number.isFinite(stock.operatingMargin) ||
    Number.isFinite(stock.totalDebt) ||
    Number.isFinite(stock.cashAndSecurities)
  );
}

export function markFundamentalsMiss(stock: StockSnapshot): StockSnapshot {
  return { ...stock, fundamentalsLoaded: true };
}

export function applyWeekly(
  stock: StockSnapshot,
  weekly: WeeklyFields,
  indexReturn: number | null,
): StockSnapshot {
  const rsVsIndex =
    weekly.return52w !== null && indexReturn !== null && Number.isFinite(indexReturn)
      ? (1 + weekly.return52w) / (1 + indexReturn)
      : stock.rsVsIndex;
  return {
    ...stock,
    high52w: weekly.high52w && weekly.high52w > 0 ? weekly.high52w : stock.high52w,
    low52w: weekly.low52w && weekly.low52w > 0 ? weekly.low52w : stock.low52w,
    ma10w: weekly.ma10w ?? 0,
    ma30w: weekly.ma30w ?? 0,
    ma40w: weekly.ma40w ?? 0,
    ma40wSlope: weekly.ma40wSlope ?? 0,
    quarterAvgPrice: weekly.quarterAvgPrice ?? 0,
    trendLoaded: true,
    rsVsIndex,
  };
}

import { rawGetJson } from "./http";
import type { FundamentalFields, QuoteFields } from "./snapshot";
import { type YahooSession, yahooHeaders, yahooUrl } from "./yahoo-session";

const QUOTE_BATCH = 40;

type QuoteResult = {
  symbol?: string;
  shortName?: string;
  longName?: string;
  quoteType?: string;
  regularMarketPrice?: number;
  marketCap?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  trailingPE?: number;
};

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function rawNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value === "object" && "raw" in value) {
    const raw = (value as { raw?: unknown }).raw;
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  }
  return Number.NaN;
}

function cagr(latest: number, older: number, years: number): number {
  if (!(latest > 0) || !(older > 0) || years <= 0) return Number.NaN;
  return (latest / older) ** (1 / years) - 1;
}

export async function fetchQuoteBatch(
  session: YahooSession,
  symbols: string[],
): Promise<Map<string, QuoteFields>> {
  const out = new Map<string, QuoteFields>();
  for (let i = 0; i < symbols.length; i += QUOTE_BATCH) {
    const batch = symbols.slice(i, i + QUOTE_BATCH);
    const url = yahooUrl(
      `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(batch.join(","))}`,
      session,
    );
    const response = await rawGetJson<{ quoteResponse?: { result?: QuoteResult[] } }>(url, {
      headers: yahooHeaders(session),
      timeoutMs: 25_000,
    });
    if (response.status === 401 || response.status === 429) {
      throw new Error(`Yahoo quote ${response.status}`);
    }
    if (response.status >= 400) continue;
    for (const row of response.data.quoteResponse?.result ?? []) {
      const symbol = row.symbol;
      const price = finite(row.regularMarketPrice);
      const marketCap = finite(row.marketCap);
      if (!symbol || !price || price <= 0 || !marketCap || marketCap <= 0) continue;
      if (row.quoteType && row.quoteType !== "EQUITY") continue;
      out.set(symbol, {
        yahooSymbol: symbol,
        name: row.longName || row.shortName,
        price,
        marketCap,
        high52w: finite(row.fiftyTwoWeekHigh),
        low52w: finite(row.fiftyTwoWeekLow),
        trailingPE: finite(row.trailingPE),
        quoteType: row.quoteType,
      });
    }
  }
  return out;
}

type SummaryBody = {
  quoteSummary?: {
    result?: Array<{
      assetProfile?: { sector?: string; industry?: string };
      financialData?: Record<string, unknown>;
      defaultKeyStatistics?: Record<string, unknown>;
      incomeStatementHistory?: { incomeStatementHistory?: Array<Record<string, unknown>> };
    }>;
  };
};

export class YahooThrottleError extends Error {
  constructor(readonly status: number) {
    super(`Yahoo fundamentals throttled (${status})`);
    this.name = "YahooThrottleError";
  }
}

export function isYahooThrottleStatus(status: number): boolean {
  return status === 401 || status === 429 || status >= 500;
}

export async function fetchFundamentals(
  session: YahooSession,
  symbol: string,
): Promise<FundamentalFields | null> {
  const url = yahooUrl(
    `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}` +
      `?modules=assetProfile,financialData,defaultKeyStatistics,incomeStatementHistory`,
    session,
  );
  const response = await rawGetJson<SummaryBody>(url, {
    headers: yahooHeaders(session),
    timeoutMs: 20_000,
  });
  if (isYahooThrottleStatus(response.status)) {
    throw new YahooThrottleError(response.status);
  }
  if (response.status >= 400) return null;
  const result = response.data.quoteSummary?.result?.[0];
  if (!result) return null;
  const profile = result.assetProfile ?? {};
  const financials = result.financialData ?? {};
  const stats = result.defaultKeyStatistics ?? {};
  const income = result.incomeStatementHistory?.incomeStatementHistory ?? [];
  const latestNi = rawNumber(income[0]?.netIncome);
  const olderNi = rawNumber(income[Math.min(3, income.length - 1)]?.netIncome);
  const roe = rawNumber(financials.returnOnEquity);
  const roa = rawNumber(financials.returnOnAssets);
  const peg = rawNumber(stats.pegRatio);
  return {
    sector: typeof profile.sector === "string" ? profile.sector : "",
    industry: typeof profile.industry === "string" ? profile.industry : "",
    totalDebt: rawNumber(financials.totalDebt),
    cashAndSecurities: rawNumber(financials.totalCash),
    receivables: Number.NaN,
    roe,
    roic: Number.isFinite(roa) ? roa : roe,
    fcf: rawNumber(financials.freeCashflow),
    peg: Number.isFinite(peg) && peg > 0 ? peg : null,
    operatingMargin: rawNumber(financials.operatingMargins),
    grossMargin: rawNumber(financials.grossMargins),
    revenueCagr3y: rawNumber(financials.revenueGrowth),
    epsCagr3y: Number.isFinite(latestNi) && Number.isFinite(olderNi) ? cagr(latestNi, olderNi, 3) : Number.NaN,
    fcfCagr3y: Number.NaN,
    shareChange3y: 0,
  };
}

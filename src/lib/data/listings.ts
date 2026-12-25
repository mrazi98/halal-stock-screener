import type { Exchange, Market } from "@/lib/screen/types";

export function absentMarkets(markets: Iterable<Market>): Market[] {
  const present = new Set(markets);
  return (["US", "IN"] as const).filter((market) => !present.has(market));
}

export type ListedName = {
  symbol: string;
  yahooSymbol: string;
  name: string;
  market: Market;
  exchange: Exchange;
};

const SKIP_NAME =
  /\b(ETF|ETN|ETV|ETP|Warrant|Warrants|Right|Rights|Unit|Units|Preferred|Note|Notes|Debenture|Trust|Fund|Index|Acquisition Corp|Acquisition Corporation|Blank Check|NextShares)\b/i;

function skipUsSymbol(symbol: string): boolean {
  if (!symbol || /[.$/]/.test(symbol)) return true;
  if (symbol.length === 5 && "WRUPV".includes(symbol[4] ?? "")) return true;
  return false;
}

function skipName(name: string): boolean {
  return SKIP_NAME.test(name);
}

export function parseNasdaqListed(text: string): ListedName[] {
  const rows: ListedName[] = [];
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line || line.startsWith("File Creation")) continue;
    const [symbol, name, , testIssue, , , etf, nextShares] = line.split("|");
    if (!symbol || !name) continue;
    if (etf === "Y" || testIssue === "Y" || nextShares === "Y") continue;
    if (skipUsSymbol(symbol) || skipName(name)) continue;
    rows.push({
      symbol,
      yahooSymbol: symbol,
      name: name.replace(/\s+-\s+.*$/, "").trim() || name.trim(),
      market: "US",
      exchange: "NASDAQ",
    });
  }
  return rows;
}

export function parseOtherListed(text: string): ListedName[] {
  const rows: ListedName[] = [];
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line || line.startsWith("File Creation")) continue;
    const [symbol, name, exch, , etf, , testIssue] = line.split("|");
    if (!symbol || !name) continue;
    if (etf === "Y" || testIssue === "Y") continue;
    if (exch !== "N" && exch !== "A") continue;
    if (skipUsSymbol(symbol) || skipName(name)) continue;
    rows.push({
      symbol,
      yahooSymbol: symbol,
      name: name.replace(/\s+-\s+.*$/, "").trim() || name.trim(),
      market: "US",
      exchange: exch === "A" ? "AMEX" : "NYSE",
    });
  }
  return rows;
}

export function parseNseEquity(text: string): ListedName[] {
  const rows: ListedName[] = [];
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const parts = line.split(",");
    if (parts.length < 3) continue;
    const symbol = parts[0]?.trim();
    const name = parts[1]?.trim();
    const series = parts[2]?.trim();
    if (!symbol || !name) continue;
    if (series !== "EQ" && series !== "BE") continue;
    rows.push({
      symbol: `${symbol}.NS`,
      yahooSymbol: `${symbol}.NS`,
      name,
      market: "IN",
      exchange: "NSE",
    });
  }
  return rows;
}

export function mergeListings(groups: ListedName[][]): ListedName[] {
  const seen = new Set<string>();
  const merged: ListedName[] = [];
  for (const group of groups) {
    for (const row of group) {
      const key = row.yahooSymbol.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(row);
    }
  }
  return merged;
}

import { rawGet } from "./http";

async function fetchText(url: string, extra?: Record<string, string>): Promise<string> {
  const response = await rawGet(url, { headers: extra, timeoutMs: 20_000 });
  if (response.status >= 400) {
    throw new Error(`Listing fetch failed (${response.status}) for ${url}`);
  }
  return response.text;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchDirectory(
  label: string,
  url: string,
  parse: (text: string) => ListedName[],
  headers?: Record<string, string>,
): Promise<ListedName[]> {
  let lastError = `${label} listing failed`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const rows = parse(await fetchText(url, headers));
      if (rows.length >= 100) return rows;
      lastError = `${label} listing parsed ${rows.length} names`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : `${label} listing failed`;
    }
    if (attempt < 2) await sleep(1000 * (attempt + 1));
  }
  throw new Error(lastError);
}

export async function fetchListingReport(): Promise<{ listings: ListedName[]; failures: string[] }> {
  const jobs = [
    fetchDirectory(
      "NASDAQ",
      "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt",
      parseNasdaqListed,
    ),
    fetchDirectory(
      "NYSE/AMEX",
      "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt",
      parseOtherListed,
    ),
    fetchDirectory(
      "NSE",
      "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv",
      parseNseEquity,
      { Referer: "https://www.nseindia.com/" },
    ),
  ];
  const settled = await Promise.allSettled(jobs);
  const groups = settled.map((row) => (row.status === "fulfilled" ? row.value : []));
  const failures = settled.flatMap((row) =>
    row.status === "rejected"
      ? [row.reason instanceof Error ? row.reason.message : String(row.reason)]
      : [],
  );
  return { listings: mergeListings(groups), failures };
}

export async function fetchExchangeListings(): Promise<ListedName[]> {
  const report = await fetchListingReport();
  if (report.listings.length === 0) {
    throw new Error(report.failures.join("; ") || "All listing directories were empty");
  }
  return report.listings;
}

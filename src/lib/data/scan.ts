import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { absentMarkets, fetchListingReport, type ListedName } from "./listings";
import { getSampleUniverse, sampleAsOf } from "./materialize";
import {
  applyFundamentals,
  applyWeekly,
  fundamentalsAttempted,
  markFundamentalsMiss,
  snapshotFromListing,
} from "./snapshot";
import { createYahooSession, type YahooSession } from "./yahoo-session";
import { fetchFundamentals, fetchQuoteBatch, YahooThrottleError } from "./yahoo-live";
import { fetchWeeklyChart } from "./yahoo";
import { persistWeeklySnapshot } from "@/lib/research/snapshot";
import { DEFAULT_FILTERS } from "@/lib/screen/defaults";
import { evaluateQuality } from "@/lib/screen/fundamentals";
import { evaluateShariah } from "@/lib/screen/shariah";
import type { ScanProgress, StockSnapshot, UniversePayload } from "@/lib/screen/types";

const FUND_CONCURRENCY = 3;
const WEEKLY_CONCURRENCY = 8;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const INDEX = { US: "SPY", IN: "^NSEI" } as const;
const MODULE_ID = Math.random();

type ScanRuntime = {
  payload: UniversePayload;
  running: Promise<void> | null;
  generation: number;
  moduleId: number;
};

declare global {
  var __screenerScan: ScanRuntime | undefined;
}

function cachePath(): string {
  const dir = path.join(process.cwd(), "data", "cache");
  try {
    fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, "universe.json");
  } catch {
    return path.join(os.tmpdir(), "stock-screener-universe.json");
  }
}

function emptyProgress(stage: ScanProgress["stage"], message: string): ScanProgress {
  return {
    stage,
    listed: 0,
    quoted: 0,
    withFinancials: 0,
    withWeekly: 0,
    message,
  };
}

function samplePayload(warning: string): UniversePayload {
  return {
    source: "sample",
    asOf: sampleAsOf(),
    liveQuoteCount: 0,
    stocks: getSampleUniverse(),
    warning,
    scan: emptyProgress("error", warning),
  };
}

function readCache(): UniversePayload | null {
  try {
    const raw = fs.readFileSync(cachePath(), "utf8");
    const parsed = JSON.parse(raw) as UniversePayload;
    if (!parsed?.stocks?.length || !parsed.asOf) return null;
    const age = Date.now() - new Date(parsed.asOf).getTime();
    const incomplete = parsed.stocks.filter((row) => !fundamentalsAttempted(row)).length > 50;
    const staleTrend = parsed.stocks.filter((row) => weeklyFetchPending(row)).length > 50;
    if (age > CACHE_TTL_MS && !incomplete && !staleTrend) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(payload: UniversePayload) {
  try {
    fs.writeFileSync(cachePath(), JSON.stringify(payload));
  } catch {
    // Cache is optional; the in-memory scan still serves the UI.
  }
  if (payload.scan?.stage === "ready" && payload.stocks.length > 0) {
    try {
      persistWeeklySnapshot(payload);
    } catch {
      // Weekly snapshot is optional; the universe cache still serves the UI.
    }
  }
}

function bootPayload(): UniversePayload {
  return (
    readCache() ?? {
      source: "exchange",
      asOf: new Date().toISOString(),
      liveQuoteCount: 0,
      stocks: [],
      warning: null,
      scan: emptyProgress("idle", "Starting a full NYSE / NASDAQ / NSE scan…"),
    }
  );
}

function runtime(): ScanRuntime {
  const previous = globalThis.__screenerScan;
  if (!previous || previous.moduleId !== MODULE_ID) {
    const keepReady =
      previous?.payload.source === "exchange" && previous.payload.scan?.stage === "ready"
        ? previous.payload
        : bootPayload();
    globalThis.__screenerScan = {
      payload: keepReady,
      running: null,
      generation: (previous?.generation ?? 0) + 1,
      moduleId: MODULE_ID,
    };
  }
  const current = globalThis.__screenerScan;
  if (!current) {
    throw new Error("Scan runtime failed to initialize");
  }
  return current;
}

function patch(update: Partial<UniversePayload>) {
  const current = runtime();
  current.payload = { ...current.payload, ...update };
}

async function mapPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      const item = items[index];
      if (item === undefined) continue;
      await worker(item);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, () => run()));
}

function wantsWeekly(stock: StockSnapshot): boolean {
  const shariah = evaluateShariah(stock, DEFAULT_FILTERS);
  const quality = evaluateQuality(stock, DEFAULT_FILTERS);
  return (
    (shariah.status === "pass" || shariah.status === "borderline") &&
    (quality.status === "pass" || quality.status === "borderline")
  );
}

function countFinancials(stocks: StockSnapshot[]): number {
  return stocks.filter((row) => fundamentalsAttempted(row)).length;
}

function entryAveragesReady(stock: StockSnapshot): boolean {
  return stock.ma10w > 0 && stock.ma30w > 0 && stock.ma40w > 0;
}

function weeklyFetchPending(stock: StockSnapshot): boolean {
  // Old snapshots have the entry averages but not the 13-week Shariah price yet.
  if (stock.quarterAvgPrice === undefined && (stock.trendLoaded === true || entryAveragesReady(stock))) {
    return true;
  }
  return stock.trendLoaded !== true && !entryAveragesReady(stock);
}

function listingWarningFor(listings: Array<{ market: ListedName["market"] }>, failures: string[]): string | null {
  const absent = absentMarkets(listings.map((row) => row.market));
  if (absent.length === 0) return null;
  const which = absent
    .map((market) => (market === "US" ? "NYSE, NASDAQ, and AMEX" : "NSE"))
    .join(" and ");
  const reason = failures.length ? ` ${failures.join("; ")}` : "";
  return `${which} did not load.${reason} This list is incomplete.`;
}

function scanReadyMessage(stocks: StockSnapshot[], listed: number): string {
  const absent = absentMarkets(stocks.map((row) => row.market));
  if (absent.length === 0) {
    return `Full exchange scan ready · ${stocks.length} quoted names of ${listed} listed`;
  }
  const loaded = stocks.some((row) => row.market === "IN") ? "NSE only" : "US only";
  return `${loaded} · ${stocks.length} quoted names. The other market did not load.`;
}

function countWeekly(stocks: StockSnapshot[]): number {
  return stocks.filter((row) => entryAveragesReady(row)).length;
}

async function pullWeekly(symbol: string) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await fetchWeeklyChart(symbol);
    } catch (error) {
      if (!(error instanceof YahooThrottleError) || attempt === 3) return null;
      await sleep(2000 * (attempt + 1));
    }
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type FundPull = {
  session: YahooSession;
  cooldown: Promise<void>;
  cooling: boolean;
};

async function coolDown(pull: FundPull): Promise<void> {
  if (pull.cooling) return pull.cooldown;
  pull.cooling = true;
  pull.cooldown = (async () => {
    await sleep(2500);
    try {
      pull.session = await createYahooSession();
    } catch {
      // Keep the previous crumb and try again on the next pause.
    } finally {
      pull.cooling = false;
    }
  })();
  return pull.cooldown;
}

async function pullFundamentals(
  pull: FundPull,
  symbol: string,
): Promise<{ value: Awaited<ReturnType<typeof fetchFundamentals>>; retryableMiss: boolean }> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await pull.cooldown;
    try {
      return { value: await fetchFundamentals(pull.session, symbol), retryableMiss: false };
    } catch (error) {
      const throttled = error instanceof YahooThrottleError;
      if (!throttled && attempt >= 2) return { value: null, retryableMiss: true };
      await coolDown(pull);
    }
  }
  return { value: null, retryableMiss: true };
}

async function runScan(generation: number): Promise<void> {
  const stocks = new Map<string, StockSnapshot>();
  const listingsByYahoo = new Map<string, ListedName>();
  const alive = () => runtime().generation === generation;

  patch({
    source: "exchange",
    asOf: new Date().toISOString(),
    liveQuoteCount: 0,
    stocks: [],
    warning: null,
    scan: emptyProgress("listings", "Loading NYSE, NASDAQ, AMEX, and NSE directories…"),
  });

  let listings: ListedName[];
  let listingFailures: string[] = [];
  try {
    const report = await fetchListingReport();
    listings = report.listings;
    listingFailures = report.failures;
    if (listings.length === 0) {
      throw new Error(listingFailures.join("; ") || "All listing directories were empty");
    }
    if (!alive()) return;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load exchange listings";
    patch(samplePayload(`Live listings unavailable (${message}). Showing bundled sample snapshots.`));
    return;
  }
  const listingWarning = listingWarningFor(listings, listingFailures);

  for (const listing of listings) listingsByYahoo.set(listing.yahooSymbol, listing);
  patch({
    scan: {
      stage: "quotes",
      listed: listings.length,
      quoted: 0,
      withFinancials: 0,
      withWeekly: 0,
      message: `Listed ${listings.length} names. Pulling Yahoo quotes…`,
    },
  });

  let session: YahooSession;
  try {
    session = await createYahooSession();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Yahoo session failed";
    patch(samplePayload(`Live Yahoo quotes unavailable (${message}). Showing bundled sample snapshots.`));
    return;
  }

  const quoteChunks: string[][] = [];
  const yahooSymbols = listings.map((row) => row.yahooSymbol);
  const chunkSize = Math.ceil(yahooSymbols.length / 4) || 1;
  for (let i = 0; i < yahooSymbols.length; i += chunkSize) {
    quoteChunks.push(yahooSymbols.slice(i, i + chunkSize));
  }

  try {
    const quoteMaps = await Promise.all(quoteChunks.map((chunk) => fetchQuoteBatch(session, chunk)));
    for (const quotes of quoteMaps) {
      for (const [symbol, quote] of quotes) {
        const listing = listingsByYahoo.get(symbol);
        if (!listing) continue;
        stocks.set(symbol, snapshotFromListing(listing, quote));
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Yahoo quotes failed";
    patch(samplePayload(`Live Yahoo quotes unavailable (${message}). Showing bundled sample snapshots.`));
    return;
  }

  const quoted = Array.from(stocks.values());
  patch({
    source: "exchange",
    asOf: new Date().toISOString(),
    liveQuoteCount: quoted.length,
    stocks: quoted,
    warning: listingWarning,
    scan: {
      stage: "fundamentals",
      listed: listings.length,
      quoted: quoted.length,
      withFinancials: 0,
      withWeekly: 0,
      message: `Quoted ${quoted.length} equities. Fetching financials and sectors…`,
    },
  });

  let financialsDone = 0;
  const fundPull: FundPull = { session, cooldown: Promise.resolve(), cooling: false };
  await mapPool(quoted, FUND_CONCURRENCY, async (row) => {
    if (!alive()) return;
    const pulled = await pullFundamentals(fundPull, row.symbol);
    if (!alive()) return;
    const base = stocks.get(row.symbol) ?? row;
    if (pulled.value) {
      stocks.set(row.symbol, applyFundamentals(base, pulled.value));
    } else if (!pulled.retryableMiss) {
      stocks.set(row.symbol, markFundamentalsMiss(base));
    }
    financialsDone += 1;
    if (financialsDone % 40 === 0) {
      const current = Array.from(stocks.values());
      patch({
        stocks: current,
        liveQuoteCount: current.length,
        asOf: new Date().toISOString(),
        scan: {
          stage: "fundamentals",
          listed: listings.length,
          quoted: current.length,
          withFinancials: countFinancials(current),
          withWeekly: 0,
          message: `Financials ${financialsDone} / ${quoted.length}`,
        },
      });
    }
  });

  const afterFinancials = Array.from(stocks.values());
  const priority = afterFinancials.filter(wantsWeekly);
  const rest = afterFinancials.filter((row) => !wantsWeekly(row));
  const weeklyOrder = [...priority, ...rest];

  patch({
    stocks: afterFinancials,
    liveQuoteCount: afterFinancials.length,
    asOf: new Date().toISOString(),
    scan: {
      stage: "weekly",
      listed: listings.length,
      quoted: afterFinancials.length,
      withFinancials: countFinancials(afterFinancials),
      withWeekly: 0,
      message: `Weekly trend for ${priority.length} Shariah+quality names first, then the rest…`,
    },
  });

  const spy = await pullWeekly(INDEX.US);
  const nifty = await pullWeekly(INDEX.IN);
  let weeklyDone = 0;

  await mapPool(weeklyOrder, WEEKLY_CONCURRENCY, async (row) => {
    if (!alive()) return;
    try {
      const weekly = await pullWeekly(row.symbol);
      if (!weekly || !alive()) return;
      const index = row.market === "US" ? spy : nifty;
      const next = applyWeekly(stocks.get(row.symbol) ?? row, weekly, index?.return52w ?? null);
      stocks.set(row.symbol, next);
    } catch {
      // Trend stays unloaded until a later refresh.
    }
    weeklyDone += 1;
    if (weeklyDone % 25 === 0) {
      const current = Array.from(stocks.values());
      patch({
        stocks: current,
        asOf: new Date().toISOString(),
        scan: {
          stage: "weekly",
          listed: listings.length,
          quoted: current.length,
          withFinancials: countFinancials(current),
          withWeekly: countWeekly(current),
          message: `Weekly bars ${weeklyDone} / ${weeklyOrder.length}`,
        },
      });
    }
  });

  if (!alive()) return;
  const finalStocks = Array.from(stocks.values());
  const payload: UniversePayload = {
    source: "exchange",
    asOf: new Date().toISOString(),
    liveQuoteCount: finalStocks.length,
    stocks: finalStocks,
    warning: listingWarning,
    scan: {
      stage: "ready",
      listed: listings.length,
      quoted: finalStocks.length,
      withFinancials: countFinancials(finalStocks),
      withWeekly: countWeekly(finalStocks),
      message: scanReadyMessage(finalStocks, listings.length),
    },
  };
  patch(payload);
  writeCache(payload);
}

async function backfillScan(generation: number): Promise<void> {
  const alive = () => runtime().generation === generation;
  const listed = runtime().payload.scan?.listed ?? runtime().payload.stocks.length;
  const stocks = new Map(runtime().payload.stocks.map((row) => [row.symbol, row]));
  const pending = Array.from(stocks.values()).filter((row) => !fundamentalsAttempted(row));

  let session: YahooSession;
  try {
    session = await createYahooSession();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Yahoo session failed";
    const current = Array.from(stocks.values());
    patch({
      warning: `Financials fetch paused (${message}). Reload to continue.`,
      stocks: current,
      scan: {
        stage: "ready",
        listed,
        quoted: current.length,
        withFinancials: countFinancials(current),
        withWeekly: countWeekly(current),
        message: "Financials fetch paused. Reload to continue NSE and the remaining US names.",
      },
    });
    return;
  }

  const fundPull: FundPull = { session, cooldown: Promise.resolve(), cooling: false };
  let financialsDone = 0;
  await mapPool(pending, FUND_CONCURRENCY, async (row) => {
    if (!alive()) return;
    const pulled = await pullFundamentals(fundPull, row.symbol);
    if (!alive()) return;
    const base = stocks.get(row.symbol) ?? row;
    if (pulled.value) stocks.set(row.symbol, applyFundamentals(base, pulled.value));
    else if (!pulled.retryableMiss) stocks.set(row.symbol, markFundamentalsMiss(base));
    financialsDone += 1;
    if (financialsDone % 20 === 0 || financialsDone === pending.length) {
      const current = Array.from(stocks.values());
      patch({
        stocks: current,
        liveQuoteCount: current.length,
        asOf: new Date().toISOString(),
        warning: null,
        scan: {
          stage: "fundamentals",
          listed,
          quoted: current.length,
          withFinancials: countFinancials(current),
          withWeekly: countWeekly(current),
          message: `Financials ${financialsDone} / ${pending.length} skipped names, including NSE…`,
        },
      });
      if (financialsDone % 100 === 0) writeCache(runtime().payload);
    }
  });

  if (!alive()) return;
  const afterFinancials = Array.from(stocks.values());
  const weeklyMissing = afterFinancials.filter((row) => weeklyFetchPending(row));
  patch({
    stocks: afterFinancials,
    scan: {
      stage: "weekly",
      listed,
      quoted: afterFinancials.length,
      withFinancials: countFinancials(afterFinancials),
      withWeekly: countWeekly(afterFinancials),
      message: weeklyMissing.length
        ? `Weekly bars for ${weeklyMissing.length} names still missing them…`
        : "Weekly bars already loaded.",
    },
  });

  if (weeklyMissing.length > 0) {
    const spy = await pullWeekly(INDEX.US);
    const nifty = await pullWeekly(INDEX.IN);
    let weeklyDone = 0;
    await mapPool(weeklyMissing, WEEKLY_CONCURRENCY, async (row) => {
      if (!alive()) return;
      try {
        const weekly = await pullWeekly(row.symbol);
        if (!weekly || !alive()) return;
        const index = row.market === "US" ? spy : nifty;
        stocks.set(
          row.symbol,
          applyWeekly(stocks.get(row.symbol) ?? row, weekly, index?.return52w ?? null),
        );
      } catch {
        // Trend stays unloaded until a later pass.
      }
      weeklyDone += 1;
      if (weeklyDone % 25 === 0) {
        const current = Array.from(stocks.values());
        patch({
          stocks: current,
          asOf: new Date().toISOString(),
          scan: {
            stage: "weekly",
            listed,
            quoted: current.length,
            withFinancials: countFinancials(current),
            withWeekly: countWeekly(current),
            message: `Weekly bars ${weeklyDone} / ${weeklyMissing.length}`,
          },
        });
      }
    });
  }

  if (!alive()) return;
  const finalStocks = Array.from(stocks.values());
  const stillMissing = finalStocks.filter((row) => !fundamentalsAttempted(row)).length;
  const payload: UniversePayload = {
    source: "exchange",
    asOf: new Date().toISOString(),
    liveQuoteCount: finalStocks.length,
    stocks: finalStocks,
    warning: stillMissing
      ? `${stillMissing} names still have no financials. Reload to keep filling them.`
      : null,
    scan: {
      stage: "ready",
      listed,
      quoted: finalStocks.length,
      withFinancials: countFinancials(finalStocks),
      withWeekly: countWeekly(finalStocks),
      message: stillMissing
        ? `Scan paused with ${stillMissing} names still missing financials`
        : `Full exchange scan ready · ${finalStocks.length} quoted names`,
    },
  };
  patch(payload);
  writeCache(payload);
}

async function refreshEntryAverages(generation: number): Promise<void> {
  const alive = () => runtime().generation === generation;
  const listed = runtime().payload.scan?.listed ?? runtime().payload.stocks.length;
  const stocks = new Map(runtime().payload.stocks.map((row) => [row.symbol, row]));
  const pending = Array.from(stocks.values()).filter((row) => weeklyFetchPending(row));
  const spy = await pullWeekly(INDEX.US);
  const nifty = await pullWeekly(INDEX.IN);
  let weeklyDone = 0;

  await mapPool(pending, WEEKLY_CONCURRENCY, async (row) => {
    if (!alive()) return;
    try {
      const weekly = await pullWeekly(row.symbol);
      if (!weekly || !alive()) return;
      const index = row.market === "US" ? spy : nifty;
      stocks.set(row.symbol, applyWeekly(stocks.get(row.symbol) ?? row, weekly, index?.return52w ?? null));
    } catch {
      // Leave this name for the next pass.
    }
    weeklyDone += 1;
    if (weeklyDone % 40 === 0 || weeklyDone === pending.length) {
      const current = Array.from(stocks.values());
      patch({
        stocks: current,
        asOf: new Date().toISOString(),
        warning: null,
        scan: {
          stage: "weekly",
          listed,
          quoted: current.length,
          withFinancials: countFinancials(current),
          withWeekly: countWeekly(current),
          message: `Quarter average price ${weeklyDone} / ${pending.length}…`,
        },
      });
      if (weeklyDone % 200 === 0) writeCache(runtime().payload);
    }
  });

  if (!alive()) return;
  const finalStocks = Array.from(stocks.values());
  const stillPending = finalStocks.filter((row) => weeklyFetchPending(row)).length;
  const payload: UniversePayload = {
    source: "exchange",
    asOf: new Date().toISOString(),
    liveQuoteCount: finalStocks.length,
    stocks: finalStocks,
    warning: stillPending ? `${stillPending} names still need weekly averages. Reload to continue.` : null,
    scan: {
      stage: "ready",
      listed,
      quoted: finalStocks.length,
      withFinancials: countFinancials(finalStocks),
      withWeekly: countWeekly(finalStocks),
      message: stillPending
        ? `Weekly averages paused with ${stillPending} names left`
        : `Full exchange scan ready · ${finalStocks.length} quoted names`,
    },
  };
  patch(payload);
  writeCache(payload);
}

async function appendMissingMarkets(generation: number): Promise<void> {
  const alive = () => runtime().generation === generation;
  const existing = runtime().payload.stocks;
  const missing = absentMarkets(existing.map((row) => row.market));
  const report = await fetchListingReport();
  const listings = report.listings.filter((row) => missing.includes(row.market));
  const stocks = new Map(existing.map((row) => [row.symbol, row]));
  if (!alive()) return;
  if (listings.length === 0) {
    patch({
      warning: listingWarningFor(report.listings, report.failures) ?? "The missing market did not load.",
      scan: {
        stage: "ready",
        listed: runtime().payload.scan?.listed ?? existing.length,
        quoted: existing.length,
        withFinancials: countFinancials(existing),
        withWeekly: countWeekly(existing),
        message: scanReadyMessage(existing, runtime().payload.scan?.listed ?? existing.length),
      },
    });
    return;
  }

  const label = missing.includes("US") ? "NYSE, NASDAQ, and AMEX" : "NSE";
  const listed = report.listings.length;
  patch({
    warning: null,
    scan: {
      stage: "quotes",
      listed,
      quoted: existing.length,
      withFinancials: countFinancials(existing),
      withWeekly: countWeekly(existing),
      message: `Adding ${label} (${listings.length} listed names) to the ${existing.length} already loaded…`,
    },
  });

  let session: YahooSession;
  try {
    session = await createYahooSession();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Yahoo session failed";
    patch({
      warning: `Could not add ${label} (${message}).`,
      scan: {
        stage: "ready",
        listed: runtime().payload.scan?.listed ?? existing.length,
        quoted: existing.length,
        withFinancials: countFinancials(existing),
        withWeekly: countWeekly(existing),
        message: scanReadyMessage(existing, runtime().payload.scan?.listed ?? existing.length),
      },
    });
    return;
  }

  const listingsByYahoo = new Map(listings.map((row) => [row.yahooSymbol, row]));
  const symbols = listings.map((row) => row.yahooSymbol);
  const chunkSize = Math.ceil(symbols.length / 4) || 1;
  const chunks: string[][] = [];
  for (let i = 0; i < symbols.length; i += chunkSize) chunks.push(symbols.slice(i, i + chunkSize));
  const quoteMaps = await Promise.all(chunks.map((chunk) => fetchQuoteBatch(session, chunk)));
  for (const quotes of quoteMaps) {
    for (const [symbol, quote] of quotes) {
      const listing = listingsByYahoo.get(symbol);
      if (!listing) continue;
      stocks.set(symbol, snapshotFromListing(listing, quote));
    }
  }
  if (!alive()) return;

  const added = listings
    .map((row) => stocks.get(row.yahooSymbol))
    .filter((row): row is StockSnapshot => Boolean(row));
  let financialsDone = 0;
  const fundPull: FundPull = { session, cooldown: Promise.resolve(), cooling: false };
  patch({
    stocks: Array.from(stocks.values()),
    liveQuoteCount: stocks.size,
    asOf: new Date().toISOString(),
    scan: {
      stage: "fundamentals",
      listed,
      quoted: stocks.size,
      withFinancials: countFinancials(Array.from(stocks.values())),
      withWeekly: countWeekly(Array.from(stocks.values())),
      message: `Quoted ${added.length} ${label} names. Fetching their financials…`,
    },
  });
  await mapPool(added, FUND_CONCURRENCY, async (row) => {
    if (!alive()) return;
    const pulled = await pullFundamentals(fundPull, row.symbol);
    if (!alive()) return;
    const base = stocks.get(row.symbol) ?? row;
    if (pulled.value) stocks.set(row.symbol, applyFundamentals(base, pulled.value));
    else if (!pulled.retryableMiss) stocks.set(row.symbol, markFundamentalsMiss(base));
    financialsDone += 1;
    if (financialsDone % 40 === 0) {
      const current = Array.from(stocks.values());
      patch({
        stocks: current,
        liveQuoteCount: current.length,
        asOf: new Date().toISOString(),
        scan: {
          stage: "fundamentals",
          listed,
          quoted: current.length,
          withFinancials: countFinancials(current),
          withWeekly: countWeekly(current),
          message: `${label} financials ${financialsDone} / ${added.length}`,
        },
      });
      if (financialsDone % 200 === 0) writeCache(runtime().payload);
    }
  });
  if (!alive()) return;

  const weeklyTargets = added
    .map((row) => stocks.get(row.symbol) ?? row)
    .filter((row) => weeklyFetchPending(row));
  patch({
    stocks: Array.from(stocks.values()),
    scan: {
      stage: "weekly",
      listed,
      quoted: stocks.size,
      withFinancials: countFinancials(Array.from(stocks.values())),
      withWeekly: countWeekly(Array.from(stocks.values())),
      message: `Weekly entry averages for ${weeklyTargets.length} new ${label} names…`,
    },
  });
  const spy = await pullWeekly(INDEX.US);
  const nifty = await pullWeekly(INDEX.IN);
  let weeklyDone = 0;
  await mapPool(weeklyTargets, WEEKLY_CONCURRENCY, async (row) => {
    if (!alive()) return;
    try {
      const weekly = await pullWeekly(row.symbol);
      if (!weekly || !alive()) return;
      const index = row.market === "US" ? spy : nifty;
      stocks.set(row.symbol, applyWeekly(stocks.get(row.symbol) ?? row, weekly, index?.return52w ?? null));
    } catch {
      // Leave this name for a later pass.
    }
    weeklyDone += 1;
    if (weeklyDone % 40 === 0) {
      const current = Array.from(stocks.values());
      patch({
        stocks: current,
        asOf: new Date().toISOString(),
        scan: {
          stage: "weekly",
          listed,
          quoted: current.length,
          withFinancials: countFinancials(current),
          withWeekly: countWeekly(current),
          message: `${label} weekly averages ${weeklyDone} / ${weeklyTargets.length}`,
        },
      });
    }
  });
  if (!alive()) return;
  const finalStocks = Array.from(stocks.values());
  const payload: UniversePayload = {
    source: "exchange",
    asOf: new Date().toISOString(),
    liveQuoteCount: finalStocks.length,
    stocks: finalStocks,
    warning: listingWarningFor(finalStocks, report.failures),
    scan: {
      stage: "ready",
      listed,
      quoted: finalStocks.length,
      withFinancials: countFinancials(finalStocks),
      withWeekly: countWeekly(finalStocks),
      message: scanReadyMessage(finalStocks, listed),
    },
  };
  patch(payload);
  writeCache(payload);
}

function startScanJob(generation: number, job: () => Promise<void>, onError: (error: unknown) => void) {
  const current = runtime();
  current.running = new Promise<void>((resolve) => {
    setImmediate(() => {
      void job()
        .catch(onError)
        .finally(() => {
          if (runtime().generation === generation) current.running = null;
          resolve();
        });
    });
  });
}

export function loadUniverse(options?: { refresh?: boolean }): UniversePayload {
  const current = runtime();
  if (options?.refresh) {
    try {
      fs.unlinkSync(cachePath());
    } catch {
      // No cache to drop.
    }
    current.payload = {
      source: "exchange",
      asOf: new Date().toISOString(),
      liveQuoteCount: 0,
      stocks: [],
      warning: null,
      scan: emptyProgress("idle", "Refreshing the full exchange scan…"),
    };
    current.running = null;
    current.generation += 1;
  }

  const hasExchangeList = current.payload.source === "exchange" && current.payload.stocks.length > 100;
  const missingFinancials = current.payload.stocks.filter((row) => !fundamentalsAttempted(row)).length;
  const pendingWeekly = current.payload.stocks.filter((row) => weeklyFetchPending(row)).length;
  const shouldBackfill = hasExchangeList && missingFinancials > 50;
  const marketGap = absentMarkets(current.payload.stocks.map((row) => row.market));
  const shouldAppend = hasExchangeList && marketGap.length > 0;
  const shouldRefreshWeekly = hasExchangeList && !shouldBackfill && !shouldAppend && pendingWeekly > 50;
  if (shouldAppend && !current.running) {
    const listed = current.payload.scan?.listed ?? current.payload.stocks.length;
    const label = marketGap.includes("US") ? "NYSE, NASDAQ, and AMEX" : "NSE";
    patch({
      scan: {
        stage: "listings",
        listed,
        quoted: current.payload.stocks.length,
        withFinancials: countFinancials(current.payload.stocks),
        withWeekly: countWeekly(current.payload.stocks),
        message: `The last scan missed ${label}. Loading that directory now…`,
      },
    });
    const generation = current.generation;
    startScanJob(generation, () => appendMissingMarkets(generation), (error: unknown) => {
      const message = error instanceof Error ? error.message : "Could not add the missing market";
      patch({
        warning: message,
        scan: {
          stage: "ready",
          listed,
          quoted: runtime().payload.stocks.length,
          withFinancials: countFinancials(runtime().payload.stocks),
          withWeekly: countWeekly(runtime().payload.stocks),
          message: scanReadyMessage(runtime().payload.stocks, listed),
        },
      });
    });
  } else if (shouldBackfill && !current.running) {
    const listed = current.payload.scan?.listed ?? current.payload.stocks.length;
    patch({
      scan: {
        stage: "fundamentals",
        listed,
        quoted: current.payload.stocks.length,
        withFinancials: countFinancials(current.payload.stocks),
        withWeekly: countWeekly(current.payload.stocks),
        message: `Filling financials for ${missingFinancials} skipped names, including every NSE stock…`,
      },
    });
    const generation = current.generation;
    startScanJob(generation, () => backfillScan(generation), (error: unknown) => {
      const message = error instanceof Error ? error.message : "Financials backfill failed";
      patch({
        warning: `${message}. Reload to continue.`,
        scan: {
          stage: "ready",
          listed,
          quoted: runtime().payload.stocks.length,
          withFinancials: countFinancials(runtime().payload.stocks),
          withWeekly: countWeekly(runtime().payload.stocks),
          message: "Financials fetch paused. Reload to continue.",
        },
      });
    });
  } else if (shouldRefreshWeekly && !current.running) {
    const listed = current.payload.scan?.listed ?? current.payload.stocks.length;
    patch({
      scan: {
        stage: "weekly",
        listed,
        quoted: current.payload.stocks.length,
        withFinancials: countFinancials(current.payload.stocks),
        withWeekly: countWeekly(current.payload.stocks),
        message: `Loading the average share price over the last quarter for ${pendingWeekly} names…`,
      },
    });
    const generation = current.generation;
    startScanJob(generation, () => refreshEntryAverages(generation), (error: unknown) => {
      const message = error instanceof Error ? error.message : "Weekly average refresh failed";
      patch({
        warning: `${message}. Reload to continue.`,
        scan: {
          stage: "ready",
          listed,
          quoted: runtime().payload.stocks.length,
          withFinancials: countFinancials(runtime().payload.stocks),
          withWeekly: countWeekly(runtime().payload.stocks),
          message: "Weekly average refresh paused. Reload to continue.",
        },
      });
    });
  } else if (!hasExchangeList && !current.running) {
    const generation = current.generation;
    startScanJob(generation, () => runScan(generation), (error: unknown) => {
      const message = error instanceof Error ? error.message : "Scan failed";
      patch(samplePayload(`Full exchange scan failed (${message}). Showing bundled sample snapshots.`));
    });
  }
  return current.payload;
}

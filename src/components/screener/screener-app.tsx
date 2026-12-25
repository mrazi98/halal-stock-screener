"use client";

import { BriefDrawer } from "@/components/screener/brief-drawer";
import { DiffBanner } from "@/components/screener/diff-banner";
import { FilterPanel } from "@/components/screener/filter-panel";
import { ResultsTable } from "@/components/screener/results-table";
import { WatchlistExport } from "@/components/screener/watchlist-export";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { getSampleUniverse, sampleAsOf } from "@/lib/data/materialize";
import { flagsBySymbol, type DiffFlag } from "@/lib/research/diff";
import type { ShortlistDiff } from "@/lib/research/types";
import { applyScreen, marketCounts, meetsMinSize, screenStock } from "@/lib/screen/apply";
import { DEFAULT_FILTERS } from "@/lib/screen/defaults";
import { matchesListQuery, searchRank } from "@/lib/screen/search";
import type { ScreenFilters, UniversePayload } from "@/lib/screen/types";
import { RefreshCw, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

function asOfLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

async function fetchUniverse(refresh = false): Promise<UniversePayload> {
  const response = await fetch(refresh ? "/api/universe?refresh=1" : "/api/universe", {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Universe request failed (${response.status})`);
  }
  return (await response.json()) as UniversePayload;
}

function stillScanning(payload: UniversePayload | null): boolean {
  const stage = payload?.scan?.stage;
  return Boolean(stage && stage !== "ready" && stage !== "error");
}

function sampleFallback(message: string): UniversePayload {
  return {
    source: "sample",
    asOf: sampleAsOf(),
    liveQuoteCount: 0,
    stocks: getSampleUniverse(),
    warning: `${message}. Showing bundled sample snapshots.`,
    scan: null,
  };
}

export function ScreenerApp() {
  const [filters, setFilters] = useState<ScreenFilters>(DEFAULT_FILTERS);
  const [payload, setPayload] = useState<UniversePayload | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [scanEpoch, setScanEpoch] = useState(0);
  const [query, setQuery] = useState("");
  const [diff, setDiff] = useState<ShortlistDiff | null>(null);
  const [briefSymbol, setBriefSymbol] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    async function tick(refresh = scanEpoch > 0) {
      try {
        const body = await fetchUniverse(refresh);
        if (cancelled) return;
        setPayload(body);
        setError(null);
        setStatus("ready");
        if (stillScanning(body)) {
          timer = window.setTimeout(() => {
            void tick(false);
          }, 2000);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not load the universe";
        if (cancelled) return;
        setPayload(sampleFallback(message));
        setError(message);
        setStatus("ready");
      }
    }

    void tick(scanEpoch > 0);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [scanEpoch]);

  useEffect(() => {
    if (!payload) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/shortlist-diff", { cache: "no-store" });
        if (!response.ok) return;
        const body = (await response.json()) as ShortlistDiff;
        if (!cancelled) setDiff(body);
      } catch {
        // Banner is optional; the table still works.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [payload]);

  const counts = useMemo(
    () => marketCounts(payload?.stocks ?? []),
    [payload],
  );
  const rows = useMemo(
    () => (payload ? applyScreen(payload.stocks, filters) : []),
    [payload, filters],
  );
  const needle = query.trim();
  const visibleRows = useMemo(() => {
    if (!needle) return rows;
    return rows
      .filter((row) => matchesListQuery(row, needle))
      .sort(
        (a, b) =>
          (searchRank(a, needle) ?? 9) - (searchRank(b, needle) ?? 9) ||
          b.rankScore - a.rankScore,
      );
  }, [rows, needle]);
  const offList = useMemo(() => {
    if (!needle || !payload || visibleRows.length > 0) return [];
    return payload.stocks
      .filter(
        (stock) =>
          (filters.market === "both" || stock.market === filters.market) &&
          matchesListQuery(stock, needle),
      )
      .sort((a, b) => (searchRank(a, needle) ?? 9) - (searchRank(b, needle) ?? 9))
      .map((stock) => screenStock(stock, filters))
      .filter((row) => !row.passes)
      .slice(0, 8);
  }, [needle, payload, filters, visibleRows.length]);

  const inUniverse =
    filters.market === "both"
      ? counts.US + counts.IN
      : counts[filters.market];
  const rowFlags: Record<string, DiffFlag[]> = diff ? flagsBySymbol(diff) : {};

  return (
    <div className="min-h-full bg-background">
      <header className="border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 md:flex-row md:items-end md:justify-between md:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.18em] text-primary uppercase">
              Muhammed Razi
            </p>
            <h1 className="font-heading mt-1 text-3xl tracking-tight text-foreground md:text-4xl">
              Position screener
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Full NYSE, NASDAQ, AMEX, and NSE cash market. Shariah first, then either a
              good business or simply one that is not losing money, then a weekly trend.
              Companies under $300 million or ₹2,000 crore stay off. Copy the list into
              TradingView, or open 1W / 1M / 3M charts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="hidden sm:inline-flex"
              onClick={() => setScanEpoch((value) => value + 1)}
            >
              <RefreshCw />
              Rescan
            </Button>
            <Sheet>
              <SheetTrigger
                render={
                  <Button variant="outline" className="lg:hidden" />
                }
              >
                <SlidersHorizontal />
                Filters
              </SheetTrigger>
              <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-md">
                <SheetHeader>
                  <SheetTitle>Gates and thresholds</SheetTitle>
                  <SheetDescription>
                    Shariah, a business check, and the weekly trend are on. Switch the business check between a good business and one that is not losing money.
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-6">
                  <FilterPanel
                    filters={filters}
                    onChange={setFilters}
                    universeCount={counts}
                  />
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 md:px-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-sm">
            <FilterPanel
              filters={filters}
              onChange={setFilters}
              universeCount={counts}
            />
          </div>
        </aside>

        <section className="min-w-0 space-y-4">
          {diff ? <DiffBanner diff={diff} onOpenBrief={setBriefSymbol} /> : null}

          {payload?.warning ? (
            <Alert>
              <AlertTitle>
                {payload.source === "sample" ? "Using bundled sample" : "Exchange scan note"}
              </AlertTitle>
              <AlertDescription>{payload.warning}</AlertDescription>
            </Alert>
          ) : null}

          {payload?.scan && payload.scan.stage !== "error" ? (
            <Alert>
              <AlertTitle>
                {payload.scan.stage === "ready" ? "Full exchange scan" : "Scanning exchanges"}
              </AlertTitle>
              <AlertDescription>
                {payload.scan.message} Listed {payload.scan.listed}, quoted{" "}
                {payload.scan.quoted}, financials {payload.scan.withFinancials}, weekly{" "}
                {payload.scan.withWeekly}. As of {asOfLabel(payload.asOf)}.
              </AlertDescription>
            </Alert>
          ) : null}

          {status === "error" && error ? (
            <Alert variant="destructive">
              <AlertTitle>Could not load the universe</AlertTitle>
              <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span>{error}</span>
                <Button size="sm" variant="outline" onClick={() => setScanEpoch((value) => value + 1)}>
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-medium">Names that clear the gates</h2>
              <p className="text-sm text-muted-foreground">
                {status === "loading" && !payload
                  ? "Loading the India + US universe…"
                  : needle
                    ? visibleRows.length > 0
                      ? `${visibleRows.length} of ${rows.length} names match “${needle}”`
                      : `No names on the list match “${needle}”`
                    : `${rows.length} of ${inUniverse} names · ranked by quality + weekly trend. Open a New name for the qualitative brief.`}
              </p>
              <div className="relative mt-3 max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search ticker or company"
                  aria-label="Search the list"
                  className="h-9 pl-8"
                />
              </div>
            </div>
            <WatchlistExport rows={rows} />
          </div>

          {status === "loading" && !payload ? (
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : null}

          {stillScanning(payload) && rows.length === 0 ? (
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : null}

          {status === "ready" && rows.length === 0 && !needle && !stillScanning(payload) ? (
            <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
              <p className="font-heading text-2xl">No names passed</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                Nothing in the {filters.market === "both" ? "India + US" : filters.market === "US" ? "US" : "India"}{" "}
                universe cleared every selected gate. Loosen a slider, include borderline names, or turn a gate off.
              </p>
              <Button className="mt-4" variant="outline" onClick={() => setFilters(DEFAULT_FILTERS)}>
                Reset filters
              </Button>
            </div>
          ) : null}

          {status === "ready" && visibleRows.length > 0 ? (
            <div className="rounded-2xl border border-border bg-card p-2 shadow-sm md:p-3">
              <ResultsTable
                rows={visibleRows}
                flagsBySymbol={rowFlags}
                onOpenBrief={setBriefSymbol}
              />
            </div>
          ) : null}

          {status === "ready" && needle && visibleRows.length === 0 && offList.length > 0 ? (
            <div className="space-y-3">
              <div>
                <h3 className="text-base font-medium">In the universe, off this list</h3>
                <p className="text-sm text-muted-foreground">
                  {offList.length === 8 ? "First 8 matches. " : ""}
                  Hover a gate to see why that name stayed off the list.
                  {offList.some((row) => !meetsMinSize(row, filters))
                    ? " A name under the size floor stays off even when the gates pass."
                    : ""}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-2 shadow-sm md:p-3">
                <ResultsTable
                  rows={offList}
                  flagsBySymbol={rowFlags}
                  onOpenBrief={setBriefSymbol}
                />
              </div>
            </div>
          ) : null}

          {status === "ready" && needle && visibleRows.length === 0 && offList.length === 0 && !stillScanning(payload) ? (
            <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
              <p className="font-heading text-2xl">No match</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                Nothing in the loaded universe has a ticker or company name matching “{needle}”.
              </p>
            </div>
          ) : null}

          <BriefDrawer
            symbol={briefSymbol}
            onOpenChange={(open) => {
              if (!open) setBriefSymbol(null);
            }}
          />

          <p className="pb-8 text-xs leading-relaxed text-muted-foreground">
            Rules engine, not a fatwa, and not investment advice. Business exclusions cover
            conventional banking and insurance, alcohol, gambling, pork, tobacco, adult
            entertainment, weapons, and interest-heavy finance. Financial screens use latest
            reported debt, cash, and receivables versus the average market value over that quarter.
          </p>
        </section>
      </main>
    </div>
  );
}

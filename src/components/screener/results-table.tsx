"use client";

import { DiffBadges } from "@/components/screener/diff-badges";
import { GateBadge } from "@/components/screener/gate-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatCompact, formatPct, formatPrice, marketLabel } from "@/lib/format";
import type { DiffFlag } from "@/lib/research/diff";
import type { ScreenedStock } from "@/lib/screen/types";
import { tradingViewUrl, type ChartInterval } from "@/lib/tradingview";

function TvLinks({ stock }: { stock: ScreenedStock }) {
  const intervals: ChartInterval[] = ["1W", "1M", "3M"];
  return (
    <div className="flex items-center gap-1.5">
      {intervals.map((interval) => (
        <a
          key={interval}
          href={tradingViewUrl(stock, interval)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground hover:border-primary hover:text-primary"
        >
          {interval}
        </a>
      ))}
    </div>
  );
}

function ReasonTip({
  title,
  reasons,
  children,
}: {
  title: string;
  reasons: string[];
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger className="inline-flex">{children}</TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs leading-relaxed">
        <p className="font-medium">{title}</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-3.5">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}

function MetricCell({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="font-mono text-sm">{value}</p>
    </div>
  );
}

export function ResultsTable({
  rows,
  flagsBySymbol,
  onOpenBrief,
}: {
  rows: ScreenedStock[];
  flagsBySymbol?: Record<string, DiffFlag[]>;
  onOpenBrief?: (symbol: string) => void;
}) {
  return (
    <>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ticker</TableHead>
              <TableHead>Market</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Score</TableHead>
              <TableHead>Gates</TableHead>
              <TableHead className="text-right">ROE</TableHead>
              <TableHead className="text-right">FCF yld</TableHead>
              <TableHead className="text-right">Debt/qtr</TableHead>
              <TableHead className="text-right">vs 52w high</TableHead>
              <TableHead>TradingView</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const flags = flagsBySymbol?.[row.symbol] ?? [];
              const openBrief = onOpenBrief && flags.includes("new") ? onOpenBrief : undefined;
              return (
              <TableRow key={row.symbol}>
                <TableCell>
                  <div className="min-w-36">
                    {openBrief ? (
                      <button
                        type="button"
                        onClick={() => openBrief(row.symbol)}
                        className="font-mono text-sm font-medium text-left hover:text-primary hover:underline"
                      >
                        {row.symbol.replace(/\.NS$/, "")}
                      </button>
                    ) : (
                      <p className="font-mono text-sm font-medium">{row.symbol.replace(/\.NS$/, "")}</p>
                    )}
                    <p className="text-xs text-muted-foreground">{row.name}</p>
                    <div className="mt-1">
                      <DiffBadges flags={flags} />
                    </div>
                  </div>
                </TableCell>
                <TableCell>{marketLabel(row.market)}</TableCell>
                <TableCell className="text-right font-mono">
                  {formatPrice(row.price, row.currency)}
                </TableCell>
                <TableCell className="text-right font-mono">
                  {(row.rankScore * 100).toFixed(0)}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <ReasonTip title="Shariah" reasons={row.shariah.reasons}>
                      <GateBadge status={row.shariah.status} label="S" />
                    </ReasonTip>
                    <ReasonTip title="Quality" reasons={row.quality.reasons}>
                      <GateBadge status={row.quality.status} label="Q" />
                    </ReasonTip>
                    <ReasonTip title="Weekly trend" reasons={row.trend.reasons}>
                      <GateBadge status={row.trend.status} label="M" />
                    </ReasonTip>
                  </div>
                </TableCell>
                <TableCell className="text-right font-mono">{formatPct(row.roe)}</TableCell>
                <TableCell className="text-right font-mono">{formatPct(row.fcfYield)}</TableCell>
                <TableCell className="text-right font-mono">
                  {formatPct(row.shariah.debtToMcap)}
                </TableCell>
                <TableCell className="text-right font-mono">
                  {formatPct(row.trend.pctBelowHigh, 0)}
                </TableCell>
                <TableCell>
                  <TvLinks stock={row} />
                </TableCell>
              </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="grid gap-3 md:hidden">
        {rows.map((row) => {
          const flags = flagsBySymbol?.[row.symbol] ?? [];
          const openBrief = onOpenBrief && flags.includes("new") ? onOpenBrief : undefined;
          return (
          <article
            key={row.symbol}
            className="rounded-xl border border-border bg-card p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                {openBrief ? (
                  <button
                    type="button"
                    onClick={() => openBrief(row.symbol)}
                    className="font-mono text-sm font-semibold text-left hover:text-primary hover:underline"
                  >
                    {row.symbol.replace(/\.NS$/, "")}
                  </button>
                ) : (
                  <p className="font-mono text-sm font-semibold">
                    {row.symbol.replace(/\.NS$/, "")}
                  </p>
                )}
                <p className="text-sm text-muted-foreground">{row.name}</p>
                <div className="mt-1">
                  <DiffBadges flags={flags} />
                </div>
              </div>
              <div className="text-right">
                <p className="font-mono text-sm">{formatPrice(row.price, row.currency)}</p>
                <p className="text-xs text-muted-foreground">
                  {marketLabel(row.market)} · score {(row.rankScore * 100).toFixed(0)}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1">
              <GateBadge status={row.shariah.status} label="Shariah" />
              <GateBadge status={row.quality.status} label="Quality" />
              <GateBadge status={row.trend.status} label="Weekly" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <MetricCell label="ROE" value={formatPct(row.roe)} />
              <MetricCell label="FCF yield" value={formatPct(row.fcfYield)} />
              <MetricCell label="Debt / quarter" value={formatPct(row.shariah.debtToMcap)} />
              <MetricCell label="Market cap" value={formatCompact(row.marketCap, row.currency)} />
            </div>
            <div className="mt-4 flex items-center justify-between">
              <p className="text-xs text-muted-foreground">TradingView</p>
              <TvLinks stock={row} />
            </div>
          </article>
          );
        })}
      </div>
    </>
  );
}

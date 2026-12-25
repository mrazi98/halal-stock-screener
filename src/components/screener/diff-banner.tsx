import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { ShortlistDiff } from "@/lib/research/types";

function asOfDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(date);
}

function TickerList({
  label,
  symbols,
  onOpenBrief,
}: {
  label: string;
  symbols: Array<{ symbol: string; extra?: string }>;
  onOpenBrief?: (symbol: string) => void;
}) {
  if (symbols.length === 0) return null;
  return (
    <div className="mt-2 min-w-0">
      <div className="font-medium text-foreground">{label}</div>
      <div className="mt-1 max-h-48 overflow-y-auto overscroll-contain pr-1">
        <ul className="flex flex-wrap gap-x-2 gap-y-1">
          {symbols.map((row) => {
            const text = `${row.symbol.replace(/\.NS$/, "")}${row.extra ?? ""}`;
            return (
              <li key={row.symbol} className="max-w-full">
                {onOpenBrief ? (
                  <button
                    type="button"
                    className="max-w-full text-left font-medium break-words text-foreground hover:text-primary hover:underline"
                    onClick={() => onOpenBrief(row.symbol)}
                  >
                    {text}
                  </button>
                ) : (
                  <span className="break-words">{text}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function DiffBanner({
  diff,
  onOpenBrief,
}: {
  diff: ShortlistDiff;
  onOpenBrief?: (symbol: string) => void;
}) {
  return (
    <Alert className="min-w-0">
      <AlertTitle>This week’s shortlist changes</AlertTitle>
      <AlertDescription className="text-pretty">
        Versus {asOfDay(diff.previousAsOf)}
        {diff.previousSource === "bundled" ? " (bundled sample prior)" : ""}:{" "}
        {diff.newly_added.length} new, {diff.dropped.length} dropped,{" "}
        {diff.borderline_shariah.length} borderline Shariah. Gate flips are from
        the rules engine only. Open a New name for the qualitative brief;
        Dropped and Borderline stay rules-only.
      </AlertDescription>
      <TickerList
        label="New"
        onOpenBrief={onOpenBrief}
        symbols={diff.newly_added.map((row) => ({ symbol: row.symbol }))}
      />
      <TickerList
        label="Dropped"
        symbols={diff.dropped.map((row) => ({
          symbol: row.symbol,
          extra: row.flippedGates.length ? ` (${row.flippedGates.join(", ")})` : "",
        }))}
      />
      <TickerList
        label="Borderline"
        symbols={diff.borderline_shariah.map((row) => ({ symbol: row.symbol }))}
      />
    </Alert>
  );
}

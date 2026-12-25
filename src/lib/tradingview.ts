import type { StockSnapshot } from "@/lib/screen/types";

export type ChartInterval = "1W" | "1M" | "3M";

const TV_INTERVAL: Record<ChartInterval, string> = {
  "1W": "W",
  "1M": "M",
  "3M": "3M",
};

export function tradingViewUrl(
  stock: Pick<StockSnapshot, "tvSymbol">,
  interval: ChartInterval,
): string {
  const params = new URLSearchParams({
    symbol: stock.tvSymbol,
    interval: TV_INTERVAL[interval],
  });
  return `https://www.tradingview.com/chart/?${params.toString()}`;
}

export function tradingViewWatchlist(
  stocks: Array<Pick<StockSnapshot, "tvSymbol">>,
): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const stock of stocks) {
    const symbol = stock.tvSymbol.trim();
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    lines.push(symbol);
  }
  return lines.join("\n");
}

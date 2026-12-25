"use client";

import { Button } from "@/components/ui/button";
import { tradingViewWatchlist } from "@/lib/tradingview";
import type { ScreenedStock } from "@/lib/screen/types";
import { Check, ClipboardCopy, Download } from "lucide-react";
import { useState } from "react";

export function WatchlistExport({ rows }: { rows: ScreenedStock[] }) {
  const [copied, setCopied] = useState(false);
  const text = tradingViewWatchlist(rows);
  const disabled = rows.length === 0;

  async function copy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  function download() {
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "position-screener-tradingview.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => void copy()}>
          {copied ? <Check /> : <ClipboardCopy />}
          {copied ? "Copied" : "Copy TV list"}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={download}>
          <Download />
          Download .txt
        </Button>
      </div>
      <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground">
        TradingView → Watchlist → ⋯ → Import list. Paste or open the file. One
        EXCHANGE:TICKER per line, {rows.length} name{rows.length === 1 ? "" : "s"}.
      </p>
    </div>
  );
}
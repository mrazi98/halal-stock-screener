import assert from "node:assert/strict";
import test from "node:test";
import { tradingViewWatchlist } from "../src/lib/tradingview";

test("TradingView watchlist is one EXCHANGE:TICKER per line", () => {
  const text = tradingViewWatchlist([
    { tvSymbol: "NASDAQ:AAPL" },
    { tvSymbol: "NYSE:GWW" },
    { tvSymbol: "NSE:RELIANCE" },
    { tvSymbol: "NASDAQ:AAPL" },
  ]);
  assert.equal(text, "NASDAQ:AAPL\nNYSE:GWW\nNSE:RELIANCE");
});

test("empty watchlist is an empty string", () => {
  assert.equal(tradingViewWatchlist([]), "");
});

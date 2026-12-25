import { connection } from "next/server";
import { loadUniverse } from "@/lib/data/load";
import { getSampleUniverse, sampleAsOf } from "@/lib/data/materialize";
import { buildTickerBrief, findStock } from "@/lib/research/brief";
import { isBriefEligible } from "@/lib/research/digest";
import { readUniverseCache } from "@/lib/research/snapshot";
import { shortlistDiffFor } from "@/lib/research/workflow";
import type { StockSnapshot } from "@/lib/screen/types";

function locateStock(
  symbol: string,
  live: StockSnapshot[],
  liveAsOf: string,
): { stock: StockSnapshot; asOf: string } | null {
  const fromLive = findStock(live, symbol);
  if (fromLive) return { stock: fromLive, asOf: liveAsOf };
  const cached = readUniverseCache();
  const fromCache = cached ? findStock(cached.stocks, symbol) : null;
  if (fromCache && cached) return { stock: fromCache, asOf: cached.asOf };
  const fromSample = findStock(getSampleUniverse(), symbol);
  if (fromSample) return { stock: fromSample, asOf: sampleAsOf() };
  return null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ symbol: string[] }> },
) {
  await connection();
  try {
    const { symbol: parts } = await context.params;
    const symbol = parts.join("/");
    const noLlm = new URL(request.url).searchParams.get("noLlm") === "1";
    const payload = await loadUniverse();
    const located = locateStock(symbol, payload.stocks, payload.asOf);
    if (!located) {
      return Response.json({ error: `No name matching ${symbol} in the loaded universe` }, { status: 404 });
    }
    const diff = shortlistDiffFor(payload, { persist: false });
    if (!isBriefEligible(located.stock.symbol, diff)) {
      return Response.json(
        { error: "Briefs are only generated for newly added names" },
        { status: 404 },
      );
    }
    const brief = await buildTickerBrief(located.stock, {
      asOf: located.asOf,
      noLlm,
      fetchContext: !noLlm,
    });
    return Response.json(brief);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Brief failed";
    return Response.json({ error: message }, { status: 500 });
  }
}

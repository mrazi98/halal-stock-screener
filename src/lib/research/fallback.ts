import { formatPct } from "@/lib/format";
import type { ScreenedStock } from "@/lib/screen/types";
import type { QualitativeBrief, QualitativeShariahStatus } from "./types";

function pct(value: number): string {
  return formatPct(value);
}

export function deterministicBrief(stock: ScreenedStock): QualitativeBrief {
  const { shariah, quality, trend } = stock;
  let status: QualitativeShariahStatus = "clear";
  if (stock.excludedBusiness || shariah.status === "fail") status = "concern";
  else if (shariah.status === "borderline") status = "review_needed";

  const pieces = [
    stock.excludedBusiness
      ? `The activity screen flags ${stock.excludedBusiness}.`
      : `${stock.name} is in ${stock.sector || "an unclassified sector"}${stock.industry ? ` / ${stock.industry}` : ""}.`,
    `Debt ${pct(shariah.debtToMcap)}, cash-like assets ${pct(shariah.cashToMcap)}, and receivables ${pct(shariah.receivablesToMcap)} versus the quarter’s average market value.`,
    "Impure income as a share of sales is not in this feed, so a name that clears the ratios still needs a filing read for hotel bars, interest, or other mixed lines.",
    "This note does not change the Shariah, quality, or weekly gate verdicts.",
  ];

  const thesisBullets: [string, string, string] = [
    `Quality gate is ${quality.status} (score ${(quality.score * 100).toFixed(0)}): ROE ${pct(stock.roe)}, operating margin ${pct(stock.operatingMargin)}, FCF yield ${pct(stock.fcfYield)}.`,
    `Weekly Minervini gate is ${trend.status}: price ${pct(trend.pctAboveLow)} above the 52-week low and ${pct(trend.pctBelowHigh)} below the 52-week high; RS vs home index ${Number.isFinite(stock.rsVsIndex) ? stock.rsVsIndex.toFixed(2) : "—"}.`,
    `${stock.market === "IN" ? "NSE" : stock.exchange} listing. Rank blend ${(stock.rankScore * 100).toFixed(0)}. Hold horizon is months to years; this is a rules engine, not a fatwa or investment advice.`,
  ];

  const keyRisks: string[] = [];
  if (stock.excludedBusiness) {
    keyRisks.push(`Excluded business: ${stock.excludedBusiness}.`);
  } else if (shariah.status !== "pass") {
    keyRisks.push(shariah.reasons[0] ?? "Shariah ratios are not a clean pass.");
  } else {
    keyRisks.push(
      "AAOIFI impure-income / interest-income < 5% of revenue is not measured here.",
    );
  }
  if (quality.status !== "pass") {
    keyRisks.push(quality.reasons[0] ?? "The business gate is not a clean pass.");
  } else if (trend.status !== "pass") {
    keyRisks.push(trend.reasons[0] ?? "The weekly trend gate is not a clean pass.");
  } else {
    keyRisks.push(
      `Valuation cushion is thin if FCF yield stays at ${pct(stock.fcfYield)} and earnings yield at ${pct(stock.earningsYield)}.`,
    );
  }
  if (keyRisks.length < 2) {
    keyRisks.push("A single quarter’s debt or cash print can still move the AAOIFI ratios.");
  }

  return {
    qualitativeShariahCheck: {
      status,
      explanation: pieces.join(" "),
      confidence: 0.62,
    },
    thesisBullets,
    keyRisks: keyRisks.slice(0, 3),
    source: "deterministic",
  };
}

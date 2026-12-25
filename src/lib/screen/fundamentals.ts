import { BORDERLINE_BAND } from "./defaults";
import type { GateStatus, QualityResult, ScreenFilters, StockSnapshot } from "./types";

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

export function qualityScore(stock: StockSnapshot): number {
  const buyback = stock.shareChange3y < 0 ? Math.min(1, -stock.shareChange3y / 0.08) : 0;
  return (
    0.22 * clamp01(stock.roe / 0.25) +
    0.22 * clamp01(stock.roic / 0.2) +
    0.16 * clamp01(stock.fcfYield / 0.06) +
    0.14 * clamp01(stock.operatingMargin / 0.25) +
    0.1 * clamp01(stock.epsCagr3y / 0.15) +
    0.08 * clamp01(stock.fcfCagr3y / 0.12) +
    0.08 * buyback
  );
}

function near(value: number, floor: number): boolean {
  return value >= floor - BORDERLINE_BAND && value < floor;
}

const NOT_BAD_DILUTION = 0.25;

function evaluateNotBad(stock: StockSnapshot, score: number): QualityResult {
  const figures = [
    ["Return on equity", stock.roe],
    ["Return on assets", stock.roic],
    ["Operating margin", stock.operatingMargin],
  ] as const;
  const known = figures.filter(([, value]) => Number.isFinite(value));
  if (known.length === 0) {
    return {
      status: "fail",
      score,
      reasons: ["No profit figures, so this cannot be called a sound business"],
    };
  }

  const reasons: string[] = [];
  let status: GateStatus = "pass";
  for (const [label, value] of known) {
    if (value < -BORDERLINE_BAND) {
      status = "fail";
      reasons.push(`${label} ${(value * 100).toFixed(1)}% — the business is losing money`);
    } else if (value < 0) {
      if (status !== "fail") status = "borderline";
      reasons.push(`${label} ${(value * 100).toFixed(1)}% is just under zero`);
    }
  }

  if (stock.shareChange3y > NOT_BAD_DILUTION) {
    status = "fail";
    reasons.push(
      `Share count +${(stock.shareChange3y * 100).toFixed(0)}% over 3 years — too many new shares`,
    );
  }

  if (status === "pass") {
    reasons.push("Not losing money on the figures we have. It does not have to be a strong business yet.");
  }
  return { status, reasons, score };
}

export function evaluateQuality(
  stock: StockSnapshot,
  filters: ScreenFilters,
): QualityResult {
  const reasons: string[] = [];
  let status: GateStatus = "pass";
  const score = qualityScore(stock);
  if (filters.qualityMode === "not-bad") return evaluateNotBad(stock, score);

  const hardFails: string[] = [];
  const borderlineNotes: string[] = [];

  if (filters.useRoeFloor) {
    if (!Number.isFinite(stock.roe) || stock.roe < filters.minRoe) {
      hardFails.push(
        Number.isFinite(stock.roe)
          ? `ROE ${(stock.roe * 100).toFixed(1)}% < ${(filters.minRoe * 100).toFixed(0)}%`
          : "ROE unavailable",
      );
    } else if (near(stock.roe, filters.minRoe)) {
      borderlineNotes.push(`ROE ${(stock.roe * 100).toFixed(1)}% is close to the floor`);
    }
  }

  if (filters.useAssetFloor) {
    if (!Number.isFinite(stock.roic) || stock.roic < filters.minRoic) {
      hardFails.push(
        Number.isFinite(stock.roic)
          ? `ROIC ${(stock.roic * 100).toFixed(1)}% < ${(filters.minRoic * 100).toFixed(0)}%`
          : "ROIC unavailable",
      );
    } else if (near(stock.roic, filters.minRoic)) {
      borderlineNotes.push(`ROIC ${(stock.roic * 100).toFixed(1)}% is close to the floor`);
    }
  }

  if (filters.useMarginFloor) {
    if (!Number.isFinite(stock.operatingMargin) || stock.operatingMargin < filters.minOperatingMargin) {
      hardFails.push(
        Number.isFinite(stock.operatingMargin)
          ? `Operating margin ${(stock.operatingMargin * 100).toFixed(1)}% < ${(filters.minOperatingMargin * 100).toFixed(0)}%`
          : "Operating margin unavailable",
      );
    }
  }

  if (stock.shareChange3y > filters.maxShareChange) {
    hardFails.push(
      `Share count +${(stock.shareChange3y * 100).toFixed(1)}% over 3y exceeds ${(filters.maxShareChange * 100).toFixed(0)}% dilution cap`,
    );
  }

  if (stock.epsCagr3y < 0 && stock.fcfCagr3y < 0) {
    hardFails.push("Earnings and FCF both contracted over 3 years");
  }

  const pegOk =
    filters.usePegCap && stock.peg !== null && stock.peg <= filters.maxPeg && stock.peg > 0;
  const fcfOk = filters.useFcfCushion && stock.fcfYield >= filters.minFcfYield;
  const eyOk = filters.useFcfCushion && stock.earningsYield >= filters.minFcfYield;
  if ((filters.useFcfCushion || filters.usePegCap) && !fcfOk && !pegOk && !eyOk) {
    const pegLabel = stock.peg === null ? "n/a" : stock.peg.toFixed(1);
    hardFails.push(
      `No margin of safety: FCF yield ${(stock.fcfYield * 100).toFixed(1)}%, PEG ${pegLabel}, earnings yield ${(stock.earningsYield * 100).toFixed(1)}%`,
    );
  }

  if (hardFails.length > 0) {
    status = "fail";
    reasons.push(...hardFails);
  } else if (borderlineNotes.length > 0 || score < 0.42) {
    status = "borderline";
    reasons.push(...borderlineNotes);
    if (score < 0.42) reasons.push("Quality score is thin versus compounder peers");
  } else {
    reasons.push("Persistent ROE/ROIC, FCF, and a valuation cushion");
  }

  return { status, reasons, score };
}

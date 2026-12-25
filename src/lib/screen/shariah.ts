import { BORDERLINE_BAND } from "./defaults";
import type { GateStatus, ScreenFilters, ShariahResult, StockSnapshot } from "./types";

/** Weekly closes in one calendar quarter. Debt and cash are reported on that same cadence. */
export const SHARIAH_QUARTER_WEEKS = 13;

export type ShariahValueBasis = "quarter" | "ten-week" | "spot";

const BASIS_LABEL: Record<ShariahValueBasis, string> = {
  quarter: "quarter average market value",
  "ten-week": "10-week average market value",
  spot: "today's market value",
};

/**
 * Market value for the Shariah ratios.
 * Shares × the average price over the quarter, so one day's price does not decide.
 * Until that 13-week average is stored, the 10-week average already on the stock is used.
 */
export function shariahMarketValue(stock: StockSnapshot): {
  value: number;
  basis: ShariahValueBasis;
} {
  const spot = stock.marketCap;
  const price = stock.price;
  const quarter = stock.quarterAvgPrice;
  if (spot > 0 && price > 0 && typeof quarter === "number" && quarter > 0) {
    return { value: spot * (quarter / price), basis: "quarter" };
  }
  if (spot > 0 && price > 0 && stock.ma10w > 0) {
    return { value: spot * (stock.ma10w / price), basis: "ten-week" };
  }
  return { value: spot > 0 ? spot : 0, basis: "spot" };
}

function ratioStatus(
  value: number,
  max: number,
  label: string,
  reasons: string[],
): GateStatus {
  if (!Number.isFinite(value)) {
    reasons.push(`${label} unavailable`);
    return "fail";
  }
  if (value >= max) {
    reasons.push(`${label} ${(value * 100).toFixed(1)}% ≥ ${(max * 100).toFixed(0)}% cap`);
    return "fail";
  }
  if (value >= max - BORDERLINE_BAND) {
    reasons.push(
      `${label} ${(value * 100).toFixed(1)}% is within ${Math.round(BORDERLINE_BAND * 100)}pp of the ${(max * 100).toFixed(0)}% cap`,
    );
    return "borderline";
  }
  return "pass";
}

function worse(a: GateStatus, b: GateStatus): GateStatus {
  if (a === "fail" || b === "fail") return "fail";
  if (a === "borderline" || b === "borderline") return "borderline";
  return "pass";
}

export function evaluateShariah(
  stock: StockSnapshot,
  filters: ScreenFilters,
): ShariahResult {
  const reasons: string[] = [];
  const { value: mcap, basis } = shariahMarketValue(stock);
  const valueLabel = BASIS_LABEL[basis];
  const debtToMcap = mcap > 0 ? stock.totalDebt / mcap : Number.POSITIVE_INFINITY;
  const cashToMcap =
    mcap > 0 ? stock.cashAndSecurities / mcap : Number.POSITIVE_INFINITY;
  const receivablesToMcap =
    mcap > 0 ? stock.receivables / mcap : Number.POSITIVE_INFINITY;

  let status: GateStatus = "pass";

  if (stock.excludedBusiness) {
    reasons.push(`Excluded business: ${stock.excludedBusiness}`);
    status = "fail";
  }

  if (filters.useDebtCap) {
    status = worse(
      status,
      ratioStatus(debtToMcap, filters.maxDebtToMcap, `Interest-bearing debt / ${valueLabel}`, reasons),
    );
  }
  if (filters.useCashCap) {
    status = worse(
      status,
      ratioStatus(
        cashToMcap,
        filters.maxCashToMcap,
        `Cash + interest-bearing securities / ${valueLabel}`,
        reasons,
      ),
    );
  }
  if (filters.useReceivablesCap) {
    if (Number.isFinite(receivablesToMcap)) {
      status = worse(
        status,
        ratioStatus(
          receivablesToMcap,
          filters.maxReceivablesToMcap,
          `Accounts receivable / ${valueLabel}`,
          reasons,
        ),
      );
    } else {
      reasons.push("Accounts receivable not in the public feed; skipped");
    }
  }

  if (status === "pass") {
    const capsOn = filters.useDebtCap || filters.useCashCap || filters.useReceivablesCap;
    reasons.push(
      capsOn
        ? `Business is allowed, and the ratios are under the caps versus ${valueLabel}`
        : "Business is allowed",
    );
  }

  return { status, reasons, debtToMcap, cashToMcap, receivablesToMcap };
}

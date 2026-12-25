import type { Currency, GateStatus, Market } from "@/lib/screen/types";

export function formatPct(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatMultiple(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toFixed(digits);
}

export function formatPrice(value: number, currency: Currency): string {
  if (!Number.isFinite(value)) return "—";
  const nf = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: value >= 100 ? 0 : 2,
  });
  return nf.format(value);
}

export function formatCompact(value: number, currency: Currency): string {
  if (!Number.isFinite(value)) return "—";
  const nf = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  });
  return nf.format(value);
}

export function marketLabel(market: Market): string {
  return market === "US" ? "US" : "India";
}

export function gateLabel(status: GateStatus): string {
  if (status === "pass") return "Pass";
  if (status === "borderline") return "Borderline";
  return "Fail";
}

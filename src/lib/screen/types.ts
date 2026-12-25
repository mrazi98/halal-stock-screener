export type Market = "US" | "IN";
export type Exchange = "NASDAQ" | "NYSE" | "AMEX" | "NSE";
export type Currency = "USD" | "INR";
export type GateStatus = "pass" | "fail" | "borderline";
export type DataSource = "live" | "sample" | "exchange";
export type ScanStage =
  | "idle"
  | "listings"
  | "quotes"
  | "fundamentals"
  | "weekly"
  | "ready"
  | "error";

export type ScanProgress = {
  stage: ScanStage;
  listed: number;
  quoted: number;
  withFinancials: number;
  withWeekly: number;
  message: string;
};

export type Profile =
  | "pass"
  | "shariah-borderline"
  | "fail-business"
  | "fail-debt"
  | "fail-cash"
  | "fail-receivables"
  | "fail-quality"
  | "fail-value"
  | "fail-trend"
  | "fail-dilution"
  | "fail-rs";

export type StockSnapshot = {
  symbol: string;
  name: string;
  market: Market;
  exchange: Exchange;
  tvSymbol: string;
  sector: string;
  industry: string;
  currency: Currency;
  excludedBusiness: string | null;
  price: number;
  marketCap: number;
  totalDebt: number;
  cashAndSecurities: number;
  receivables: number;
  roe: number;
  roic: number;
  fcf: number;
  fcfYield: number;
  peg: number | null;
  earningsYield: number;
  operatingMargin: number;
  grossMargin: number;
  revenueCagr3y: number;
  epsCagr3y: number;
  fcfCagr3y: number;
  shareChange3y: number;
  ma10w: number;
  ma30w: number;
  ma40w: number;
  ma40wSlope: number;
  /**
   * Average weekly close over the last 13 weeks.
   * Missing means that average has not been read yet. Zero means the history was too short.
   */
  quarterAvgPrice?: number;
  /** True once the 10/30/40-week averages were computed, even if history is too short. */
  trendLoaded?: boolean;
  high52w: number;
  low52w: number;
  rsVsIndex: number;
  /** True once quoteSummary was read, even when some ratios are missing. */
  fundamentalsLoaded?: boolean;
};

/** Good business is the strict compounder bar. Not-bad only drops businesses that are losing money. */
export type QualityMode = "good" | "not-bad";

export type ScreenFilters = {
  market: "both" | Market;
  requireShariah: boolean;
  requireQuality: boolean;
  qualityMode: QualityMode;
  /** On the not-bad list, leave out names that also pass the good-business bar. */
  hideAlreadyGood: boolean;
  requireTrend: boolean;
  includeBorderline: boolean;
  requireMinSize: boolean;
  minMarketCapUsd: number;
  minMarketCapInr: number;
  maxDebtToMcap: number;
  maxCashToMcap: number;
  maxReceivablesToMcap: number;
  useDebtCap: boolean;
  useCashCap: boolean;
  useReceivablesCap: boolean;
  minRoe: number;
  minRoic: number;
  minFcfYield: number;
  maxPeg: number;
  minOperatingMargin: number;
  maxShareChange: number;
  useRoeFloor: boolean;
  useAssetFloor: boolean;
  useFcfCushion: boolean;
  usePegCap: boolean;
  useMarginFloor: boolean;
  minPctAboveLow: number;
  maxPctBelowHigh: number;
  usePriceAboveWeeklyMas: boolean;
  useWeeklyMaOrder: boolean;
  useWeeklyMaSlope: boolean;
  useAbove52wLow: boolean;
  useNear52wHigh: boolean;
  requireRsOutperform: boolean;
};

export type GateResult = {
  status: GateStatus;
  reasons: string[];
};

export type ShariahResult = GateResult & {
  debtToMcap: number;
  cashToMcap: number;
  receivablesToMcap: number;
};

export type QualityResult = GateResult & {
  score: number;
};

export type TrendResult = GateResult & {
  score: number;
  pctAboveLow: number;
  pctBelowHigh: number;
};

export type ScreenedStock = StockSnapshot & {
  shariah: ShariahResult;
  quality: QualityResult;
  trend: TrendResult;
  rankScore: number;
  passes: boolean;
};

export type UniversePayload = {
  source: DataSource;
  asOf: string;
  liveQuoteCount: number;
  stocks: StockSnapshot[];
  warning: string | null;
  scan?: ScanProgress | null;
};

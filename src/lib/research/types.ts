import type {
  DataSource,
  Exchange,
  GateStatus,
  Market,
  QualityResult,
  ShariahResult,
  TrendResult,
} from "@/lib/screen/types";

export type GateName = "shariah" | "quality" | "trend";

export type CompactScreenedName = {
  symbol: string;
  name: string;
  market: Market;
  exchange: Exchange;
  tvSymbol: string;
  sector: string;
  industry: string;
  passes: boolean;
  shariah: GateStatus;
  quality: GateStatus;
  trend: GateStatus;
  debtToMcap: number | null;
  cashToMcap: number | null;
  receivablesToMcap: number | null;
  qualityScore: number | null;
  marketCap: number | null;
};

export type WeeklySnapshot = {
  asOf: string;
  source: DataSource;
  names: CompactScreenedName[];
};

export type AddedName = {
  symbol: string;
  name: string;
  market: Market;
  shariah: GateStatus;
  quality: GateStatus;
  trend: GateStatus;
};

export type DroppedName = {
  symbol: string;
  name: string;
  market: Market;
  flippedGates: GateName[];
  previous: Record<GateName, GateStatus>;
  current: Record<GateName, GateStatus> | null;
};

export type BorderlineShariahName = {
  symbol: string;
  name: string;
  market: Market;
  passes: boolean;
  debtToMcap: number | null;
  cashToMcap: number | null;
  receivablesToMcap: number | null;
};

export type ShortlistDiff = {
  latestAsOf: string;
  previousAsOf: string;
  previousSource: "cache" | "bundled";
  newly_added: AddedName[];
  dropped: DroppedName[];
  borderline_shariah: BorderlineShariahName[];
};

export type QualitativeShariahStatus = "clear" | "review_needed" | "concern";

export type QualitativeShariahCheck = {
  status: QualitativeShariahStatus;
  explanation: string;
  confidence: number;
};

export type QualitativeBriefBody = {
  qualitativeShariahCheck: QualitativeShariahCheck;
  thesisBullets: [string, string, string];
  keyRisks: string[];
};

export type BriefSource = "llm" | "deterministic" | "cache";

export type QualitativeBrief = QualitativeBriefBody & {
  source: BriefSource;
  model?: string;
  warning?: string;
};

export type CompanyNewsItem = {
  title: string;
  publisher: string;
  publishedAt: string | null;
};

export type CompanyContext = {
  summary: string | null;
  news: CompanyNewsItem[];
};

export type GateFacts = {
  shariah: ShariahResult;
  quality: QualityResult;
  trend: TrendResult;
  passes: boolean;
};

export type TickerBriefResponse = {
  symbol: string;
  name: string;
  asOf: string;
  gates: GateFacts;
  brief: QualitativeBrief;
};

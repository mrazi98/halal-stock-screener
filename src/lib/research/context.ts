import { rawGetJson } from "@/lib/data/http";
import type { CompanyContext, CompanyNewsItem } from "./types";

type SummaryBody = {
  quoteSummary?: {
    result?: Array<{
      assetProfile?: { longBusinessSummary?: string };
    }>;
  };
};

type SearchBody = {
  news?: Array<{ title?: string; publisher?: string; providerPublishTime?: number }>;
};

function asNews(row: { title?: string; publisher?: string; providerPublishTime?: number }): CompanyNewsItem | null {
  const title = row.title?.trim();
  if (!title) return null;
  const publishedAt =
    typeof row.providerPublishTime === "number" && Number.isFinite(row.providerPublishTime)
      ? new Date(row.providerPublishTime * 1000).toISOString()
      : null;
  return {
    title,
    publisher: row.publisher?.trim() || "Yahoo",
    publishedAt,
  };
}

export async function fetchCompanyContext(symbol: string): Promise<CompanyContext> {
  const summaryUrl =
    `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}` +
    `?modules=assetProfile`;
  const newsUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}`;

  const [summaryHit, newsHit] = await Promise.allSettled([
    rawGetJson<SummaryBody>(summaryUrl, { timeoutMs: 8_000 }),
    rawGetJson<SearchBody>(newsUrl, { timeoutMs: 8_000 }),
  ]);

  let summary: string | null = null;
  if (summaryHit.status === "fulfilled" && summaryHit.value.status < 400) {
    const text = summaryHit.value.data.quoteSummary?.result?.[0]?.assetProfile?.longBusinessSummary;
    if (typeof text === "string" && text.trim()) summary = text.trim().slice(0, 1800);
  }

  const news: CompanyNewsItem[] = [];
  if (newsHit.status === "fulfilled" && newsHit.value.status < 400) {
    for (const row of newsHit.value.data.news ?? []) {
      const item = asNews(row);
      if (item) news.push(item);
      if (news.length >= 5) break;
    }
  }

  return { summary, news };
}

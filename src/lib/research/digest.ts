import { shortlistOf } from "./snapshot";
import type {
  CompactScreenedName,
  GateName,
  ShortlistDiff,
  TickerBriefResponse,
  WeeklySnapshot,
} from "./types";

function gateList(gates: GateName[]): string {
  if (gates.length === 0) return "left the default shortlist (no single gate flipped, or the name is gone)";
  return gates.join(", ") + " flipped";
}

function briefBlock(row: TickerBriefResponse): string {
  const q = row.brief.qualitativeShariahCheck;
  const source =
    row.brief.source === "llm"
      ? `AI (${row.brief.model ?? "llm"})`
      : row.brief.source === "cache"
        ? "cached"
        : "deterministic";
  const lines = [
    `### ${row.symbol.replace(/\.NS$/, "")} — ${row.name}`,
    "",
    `**Gates (rules engine, not the model):** Shariah ${row.gates.shariah.status} · Quality ${row.gates.quality.status} · Weekly ${row.gates.trend.status}${row.gates.passes ? "" : " · off the shortlist"}`,
    `**Qualitative Shariah (${source}):** ${q.status} · confidence ${(q.confidence * 100).toFixed(0)}%`,
    "",
    q.explanation,
    "",
    "**Thesis**",
    ...row.brief.thesisBullets.map((bullet) => `- ${bullet}`),
    "",
    "**Key risks**",
    ...row.brief.keyRisks.map((risk) => `- ${risk}`),
  ];
  if (row.brief.warning) lines.push("", `_${row.brief.warning}_`);
  return lines.join("\n");
}

function shortlistLine(row: CompactScreenedName): string {
  return `- ${row.symbol.replace(/\.NS$/, "")} (${row.market}) — S ${row.shariah} · Q ${row.quality} · M ${row.trend}`;
}

export function renderWeeklyDigest(input: {
  latest: WeeklySnapshot;
  diff: ShortlistDiff;
  briefs: TickerBriefResponse[];
}): string {
  const shortlist = shortlistOf(input.latest);
  const { diff, briefs } = input;
  const lines = [
    "# Weekly shortlist digest",
    "",
    `Latest scan: ${diff.latestAsOf}`,
    `Previous snapshot: ${diff.previousAsOf} (${diff.previousSource})`,
    "",
    `Current default shortlist: **${shortlist.length}** names (AAOIFI Shariah, good business, Minervini weekly).`,
    `Newly added: **${diff.newly_added.length}**. Dropped: **${diff.dropped.length}**. Borderline Shariah: **${diff.borderline_shariah.length}**.`,
    "",
    "Gate verdicts come only from the rules engine. The qualitative notes never override them. Impure income as a share of sales is still not measured.",
    "",
    "## Newly added",
    "",
  ];

  if (diff.newly_added.length === 0) {
    lines.push("_None._", "");
  } else {
    for (const row of diff.newly_added) {
      lines.push(
        `- ${row.symbol.replace(/\.NS$/, "")} (${row.market}) — S ${row.shariah} · Q ${row.quality} · M ${row.trend}`,
      );
    }
    lines.push("");
  }

  lines.push("## Dropped", "");
  if (diff.dropped.length === 0) {
    lines.push("_None._", "");
  } else {
    for (const row of diff.dropped) {
      const current = row.current
        ? `now S ${row.current.shariah} · Q ${row.current.quality} · M ${row.current.trend}`
        : "not in the latest universe";
      lines.push(
        `- ${row.symbol.replace(/\.NS$/, "")} (${row.market}) — ${gateList(row.flippedGates)}; ${current}`,
      );
    }
    lines.push("");
  }

  lines.push("## Borderline Shariah", "");
  if (diff.borderline_shariah.length === 0) {
    lines.push("_None._", "");
  } else {
    for (const row of diff.borderline_shariah) {
      lines.push(
        `- ${row.symbol.replace(/\.NS$/, "")} (${row.market}) — ${row.passes ? "still on the list" : "off the default list"}; debt ${row.debtToMcap ?? "—"}, cash ${row.cashToMcap ?? "—"}`,
      );
    }
    lines.push("");
  }

  lines.push("## Current shortlist", "");
  if (shortlist.length === 0) {
    lines.push("_Empty._", "");
  } else {
    for (const row of shortlist) lines.push(shortlistLine(row));
    lines.push("");
  }

  lines.push("## Briefs", "");
  if (briefs.length === 0) {
    lines.push("_No briefs._", "");
  } else {
    for (const brief of briefs) {
      lines.push(briefBlock(brief), "");
    }
  }

  lines.push(
    "---",
    "",
    "Rules engine, not a fatwa, and not investment advice.",
    "",
  );
  return lines.join("\n");
}

function symbolKeys(symbol: string): { full: string; bare: string } {
  const full = decodeURIComponent(symbol).trim().toUpperCase();
  return { full, bare: full.replace(/\.NS$/i, "") };
}

/** LLM and digest briefs are only for names that just joined the shortlist. */
export function isBriefEligible(symbol: string, diff: ShortlistDiff): boolean {
  const needle = symbolKeys(symbol);
  return diff.newly_added.some((row) => {
    const rowKey = symbolKeys(row.symbol);
    return rowKey.full === needle.full || rowKey.bare === needle.bare;
  });
}

export function digestBriefSymbols(diff: ShortlistDiff): string[] {
  return diff.newly_added.map((row) => row.symbol);
}

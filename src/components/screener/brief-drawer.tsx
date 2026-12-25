"use client";

import { GateBadge } from "@/components/screener/gate-badge";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import type { TickerBriefResponse } from "@/lib/research/types";
import { useEffect, useState } from "react";

function statusLabel(status: string): string {
  if (status === "clear") return "Clear";
  if (status === "review_needed") return "Review needed";
  if (status === "concern") return "Concern";
  return status;
}

type BriefState = {
  symbol: string;
  payload: TickerBriefResponse | null;
  error: string | null;
};

export function BriefDrawer({
  symbol,
  onOpenChange,
}: {
  symbol: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [request, setRequest] = useState<BriefState | null>(null);

  useEffect(() => {
    if (!symbol) return;
    const requested = symbol;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/brief/${encodeURIComponent(requested)}`, {
          cache: "no-store",
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `Brief failed (${response.status})`);
        }
        const body = (await response.json()) as TickerBriefResponse;
        if (cancelled) return;
        setRequest({ symbol: requested, payload: body, error: null });
      } catch (err) {
        if (cancelled) return;
        setRequest({
          symbol: requested,
          payload: null,
          error: err instanceof Error ? err.message : "Could not load the brief",
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  const payload = request?.symbol === symbol ? request.payload : null;
  const error = request?.symbol === symbol ? request.error : null;
  const loading = Boolean(symbol) && request?.symbol !== symbol;
  const check = payload?.brief.qualitativeShariahCheck;
  const source =
    payload?.brief.source === "llm"
      ? `AI · ${payload.brief.model ?? "model"}`
      : payload?.brief.source === "cache"
        ? "Cached brief"
        : "Deterministic brief";

  return (
    <Sheet open={Boolean(symbol)} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {payload ? `${payload.symbol.replace(/\.NS$/, "")} · ${payload.name}` : symbol ?? "Research brief"}
          </SheetTitle>
          <SheetDescription>
            Qualitative note on top of the three gates. It never changes a pass, fail, or
            borderline verdict.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-8">
          {loading ? (
            <>
              <Skeleton className="h-8 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </>
          ) : null}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          {payload && check ? (
            <>
              <div className="flex flex-wrap items-center gap-1">
                <GateBadge status={payload.gates.shariah.status} label="Shariah" />
                <GateBadge status={payload.gates.quality.status} label="Quality" />
                <GateBadge status={payload.gates.trend.status} label="Weekly" />
                <Badge variant="outline">{source}</Badge>
              </div>

              <section>
                <h3 className="text-sm font-medium">Qualitative Shariah</h3>
                <p className="mt-1 text-sm">
                  <span className="font-medium">{statusLabel(check.status)}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {(check.confidence * 100).toFixed(0)}% confidence
                  </span>
                </p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {check.explanation}
                </p>
              </section>

              <section>
                <h3 className="text-sm font-medium">Thesis</h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed">
                  {payload.brief.thesisBullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              </section>

              <section>
                <h3 className="text-sm font-medium">Key risks</h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed">
                  {payload.brief.keyRisks.map((risk) => (
                    <li key={risk}>{risk}</li>
                  ))}
                </ul>
              </section>

              {payload.brief.warning ? (
                <p className="text-xs text-muted-foreground">{payload.brief.warning}</p>
              ) : null}

              <p className="text-xs leading-relaxed text-muted-foreground">
                Rules engine first. Impure income as a share of sales is not measured. Not a
                fatwa, and not investment advice.
              </p>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

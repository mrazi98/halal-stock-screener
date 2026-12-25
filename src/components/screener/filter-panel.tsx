"use client";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_FILTERS } from "@/lib/screen/defaults";
import type { ScreenFilters } from "@/lib/screen/types";
import { formatPct } from "@/lib/format";

function sliderValue(value: number | readonly number[]): number {
  if (typeof value === "number") return value;
  return value[0] ?? 0;
}

function Field({
  label,
  value,
  enabled,
  onEnabledChange,
  children,
}: {
  label: string;
  value: string;
  enabled: boolean;
  onEnabledChange: (next: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Checkbox checked={enabled} onCheckedChange={(checked) => onEnabledChange(checked === true)} />
          <span>{label}</span>
        </label>
        <span className="font-mono text-xs text-foreground">{enabled ? value : "Off"}</span>
      </div>
      <div className={enabled ? undefined : "pointer-events-none opacity-40"}>{children}</div>
    </div>
  );
}

function RuleCheck({
  label,
  checked,
  onCheckedChange,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={checked} onCheckedChange={(next) => onCheckedChange(next === true)} />
      {label}
    </label>
  );
}

function GateHeader({
  title,
  description,
  checked,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

export function FilterPanel({
  filters,
  onChange,
  universeCount,
}: {
  filters: ScreenFilters;
  onChange: (next: ScreenFilters) => void;
  universeCount: { US: number; IN: number };
}) {
  const set = (patch: Partial<ScreenFilters>) => onChange({ ...filters, ...patch });
  const total = universeCount.US + universeCount.IN;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Universe
        </p>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {(
            [
              ["both", "Both", total],
              ["US", "US", universeCount.US],
              ["IN", "India", universeCount.IN],
            ] as const
          ).map(([value, label, count]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={filters.market === value ? "default" : "outline"}
              className="h-9 flex-col gap-0 px-1 py-1 text-xs"
              onClick={() => set({ market: value })}
            >
              <span>{label}</span>
              <span className="text-[10px] opacity-70">{count}</span>
            </Button>
          ))}
        </div>
        <div className="mt-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Minimum size</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              US stocks at least $300 million. Indian stocks at least ₹2,000 crore. Below
              that, a normal holding is hard to sell.
            </p>
          </div>
          <Switch
            checked={filters.requireMinSize}
            onCheckedChange={(requireMinSize) => set({ requireMinSize })}
          />
        </div>
      </div>

      <Separator />

      <div className="space-y-4">
        <GateHeader
          title="1 · Shariah"
          description="AAOIFI-style business exclusions. Debt, cash, and receivables are compared with the average market value over the same quarter as those accounts, not today's share price. Borderline names are flagged, not passed."
          checked={filters.requireShariah}
          onCheckedChange={(requireShariah) => set({ requireShariah })}
        />
        <Field
          label="Max debt / quarter value"
          value={formatPct(filters.maxDebtToMcap, 0)}
          enabled={filters.useDebtCap}
          onEnabledChange={(useDebtCap) => set({ useDebtCap })}
        >
          <Slider
            min={0.1}
            max={0.5}
            step={0.01}
            value={[filters.maxDebtToMcap]}
            onValueChange={(value) => set({ maxDebtToMcap: sliderValue(value) })}
          />
        </Field>
        <Field
          label="Max cash + securities / quarter value"
          value={formatPct(filters.maxCashToMcap, 0)}
          enabled={filters.useCashCap}
          onEnabledChange={(useCashCap) => set({ useCashCap })}
        >
          <Slider
            min={0.1}
            max={0.5}
            step={0.01}
            value={[filters.maxCashToMcap]}
            onValueChange={(value) => set({ maxCashToMcap: sliderValue(value) })}
          />
        </Field>
        <Field
          label="Max receivables / quarter value"
          value={formatPct(filters.maxReceivablesToMcap, 0)}
          enabled={filters.useReceivablesCap}
          onEnabledChange={(useReceivablesCap) => set({ useReceivablesCap })}
        >
          <Slider
            min={0.2}
            max={0.7}
            step={0.01}
            value={[filters.maxReceivablesToMcap]}
            onValueChange={(value) => set({ maxReceivablesToMcap: sliderValue(value) })}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={filters.includeBorderline}
            onCheckedChange={(checked) => set({ includeBorderline: checked === true })}
          />
          Include borderline names
        </label>
      </div>

      <Separator />

      <div className="space-y-4">
        <GateHeader
          title="2 · Business"
          description={
            filters.qualityMode === "good"
              ? "A good business: it already earns well, keeps healthy margins, and the price is not stretched."
              : "Not a bad business: it is not losing money. The chart can still qualify it before the business is excellent."
          }
          checked={filters.requireQuality}
          onCheckedChange={(requireQuality) => set({ requireQuality })}
        />
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              ["good", "Good business"],
              ["not-bad", "Not a bad business"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={filters.qualityMode === value ? "default" : "outline"}
              className="h-auto min-h-9 whitespace-normal px-2 py-2 text-xs leading-tight"
              onClick={() => set({ qualityMode: value, requireQuality: true })}
            >
              {label}
            </Button>
          ))}
        </div>
        {filters.qualityMode === "good" ? (
          <>
        <Field
          label="Min ROE"
          value={formatPct(filters.minRoe, 0)}
          enabled={filters.useRoeFloor}
          onEnabledChange={(useRoeFloor) => set({ useRoeFloor })}
        >
          <Slider
            min={0.05}
            max={0.5}
            step={0.01}
            value={[filters.minRoe]}
            onValueChange={(value) => set({ minRoe: sliderValue(value) })}
          />
        </Field>
        <Field
          label="Min return on assets"
          value={formatPct(filters.minRoic, 0)}
          enabled={filters.useAssetFloor}
          onEnabledChange={(useAssetFloor) => set({ useAssetFloor })}
        >
          <Slider
            min={0.05}
            max={0.3}
            step={0.01}
            value={[filters.minRoic]}
            onValueChange={(value) => set({ minRoic: sliderValue(value) })}
          />
        </Field>
        <Field
          label="Min FCF yield"
          value={formatPct(filters.minFcfYield, 0)}
          enabled={filters.useFcfCushion}
          onEnabledChange={(useFcfCushion) => set({ useFcfCushion })}
        >
          <Slider
            min={0}
            max={0.08}
            step={0.005}
            value={[filters.minFcfYield]}
            onValueChange={(value) => set({ minFcfYield: sliderValue(value) })}
          />
        </Field>
        <Field
          label="Max PEG"
          value={filters.maxPeg.toFixed(1)}
          enabled={filters.usePegCap}
          onEnabledChange={(usePegCap) => set({ usePegCap })}
        >
          <Slider
            min={0.5}
            max={5}
            step={0.1}
            value={[filters.maxPeg]}
            onValueChange={(value) => set({ maxPeg: sliderValue(value) })}
          />
        </Field>
        <Field
          label="Min operating margin"
          value={formatPct(filters.minOperatingMargin, 0)}
          enabled={filters.useMarginFloor}
          onEnabledChange={(useMarginFloor) => set({ useMarginFloor })}
        >
          <Slider
            min={0}
            max={0.3}
            step={0.01}
            value={[filters.minOperatingMargin]}
            onValueChange={(value) => set({ minOperatingMargin: sliderValue(value) })}
          />
        </Field>
          </>
        ) : (
          <>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Stays when the profit figures we have are above zero. A loss on any of them
            drops the name. It does not need a high score or a cheap price.
          </p>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox
              checked={filters.hideAlreadyGood}
              onCheckedChange={(checked) => set({ hideAlreadyGood: checked === true })}
            />
            <span>Hide names already on the good-business list</span>
          </label>
          </>
        )}
      </div>

      <Separator />

      <div className="space-y-4">
        <GateHeader
          title="3 · Minervini weekly"
          description="Each line below can be switched off. The sliders set how far a stock must be from its 52-week high and low."
          checked={filters.requireTrend}
          onCheckedChange={(requireTrend) => set({ requireTrend })}
        />
        <RuleCheck
          label="Price above the 10, 30, and 40-week averages"
          checked={filters.usePriceAboveWeeklyMas}
          onCheckedChange={(usePriceAboveWeeklyMas) => set({ usePriceAboveWeeklyMas })}
        />
        <RuleCheck
          label="30-week average above the 40-week"
          checked={filters.useWeeklyMaOrder}
          onCheckedChange={(useWeeklyMaOrder) => set({ useWeeklyMaOrder })}
        />
        <RuleCheck
          label="40-week average rising"
          checked={filters.useWeeklyMaSlope}
          onCheckedChange={(useWeeklyMaSlope) => set({ useWeeklyMaSlope })}
        />
        <Field
          label="Min % above 52-week low"
          value={formatPct(filters.minPctAboveLow, 0)}
          enabled={filters.useAbove52wLow}
          onEnabledChange={(useAbove52wLow) => set({ useAbove52wLow })}
        >
          <Slider
            min={0.1}
            max={0.5}
            step={0.01}
            value={[filters.minPctAboveLow]}
            onValueChange={(value) => set({ minPctAboveLow: sliderValue(value) })}
          />
        </Field>
        <Field
          label="Max % below 52-week high"
          value={formatPct(filters.maxPctBelowHigh, 0)}
          enabled={filters.useNear52wHigh}
          onEnabledChange={(useNear52wHigh) => set({ useNear52wHigh })}
        >
          <Slider
            min={0.05}
            max={0.4}
            step={0.01}
            value={[filters.maxPctBelowHigh]}
            onValueChange={(value) => set({ maxPctBelowHigh: sliderValue(value) })}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={filters.requireRsOutperform}
            onCheckedChange={(checked) => set({ requireRsOutperform: checked === true })}
          />
          Must beat home index (S&P 500 or Nifty 50)
        </label>
      </div>

      <Button type="button" variant="outline" className="w-full" onClick={() => onChange(DEFAULT_FILTERS)}>
        Reset to defaults
      </Button>
    </div>
  );
}

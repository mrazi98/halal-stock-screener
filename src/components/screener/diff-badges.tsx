import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { DiffFlag } from "@/lib/research/diff";

const STYLES: Record<DiffFlag, string> = {
  new: "border-emerald-200 bg-emerald-50 text-emerald-800",
  dropped: "border-rose-200 bg-rose-50 text-rose-800",
  borderline: "border-amber-200 bg-amber-50 text-amber-900",
};

const LABELS: Record<DiffFlag, string> = {
  new: "New",
  dropped: "Dropped",
  borderline: "Borderline",
};

export function DiffBadges({ flags }: { flags: DiffFlag[] }) {
  if (flags.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {flags.map((flag) => (
        <Badge key={flag} variant="outline" className={cn("font-medium", STYLES[flag])}>
          {LABELS[flag]}
        </Badge>
      ))}
    </span>
  );
}

import { Badge } from "@/components/ui/badge";
import { gateLabel } from "@/lib/format";
import type { GateStatus } from "@/lib/screen/types";
import { cn } from "@/lib/utils";

const STYLES: Record<GateStatus, string> = {
  pass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  borderline: "border-amber-200 bg-amber-50 text-amber-900",
  fail: "border-rose-200 bg-rose-50 text-rose-800",
};

export function GateBadge({
  status,
  label,
}: {
  status: GateStatus;
  label?: string;
}) {
  return (
    <Badge variant="outline" className={cn("font-medium", STYLES[status])}>
      {label ? `${label} · ${gateLabel(status)}` : gateLabel(status)}
    </Badge>
  );
}

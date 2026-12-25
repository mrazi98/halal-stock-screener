import type {
  QualitativeBriefBody,
  QualitativeShariahCheck,
  QualitativeShariahStatus,
} from "./types";

const SHARIAH_STATUSES = new Set<QualitativeShariahStatus>([
  "clear",
  "review_needed",
  "concern",
]);

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asConfidence(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value > 1 && value <= 100) return Math.min(1, Math.max(0, value / 100));
  if (value < 0 || value > 1) return null;
  return value;
}

function asBulletList(value: unknown, min: number, max: number): string[] | null {
  if (!Array.isArray(value)) return null;
  const bullets: string[] = [];
  for (const item of value) {
    const text = asNonEmptyString(item);
    if (!text) return null;
    bullets.push(text);
  }
  if (bullets.length < min || bullets.length > max) return null;
  return bullets;
}

export function parseJsonObject(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Response was not JSON");
  }
}

export function validateQualitativeBrief(value: unknown): QualitativeBriefBody | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const checkRaw = record.qualitativeShariahCheck;
  if (!checkRaw || typeof checkRaw !== "object") return null;
  const check = checkRaw as Record<string, unknown>;
  const status = check.status;
  if (typeof status !== "string" || !SHARIAH_STATUSES.has(status as QualitativeShariahStatus)) {
    return null;
  }
  const explanation = asNonEmptyString(check.explanation);
  const confidence = asConfidence(check.confidence);
  if (!explanation || confidence === null) return null;

  const thesis = asBulletList(record.thesisBullets, 3, 3);
  const risks = asBulletList(record.keyRisks, 2, 3);
  if (!thesis || !risks) return null;

  const qualitativeShariahCheck: QualitativeShariahCheck = {
    status: status as QualitativeShariahStatus,
    explanation,
    confidence,
  };

  return {
    qualitativeShariahCheck,
    thesisBullets: [thesis[0]!, thesis[1]!, thesis[2]!],
    keyRisks: risks,
  };
}

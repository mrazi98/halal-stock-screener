import type { ScreenedStock } from "@/lib/screen/types";
import { parseJsonObject, validateQualitativeBrief } from "./schema";
import type { CompanyContext, QualitativeBriefBody } from "./types";

export type LlmProviderKind = "openai" | "anthropic" | "gemini" | "ollama";

export type LlmConfig = {
  provider: LlmProviderKind;
  model: string;
  apiKey?: string;
  baseUrl: string;
};

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

const SYSTEM_PROMPT = `Compact research JSON for a long-horizon screener. Gate verdicts are facts — never recalculate or override them.
Return only: qualitativeShariahCheck {status: clear|review_needed|concern, explanation, confidence 0-1}, thesisBullets (exactly 3 short strings), keyRisks (2-3 short strings).
Qualitative Shariah is a mix/filings read, not the AAOIFI ratio gate. Flag alcohol mix, interest income, or missing impure-income disclosure.`;

export function llmConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): LlmConfig | null {
  const requested = (env.LLM_PROVIDER ?? "").trim().toLowerCase();
  const openaiKey = env.OPENAI_API_KEY?.trim();
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
  const geminiKey = env.GEMINI_API_KEY?.trim() || env.GOOGLE_API_KEY?.trim();
  const openaiBase = env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1";
  const ollamaBase = env.OLLAMA_BASE_URL?.trim() || env.OLLAMA_HOST?.trim() || "http://127.0.0.1:11434";

  if (requested === "openai" || requested === "openai-compatible") {
    if (!openaiKey) return null;
    return {
      provider: "openai",
      model: env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      apiKey: openaiKey,
      baseUrl: openaiBase.replace(/\/$/, ""),
    };
  }
  if (requested === "anthropic") {
    if (!anthropicKey) return null;
    return {
      provider: "anthropic",
      model: env.ANTHROPIC_MODEL?.trim() || "claude-3-5-haiku-latest",
      apiKey: anthropicKey,
      baseUrl: (env.ANTHROPIC_BASE_URL?.trim() || "https://api.anthropic.com").replace(/\/$/, ""),
    };
  }
  if (requested === "gemini" || (!requested && geminiKey)) {
    if (!geminiKey) return null;
    return {
      provider: "gemini",
      model: env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
      apiKey: geminiKey,
      baseUrl: (env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com").replace(
        /\/$/,
        "",
      ),
    };
  }
  if (requested === "ollama") {
    return {
      provider: "ollama",
      model: env.OLLAMA_MODEL?.trim() || "llama3.2",
      baseUrl: ollamaBase.replace(/\/$/, ""),
    };
  }

  if (openaiKey) {
    return {
      provider: "openai",
      model: env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      apiKey: openaiKey,
      baseUrl: openaiBase.replace(/\/$/, ""),
    };
  }
  if (anthropicKey) {
    return {
      provider: "anthropic",
      model: env.ANTHROPIC_MODEL?.trim() || "claude-3-5-haiku-latest",
      apiKey: anthropicKey,
      baseUrl: (env.ANTHROPIC_BASE_URL?.trim() || "https://api.anthropic.com").replace(/\/$/, ""),
    };
  }
  if (geminiKey) {
    return {
      provider: "gemini",
      model: env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
      apiKey: geminiKey,
      baseUrl: (env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com").replace(
        /\/$/,
        "",
      ),
    };
  }
  if (env.OLLAMA_MODEL?.trim() || env.OLLAMA_BASE_URL?.trim() || env.OLLAMA_HOST?.trim()) {
    return {
      provider: "ollama",
      model: env.OLLAMA_MODEL?.trim() || "llama3.2",
      baseUrl: ollamaBase.replace(/\/$/, ""),
    };
  }
  return null;
}

function clip(text: string | null | undefined, max: number): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max)}…`;
}

function roundRatio(value: number): number | null {
  return Number.isFinite(value) ? Number(value.toFixed(4)) : null;
}

export function llmPayload(stock: ScreenedStock, context: CompanyContext | null) {
  return {
    instruction: "Gates are facts. Do not override them.",
    symbol: stock.symbol,
    name: stock.name,
    market: stock.market,
    sector: stock.sector,
    industry: stock.industry,
    excludedBusiness: stock.excludedBusiness,
    gates: {
      shariah: stock.shariah.status,
      quality: stock.quality.status,
      trend: stock.trend.status,
      passes: stock.passes,
    },
    metrics: {
      debtToMcap: roundRatio(stock.shariah.debtToMcap),
      cashToMcap: roundRatio(stock.shariah.cashToMcap),
      receivablesToMcap: roundRatio(stock.shariah.receivablesToMcap),
      roe: roundRatio(stock.roe),
      operatingMargin: roundRatio(stock.operatingMargin),
      fcfYield: roundRatio(stock.fcfYield),
      qualityScore: roundRatio(stock.quality.score),
      rsVsIndex: roundRatio(stock.rsVsIndex),
    },
    summary: clip(context?.summary, 400),
    recentNews: (context?.news ?? []).slice(0, 2).map((item) => clip(item.title, 120)).filter(Boolean),
  };
}

type ChatJson = {
  choices?: Array<{ message?: { content?: string } }>;
  content?: Array<{ text?: string }>;
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  message?: { content?: string };
  response?: string;
};

async function postJson(
  url: string,
  body: unknown,
  headers: Record<string, string>,
  timeoutMs = 25_000,
): Promise<ChatJson> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`LLM HTTP ${response.status}: ${text.slice(0, 240)}`);
  }
  return text ? (JSON.parse(text) as ChatJson) : {};
}

function textFromProvider(provider: LlmProviderKind, data: ChatJson): string {
  if (provider === "openai") {
    const content = data.choices?.[0]?.message?.content;
    if (typeof content === "string") return content;
  }
  if (provider === "anthropic") {
    const text = data.content?.map((part) => part.text ?? "").join("\n");
    if (text) return text;
  }
  if (provider === "gemini") {
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("\n");
    if (text) return text;
  }
  if (provider === "ollama") {
    if (typeof data.message?.content === "string") return data.message.content;
    if (typeof data.response === "string") return data.response;
  }
  throw new Error("LLM response had no text");
}

async function completeJson(config: LlmConfig, user: string): Promise<string> {
  if (config.provider === "openai") {
    const data = await postJson(
      `${config.baseUrl}/chat/completions`,
      {
        model: config.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: user },
        ],
      },
      config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {},
    );
    return textFromProvider("openai", data);
  }
  if (config.provider === "anthropic") {
    const data = await postJson(
      `${config.baseUrl}/v1/messages`,
      {
        model: config.model,
        max_tokens: 800,
        temperature: 0,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: user }],
      },
      {
        "x-api-key": config.apiKey ?? "",
        "anthropic-version": "2023-06-01",
      },
    );
    return textFromProvider("anthropic", data);
  }
  if (config.provider === "gemini") {
    const data = await postJson(
      `${config.baseUrl}/v1beta/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey ?? "")}`,
      {
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 400,
          responseMimeType: "application/json",
        },
      },
      {},
    );
    return textFromProvider("gemini", data);
  }
  const data = await postJson(
    `${config.baseUrl}/api/chat`,
    {
      model: config.model,
      stream: false,
      format: "json",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: user },
      ],
    },
    {},
  );
  return textFromProvider("ollama", data);
}

export async function requestQualitativeBrief(
  stock: ScreenedStock,
  context: CompanyContext | null,
  config: LlmConfig,
): Promise<QualitativeBriefBody> {
  const user = JSON.stringify(llmPayload(stock, context));
  const raw = await completeJson(config, user);
  const parsed = validateQualitativeBrief(parseJsonObject(raw));
  if (!parsed) {
    throw new Error("LLM JSON failed schema validation");
  }
  return parsed;
}

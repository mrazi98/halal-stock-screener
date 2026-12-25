import assert from "node:assert/strict";
import test from "node:test";
import { screenStock } from "../src/lib/screen/apply";
import { DEFAULT_FILTERS } from "../src/lib/screen/defaults";
import { getSampleUniverse } from "../src/lib/data/materialize";
import { buildTickerBrief } from "../src/lib/research/brief";
import { defaultResearchPaths } from "../src/lib/research/paths";
import { parseJsonObject, validateQualitativeBrief } from "../src/lib/research/schema";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const validBody = {
  qualitativeShariahCheck: {
    status: "review_needed",
    explanation: "Hotel F&B is not split, so bar sales are unknown.",
    confidence: 0.71,
  },
  thesisBullets: ["One", "Two", "Three"],
  keyRisks: ["Filing mix", "Debt print"],
};

function tmpPaths() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "screener-brief-"));
  return {
    ...defaultResearchPaths(root),
    bundledPriorPath: path.join(process.cwd(), "data", "samples", "weekly-snapshot-prior.json"),
  };
}

test("schema accepts a strict qualitative brief and drops extra keys", () => {
  const parsed = validateQualitativeBrief({
    ...validBody,
    gates: { shariah: "fail" },
    thesisBullets: ["One", "Two", "Three"],
  });
  assert.ok(parsed);
  assert.equal(parsed?.qualitativeShariahCheck.status, "review_needed");
  assert.equal(parsed?.thesisBullets.length, 3);
  assert.equal(parsed?.keyRisks.length, 2);
  assert.equal("gates" in (parsed ?? {}), false);
});

test("schema rejects the wrong number of thesis bullets or risks", () => {
  assert.equal(
    validateQualitativeBrief({ ...validBody, thesisBullets: ["One", "Two"] }),
    null,
  );
  assert.equal(validateQualitativeBrief({ ...validBody, keyRisks: ["Only one"] }), null);
  assert.equal(
    validateQualitativeBrief({
      ...validBody,
      qualitativeShariahCheck: { ...validBody.qualitativeShariahCheck, status: "pass" },
    }),
    null,
  );
});

test("JSON parser reads a fenced object", () => {
  const parsed = parseJsonObject(`Here you go\n\`\`\`json\n${JSON.stringify(validBody)}\n\`\`\``);
  assert.deepEqual(validateQualitativeBrief(parsed)?.thesisBullets, ["One", "Two", "Three"]);
});

test("invalid LLM JSON falls back to a deterministic brief and keeps gate verdicts", async () => {
  const apple = getSampleUniverse().find((row) => row.symbol === "AAPL");
  assert.ok(apple);
  const screened = screenStock(apple, DEFAULT_FILTERS);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response("not-json {", { status: 200, headers: { "content-type": "application/json" } });
  try {
    const result = await buildTickerBrief(apple, {
      asOf: "2026-10-10T00:00:00.000Z",
      fetchContext: false,
      paths: tmpPaths(),
      llmConfig: {
        provider: "openai",
        model: "mock",
        apiKey: "sk-test",
        baseUrl: "https://example.invalid/v1",
      },
    });
    assert.equal(result.brief.source, "deterministic");
    assert.ok(result.brief.warning);
    assert.equal(result.gates.shariah.status, screened.shariah.status);
    assert.equal(result.gates.quality.status, screened.quality.status);
    assert.equal(result.gates.trend.status, screened.trend.status);
    assert.equal(result.gates.passes, screened.passes);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("LLM extra gate field cannot override the rules engine", async () => {
  const apple = getSampleUniverse().find((row) => row.symbol === "AAPL");
  assert.ok(apple);
  const screened = screenStock(apple, DEFAULT_FILTERS);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                ...validBody,
                qualitativeShariahCheck: {
                  status: "concern",
                  explanation: "Model tried to fail the name.",
                  confidence: 0.99,
                },
                gates: { shariah: "fail", quality: "fail", trend: "fail", passes: false },
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  try {
    const result = await buildTickerBrief(apple, {
      asOf: "2026-10-11T00:00:00.000Z",
      fetchContext: false,
      paths: tmpPaths(),
      llmConfig: {
        provider: "openai",
        model: "mock",
        apiKey: "sk-test",
        baseUrl: "https://example.invalid/v1",
      },
    });
    assert.equal(result.brief.source, "llm");
    assert.equal(result.brief.qualitativeShariahCheck.status, "concern");
    assert.equal(result.gates.shariah.status, screened.shariah.status);
    assert.equal(result.gates.passes, screened.passes);
    assert.notEqual(result.gates.shariah.status, "fail");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("no API key uses the deterministic brief", async () => {
  const apple = getSampleUniverse().find((row) => row.symbol === "AAPL");
  assert.ok(apple);
  const result = await buildTickerBrief(apple, {
    asOf: "2026-10-12T00:00:00.000Z",
    noLlm: true,
    paths: tmpPaths(),
    env: {},
  });
  assert.equal(result.brief.source, "deterministic");
  assert.equal(result.brief.thesisBullets.length, 3);
  assert.ok(result.brief.keyRisks.length >= 2 && result.brief.keyRisks.length <= 3);
});

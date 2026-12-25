import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getSampleUniverse } from "../src/lib/data/materialize";
import { buildTickerBrief, readCachedBrief, writeCachedBrief } from "../src/lib/research/brief";
import { defaultResearchPaths } from "../src/lib/research/paths";

function tmpPaths() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "screener-cache-"));
  return {
    ...defaultResearchPaths(root),
    bundledPriorPath: path.join(process.cwd(), "data", "samples", "weekly-snapshot-prior.json"),
  };
}

test("briefs are cached on disk by symbol and as-of date", async () => {
  const apple = getSampleUniverse().find((row) => row.symbol === "AAPL");
  assert.ok(apple);
  const paths = tmpPaths();
  const asOf = "2026-10-10T00:00:00.000Z";
  const first = await buildTickerBrief(apple, { asOf, noLlm: true, paths });
  assert.equal(first.brief.source, "deterministic");

  const files = fs.readdirSync(paths.briefDir);
  assert.ok(files.some((name) => name.startsWith("AAPL__2026-10-10")));

  const cached = readCachedBrief("AAPL", asOf, paths);
  assert.ok(cached);
  assert.equal(cached?.source, "cache");
  assert.deepEqual(cached?.thesisBullets, first.brief.thesisBullets);

  const second = await buildTickerBrief(apple, {
    asOf,
    paths,
    llmConfig: {
      provider: "openai",
      model: "should-not-run",
      apiKey: "sk-test",
      baseUrl: "https://example.invalid/v1",
    },
  });
  assert.equal(second.brief.source, "cache");
  assert.equal(second.gates.shariah.status, first.gates.shariah.status);
});

test("a different as-of date is a different cache file", () => {
  const paths = tmpPaths();
  writeCachedBrief(
    "MSFT",
    "2026-10-03T00:00:00.000Z",
    {
      qualitativeShariahCheck: {
        status: "clear",
        explanation: "Prior week.",
        confidence: 0.5,
      },
      thesisBullets: ["A", "B", "C"],
      keyRisks: ["R1", "R2"],
      source: "deterministic",
    },
    paths,
  );
  assert.equal(readCachedBrief("MSFT", "2026-10-10T00:00:00.000Z", paths), null);
  assert.ok(readCachedBrief("MSFT", "2026-10-03T00:00:00.000Z", paths));
});

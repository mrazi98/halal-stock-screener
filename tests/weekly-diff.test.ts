import assert from "node:assert/strict";
import test from "node:test";
import { getSampleUniverse, sampleAsOf } from "../src/lib/data/materialize";
import { diffShortlists } from "../src/lib/research/diff";
import { loadBundledPrior, compactSnapshotFromUniverse, shortlistOf } from "../src/lib/research/snapshot";
import type { CompactScreenedName, WeeklySnapshot } from "../src/lib/research/types";

function latestSample(): WeeklySnapshot {
  return compactSnapshotFromUniverse(getSampleUniverse(), sampleAsOf(), "sample");
}

test("bundled prior vs sample shortlist adds AAPL and drops AMZN on Shariah", () => {
  const latest = latestSample();
  const previous = loadBundledPrior();
  const diff = diffShortlists(latest, previous, "bundled");

  const added = new Set(diff.newly_added.map((row) => row.symbol));
  const dropped = new Map(diff.dropped.map((row) => [row.symbol, row]));

  assert.ok(added.has("AAPL"), "AAPL should be newly added versus the bundled prior");
  assert.ok(added.has("COST"));
  assert.ok(added.has("TCS.NS"));

  const amzn = dropped.get("AMZN");
  assert.ok(amzn, "AMZN should drop off the default shortlist");
  assert.deepEqual(amzn?.flippedGates, ["shariah"]);
  assert.equal(amzn?.current?.shariah, "borderline");

  const mrk = dropped.get("MRK");
  assert.ok(mrk);
  assert.ok(mrk?.flippedGates.includes("quality"));

  const pfe = dropped.get("PFE");
  assert.ok(pfe);
  assert.ok(pfe?.flippedGates.includes("trend"));

  const borderline = new Set(diff.borderline_shariah.map((row) => row.symbol));
  assert.ok(borderline.has("AMZN"));
  assert.ok(borderline.has("ORCL"));
  assert.ok(borderline.has("RELIANCE.NS"));
});

test("identical snapshots have an empty add/drop list", () => {
  const latest = latestSample();
  const diff = diffShortlists(latest, latest, "cache");
  assert.equal(diff.newly_added.length, 0);
  assert.equal(diff.dropped.length, 0);
  assert.ok(diff.borderline_shariah.length > 0);
});

test("dropped name missing from latest universe has no flipped gate", () => {
  const latest = latestSample();
  const gone: CompactScreenedName = {
    symbol: "GONE",
    name: "Gone Co",
    market: "US",
    exchange: "NYSE",
    tvSymbol: "NYSE:GONE",
    sector: "Technology",
    industry: "Software",
    passes: true,
    shariah: "pass",
    quality: "pass",
    trend: "pass",
    debtToMcap: 0.1,
    cashToMcap: 0.1,
    receivablesToMcap: 0.1,
    qualityScore: 0.5,
    marketCap: 1e9,
  };
  const previous: WeeklySnapshot = {
    asOf: "2026-10-03T00:00:00.000Z",
    source: "sample",
    names: [...latest.names, gone],
  };
  const diff = diffShortlists(latest, previous, "cache");
  const row = diff.dropped.find((item) => item.symbol === "GONE");
  assert.ok(row);
  assert.deepEqual(row?.flippedGates, []);
  assert.equal(row?.current, null);
});

test("sample shortlist still has both markets", () => {
  const names = shortlistOf(latestSample());
  assert.ok(names.some((row) => row.market === "US"));
  assert.ok(names.some((row) => row.market === "IN"));
});

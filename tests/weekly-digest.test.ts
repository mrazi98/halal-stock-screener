import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getSampleUniverse, sampleAsOf } from "../src/lib/data/materialize";
import { sampleUniversePayload } from "../src/lib/research/snapshot";
import { defaultResearchPaths } from "../src/lib/research/paths";
import { findStock } from "../src/lib/research/brief";
import { runWeeklyDigest } from "../src/lib/research/workflow";
import { digestBriefSymbols, isBriefEligible, renderWeeklyDigest } from "../src/lib/research/digest";
import {
  compactSnapshotFromUniverse,
  listCachedSnapshots,
  loadBundledPrior,
  persistWeeklySnapshot,
} from "../src/lib/research/snapshot";
import { currentSnapshot } from "../src/lib/research/workflow";
import { diffShortlists } from "../src/lib/research/diff";

function tmpPaths() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "screener-digest-"));
  fs.mkdirSync(path.join(root, "data", "samples"), { recursive: true });
  const bundledPriorPath = path.join(root, "data", "samples", "weekly-snapshot-prior.json");
  fs.copyFileSync(
    path.join(process.cwd(), "data", "samples", "weekly-snapshot-prior.json"),
    bundledPriorPath,
  );
  return { ...defaultResearchPaths(root), bundledPriorPath };
}

test("markdown digest names added, dropped, borderline, and briefs", () => {
  const latest = compactSnapshotFromUniverse(getSampleUniverse(), sampleAsOf(), "sample");
  const previous = loadBundledPrior();
  const diff = diffShortlists(latest, previous, "bundled");
  const markdown = renderWeeklyDigest({ latest, diff, briefs: [] });
  assert.match(markdown, /^# Weekly shortlist digest/m);
  assert.match(markdown, /## Newly added/);
  assert.match(markdown, /## Dropped/);
  assert.match(markdown, /## Borderline Shariah/);
  assert.match(markdown, /AAPL/);
  assert.match(markdown, /AMZN/);
  assert.match(markdown, /shariah flipped/);
  assert.match(markdown, /not a fatwa/i);
});

test("digest briefs cover only newly added names, not dropped or borderline", () => {
  const latest = compactSnapshotFromUniverse(getSampleUniverse(), sampleAsOf(), "sample");
  const previous = loadBundledPrior();
  const diff = diffShortlists(latest, previous, "bundled");
  const symbols = digestBriefSymbols(diff);

  assert.ok(symbols.includes("AAPL"));
  assert.ok(symbols.includes("COST"));
  assert.ok(symbols.includes("TCS.NS"));
  assert.ok(!symbols.includes("AMZN"));
  assert.ok(!symbols.includes("ORCL"));
  assert.ok(!symbols.includes("RELIANCE.NS"));
  assert.deepEqual(symbols, diff.newly_added.map((row) => row.symbol));
  assert.equal(isBriefEligible("AAPL", diff), true);
  assert.equal(isBriefEligible("aapl", diff), true);
  assert.equal(isBriefEligible("AMZN", diff), false);
  assert.equal(isBriefEligible("ORCL", diff), false);
  assert.equal(isBriefEligible("RELIANCE.NS", diff), false);
});

test("no newly added names means no briefs even when borderline names exist", () => {
  const latest = compactSnapshotFromUniverse(getSampleUniverse(), sampleAsOf(), "sample");
  const diff = diffShortlists(latest, latest, "cache");
  assert.equal(diff.newly_added.length, 0);
  assert.ok(diff.borderline_shariah.length > 0);
  assert.deepEqual(digestBriefSymbols(diff), []);
  assert.equal(isBriefEligible("AAPL", diff), false);
  assert.equal(isBriefEligible("AMZN", diff), false);
});

test("weekly digest --no-llm writes a clean markdown file", async () => {
  const paths = tmpPaths();
  const { markdown, diff, briefs } = await runWeeklyDigest({
    noLlm: true,
    persist: true,
    paths,
    payload: { ...sampleUniversePayload(), stocks: getSampleUniverse() },
    env: {},
  });
  assert.match(markdown, /^# Weekly shortlist digest/m);
  assert.match(markdown, /## Briefs/);
  assert.match(markdown, /Gates \(rules engine, not the model\)/);
  assert.ok(diff.newly_added.length > 0);
  assert.ok(diff.dropped.length > 0);
  const briefSymbols = new Set(briefs.map((row) => row.symbol));
  for (const row of diff.newly_added) {
    if (findStock(getSampleUniverse(), row.symbol)) assert.ok(briefSymbols.has(row.symbol));
  }
  for (const row of diff.dropped) assert.equal(briefSymbols.has(row.symbol), false);
  for (const row of diff.borderline_shariah) {
    if (!diff.newly_added.some((added) => added.symbol === row.symbol)) {
      assert.equal(briefSymbols.has(row.symbol), false);
    }
  }
  assert.match(markdown, /### AAPL/);
  assert.doesNotMatch(markdown, /### AMZN/);
  assert.doesNotMatch(markdown, /### ORCL/);
  const out = path.join(os.tmpdir(), `digest-${Date.now()}.md`);
  fs.writeFileSync(out, markdown);
  const written = fs.readFileSync(out, "utf8");
  assert.equal(written, markdown);
  assert.doesNotMatch(written, /undefined/);
  assert.doesNotMatch(written, /\[object Object\]/);
});

test("an in-progress scan does not overwrite the weekly snapshot cache", () => {
  const paths = tmpPaths();
  persistWeeklySnapshot(sampleUniversePayload(), paths);
  assert.equal(listCachedSnapshots(paths).length, 1);
  const scanning = {
    ...sampleUniversePayload(),
    asOf: "2026-12-24T00:00:00.000Z",
    stocks: [],
    scan: {
      stage: "quotes" as const,
      listed: 10,
      quoted: 0,
      withFinancials: 0,
      withWeekly: 0,
      message: "Pulling quotes",
    },
  };
  persistWeeklySnapshot(scanning, paths);
  const cached = listCachedSnapshots(paths);
  assert.equal(cached.length, 1);
  assert.equal(cached[0]?.asOf, sampleAsOf());
  const latest = currentSnapshot(scanning, true, paths);
  assert.equal(latest.asOf, sampleAsOf());
  assert.ok(latest.names.length > 0);
});

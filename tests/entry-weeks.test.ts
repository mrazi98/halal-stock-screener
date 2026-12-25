import assert from "node:assert/strict";
import test from "node:test";
import { weeklyMetrics } from "../src/lib/data/yahoo";
import { ENTRY_WEEKS } from "../src/lib/screen/entry-weeks";
import { SHARIAH_QUARTER_WEEKS } from "../src/lib/screen/shariah";

test("entry averages use the 10, 30, and 40-week lengths", () => {
  assert.deepEqual(
    { fast: ENTRY_WEEKS.fast, mid: ENTRY_WEEKS.mid, slow: ENTRY_WEEKS.slow },
    { fast: 10, mid: 30, slow: 40 },
  );
  const short = weeklyMetrics(Array.from({ length: 39 }, () => 10), 10);
  assert.equal(short.ma10w, 10);
  assert.equal(short.ma30w, 10);
  assert.equal(short.ma40w, null);

  const series = Array.from({ length: 44 }, (_, index) => index + 1);
  const metrics = weeklyMetrics(series, 44);
  assert.equal(metrics.ma40w, (5 + 44) / 2);
  assert.ok(metrics.ma40wSlope && metrics.ma40wSlope > 0);
  assert.equal(metrics.ma10w, (35 + 44) / 2);
  assert.equal(SHARIAH_QUARTER_WEEKS, 13);
  assert.equal(metrics.quarterAvgPrice, (32 + 44) / 2);
  assert.equal(short.quarterAvgPrice, 10);
});

import assert from "node:assert/strict";
import test from "node:test";
import { matchesListQuery } from "../src/lib/screen/search";

const sobha = { symbol: "SOBHA.NS", name: "Sobha Limited" };

test("an empty search keeps every name", () => {
  assert.equal(matchesListQuery(sobha, "  "), true);
});

test("search matches a ticker with or without the NSE suffix", () => {
  assert.equal(matchesListQuery(sobha, "sobha"), true);
  assert.equal(matchesListQuery(sobha, "SOBHA.NS"), true);
  assert.equal(matchesListQuery(sobha, "gna"), false);
});

test("search matches the company name", () => {
  assert.equal(matchesListQuery(sobha, "limited"), true);
  assert.equal(matchesListQuery({ symbol: "INDHOTEL.NS", name: "The Indian Hotels Company Limited" }, "indian hotels"), true);
});

test("ubiquity finds Ubiquiti and a two-letter ticker does not match inside other names", () => {
  const ubiquiti = { symbol: "UI", name: "Ubiquiti Inc.", tvSymbol: "NYSE:UI" };
  const liquidity = { symbol: "LQDT", name: "Liquidity Services, Inc.", tvSymbol: "NASDAQ:LQDT" };
  assert.equal(matchesListQuery(ubiquiti, "ubiquity"), true);
  assert.equal(matchesListQuery(ubiquiti, "ubiquiti"), true);
  assert.equal(matchesListQuery(ubiquiti, "UI"), true);
  assert.equal(matchesListQuery(ubiquiti, "NYSE:UI"), true);
  assert.equal(matchesListQuery(liquidity, "UI"), false);
  assert.equal(matchesListQuery(liquidity, "ubiquity"), false);
});

test("a short ticker does not match a name that merely contains those letters", () => {
  assert.equal(matchesListQuery({ symbol: "CI", name: "The Cigna Group", tvSymbol: "NYSE:CI" }, "GNA"), false);
  assert.equal(matchesListQuery({ symbol: "GNA.NS", name: "G N A Axles Limited", tvSymbol: "NSE:GNA" }, "GNA"), true);
  assert.equal(matchesListQuery({ ...sobha, tvSymbol: "NSE:SOBHA" }, "NSE:SOBHA"), true);
});

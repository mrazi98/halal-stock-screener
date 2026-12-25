import assert from "node:assert/strict";
import test from "node:test";
import {
  absentMarkets,
  mergeListings,
  parseNasdaqListed,
  parseNseEquity,
  parseOtherListed,
} from "../src/lib/data/listings";

test("nasdaq listed keeps common stock and drops ETFs, units, warrants", () => {
  const text = `Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares
AAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N
AAAP|Pacer Barings CLO Market Flex ETF|G|N|N|100|Y|N
AACIU|Armada Acquisition Corp. III - Units|G|N|N|100|N|N
AACG|ATA Creativity Global - American Depositary Shares, each representing two common shares|S|N|D|100|N|N
File Creation Time: 1016202621:31|||||||
`;
  const rows = parseNasdaqListed(text);
  assert.deepEqual(
    rows.map((row) => row.yahooSymbol),
    ["AAPL", "AACG"],
  );
  assert.equal(rows[0]?.exchange, "NASDAQ");
  assert.equal(rows[0]?.name, "Apple Inc.");
});

test("other listed keeps NYSE and AMEX common stock, skips Arca ETFs", () => {
  const text = `ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol
A|Agilent Technologies, Inc. Common Stock|N|A|N|100|N|A
AAA|Alternative Access First Priority CLO Bond ETF|P|AAA|Y|100|N|AAA
IMO|Imperial Oil Limited Common Stock|A|IMO|N|100|N|IMO
File Creation Time: 1016202621:31||||||
`;
  const rows = parseOtherListed(text);
  assert.equal(rows.length, 2);
  assert.equal(rows[0]?.exchange, "NYSE");
  assert.equal(rows[1]?.exchange, "AMEX");
  assert.equal(rows[1]?.yahooSymbol, "IMO");
});

test("NSE equity keeps EQ and BE series as .NS symbols", () => {
  const text = `SYMBOL,NAME OF COMPANY, SERIES, DATE OF LISTING, PAID UP VALUE, MARKET LOT, ISIN NUMBER, FACE VALUE
RELIANCE,Reliance Industries Limited,EQ,29-NOV-1995,10,1,INE002A01018,10
SOMETHING,Illiquid Name,BE,03-MAY-1995,10,1,INE000000001,10
TOXIC,Delisting,BZ,03-MAY-1995,10,1,INE000000002,10
`;
  const rows = parseNseEquity(text);
  assert.deepEqual(
    rows.map((row) => row.yahooSymbol),
    ["RELIANCE.NS", "SOMETHING.NS"],
  );
  assert.equal(rows[0]?.exchange, "NSE");
  assert.equal(rows[0]?.market, "IN");
});

test("a NSE-only directory is reported as missing the US market", () => {
  assert.deepEqual(absentMarkets(["IN"]), ["US"]);
  assert.deepEqual(absentMarkets(["US", "IN"]), []);
});

test("mergeListings de-duplicates by Yahoo symbol", () => {
  const merged = mergeListings([
    parseNasdaqListed(`Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares
IBM|IBM - Common Stock|Q|N|N|100|N|N
`),
    parseOtherListed(`ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol
IBM|International Business Machines Corporation Common Stock|N|IBM|N|100|N|IBM
`),
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.exchange, "NASDAQ");
});

import { applyScreen } from "../src/lib/screen/apply";
import { DEFAULT_FILTERS } from "../src/lib/screen/defaults";
import { getSampleUniverse } from "../src/lib/data/materialize";

const universe = getSampleUniverse();
const passing = applyScreen(universe, DEFAULT_FILTERS);
const us = passing.filter((row) => row.market === "US");
const india = passing.filter((row) => row.market === "IN");
const banks = passing.filter((row) =>
  (row.industry === "Banks" || row.excludedBusiness?.includes("banking")),
);

console.log(`universe=${universe.length} pass=${passing.length} US=${us.length} IN=${india.length}`);
if (passing.length < 15) {
  throw new Error(`Expected a usable passing set, got ${passing.length}`);
}
if (us.length < 8 || india.length < 8) {
  throw new Error(`Expected both markets in results: US=${us.length} IN=${india.length}`);
}
if (banks.length > 0) {
  throw new Error(`Banks leaked through Shariah: ${banks.map((row) => row.symbol).join(",")}`);
}

const loosened = applyScreen(universe, {
  ...DEFAULT_FILTERS,
  requireShariah: false,
  requireQuality: false,
  requireTrend: false,
});
if (loosened.length !== universe.length) {
  throw new Error("Turning every gate off should return the full universe");
}

const empty = applyScreen(universe, { ...DEFAULT_FILTERS, minRoe: 0.95 });
if (empty.length !== 0) {
  throw new Error("Absurd ROE floor should yield an empty set");
}

console.log("ok", passing.slice(0, 8).map((row) => row.symbol).join(", "));

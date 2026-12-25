import assert from "node:assert/strict";
import test from "node:test";
import { excludedBusinessFromProfile } from "../src/lib/data/business";

test("banks and insurers are excluded, payment networks are not", () => {
  assert.equal(
    excludedBusinessFromProfile("Financial Services", "Banks - Diversified", "JPMorgan Chase"),
    "conventional banking",
  );
  assert.equal(
    excludedBusinessFromProfile("Financial Services", "Insurance - Property & Casualty", "Chubb"),
    "conventional insurance",
  );
  assert.equal(
    excludedBusinessFromProfile("Financial Services", "Credit Services", "Visa"),
    null,
  );
  assert.equal(
    excludedBusinessFromProfile("Financial Services", "Credit Services", "American Express"),
    "interest-heavy finance",
  );
});

test("tobacco, alcohol, gambling, and defense are excluded", () => {
  assert.equal(
    excludedBusinessFromProfile("Consumer Defensive", "Tobacco", "Altria"),
    "tobacco",
  );
  assert.equal(
    excludedBusinessFromProfile("Consumer Defensive", "Beverages - Brewers", "Molson Coors"),
    "alcohol",
  );
  assert.equal(
    excludedBusinessFromProfile("Consumer Cyclical", "Resorts & Casinos", "Wynn"),
    "gambling",
  );
  assert.equal(
    excludedBusinessFromProfile("Industrials", "Aerospace & Defense", "Lockheed Martin"),
    "weapons",
  );
});

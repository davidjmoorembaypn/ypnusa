import assert from "node:assert/strict";
import { test } from "node:test";
import { monthsCovered } from "./months-covered";

test("months covered rounds down and handles empty or tiny numbers", () => {
  assert.equal(monthsCovered(3500, 99), "35 months");
  assert.equal(monthsCovered(3500, 299), "11 months");
  assert.equal(monthsCovered(150, 99), "1 month");
  assert.equal(monthsCovered(50, 99), "Less than 1 month");
  assert.equal(monthsCovered(3500, 0), "Enter an amount");
});

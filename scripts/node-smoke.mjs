// Proves the built package runs on Node (instructions A3.17).
import assert from "node:assert/strict";
import { failsAt, severityFromRisk } from "../dist/index.js";

assert.equal(failsAt("P1"), true);
assert.equal(severityFromRisk(3, 5), "P0");
console.log("node smoke: ok");

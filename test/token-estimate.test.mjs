import test from "node:test";
import assert from "node:assert/strict";
import { estimateInputTokenUpperBound } from "../src/ai/token-estimate.mjs";

test("returns a conservative UTF-8 token upper bound with provider framing headroom", () => {
  const input = [{ role: "user", content: "Bonjour 👋" }];
  const expected = Buffer.byteLength(JSON.stringify(input), "utf8") + 64;
  assert.equal(estimateInputTokenUpperBound(input), expected);
});

test("rejects non-serializable inference inputs", () => {
  const circular = {};
  circular.self = circular;
  assert.throws(() => estimateInputTokenUpperBound(circular), /serializable/i);
});

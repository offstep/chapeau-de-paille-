import test from "node:test";
import assert from "node:assert/strict";
import {
  validateReconciliationId,
  validateReconciliationList,
  validateReconciliationRelease,
  validateReconciliationSettlement
} from "../src/ai/reconciliation.mjs";

const id = "22222222-2222-4222-8222-222222222222";

test("validates bounded stale-reservation listing filters", () => {
  assert.deepEqual(validateReconciliationList(new URL("https://example.test/api?olderThanMinutes=30&limit=25")), {
    olderThanMinutes: 30, limit: 25
  });
  assert.throws(() => validateReconciliationList(new URL("https://example.test/api?olderThanMinutes=0")), error => error.statusCode === 400);
  assert.throws(() => validateReconciliationList(new URL("https://example.test/api?limit=501")), error => error.statusCode === 400);
});

test("requires provider usage, request ID and evidence before settlement", () => {
  assert.deepEqual(validateReconciliationSettlement({
    inputTokens: 12, outputTokens: 8, inputCostMicroUsd: 12, outputCostMicroUsd: 16,
    providerRequestId: "resp_verified_123", evidence: "Provider usage verified in billing record."
  }), {
    inputTokens: 12, outputTokens: 8, inputCostMicroUsd: 12, outputCostMicroUsd: 16,
    providerRequestId: "resp_verified_123", evidence: "Provider usage verified in billing record."
  });
  assert.throws(() => validateReconciliationSettlement({ inputTokens: -1 }), error => error.statusCode === 400);
  assert.throws(() => validateReconciliationSettlement({
    inputTokens: 1, outputTokens: 1, inputCostMicroUsd: 1, outputCostMicroUsd: 1,
    providerRequestId: "x", evidence: "too short"
  }), error => error.statusCode === 400);
  assert.throws(() => validateReconciliationSettlement({
    inputTokens: Number.MAX_SAFE_INTEGER + 1, outputTokens: 1, inputCostMicroUsd: 1, outputCostMicroUsd: 1,
    providerRequestId: "resp_verified_123", evidence: "Verified provider usage data."
  }), error => error.statusCode === 400);
});

test("release requires an explicit no-charge evidence category and supporting evidence", () => {
  assert.deepEqual(validateReconciliationRelease({
    evidenceType: "provider_confirmed_not_processed",
    evidence: "Provider confirmed this request was not processed."
  }), {
    evidenceType: "provider_confirmed_not_processed",
    evidence: "Provider confirmed this request was not processed."
  });
  assert.throws(() => validateReconciliationRelease({
    evidenceType: "timeout", evidence: "We just waited."
  }), error => error.statusCode === 400);
});

test("validates reservation identifiers", () => {
  assert.equal(validateReconciliationId(id), id);
  assert.throws(() => validateReconciliationId("not-a-uuid"), error => error.statusCode === 400);
});

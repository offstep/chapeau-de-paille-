import test from "node:test";
import assert from "node:assert/strict";
import { evaluateApinexModelAccess } from "../src/domain/apinex-model-policy.mjs";

const freeModel = { id: "free/example-model", tier: "free", available: true };
const paidModel = { id: "provider/example-model", tier: "paid", available: true };

test("APInex is the only admitted inference provider", () => {
  assert.deepEqual(
    evaluateApinexModelAccess({ providerId: "openai", model: freeModel }),
    { allowed: false, tier: null, reason: "provider_not_allowed" }
  );
});

test("free APInex catalogue models remain available when paid authorization is off", () => {
  assert.deepEqual(
    evaluateApinexModelAccess({ providerId: "apinex", model: freeModel }),
    { allowed: true, tier: "free", reason: "free_model_allowed" }
  );
});

test("paid APInex models are denied by default", () => {
  assert.deepEqual(
    evaluateApinexModelAccess({ providerId: "apinex", model: paidModel }),
    { allowed: false, tier: "paid", reason: "paid_models_disabled" }
  );
});

test("paid APInex models remain blocked until spending controls are ready", () => {
  assert.deepEqual(
    evaluateApinexModelAccess({ providerId: "apinex", model: paidModel, paidModelsEnabled: true }),
    { allowed: false, tier: "paid", reason: "paid_spending_controls_unavailable" }
  );
});

test("paid APInex models are admitted only when authorization and spending controls are both true", () => {
  assert.deepEqual(
    evaluateApinexModelAccess({
      providerId: "apinex",
      model: paidModel,
      paidModelsEnabled: true,
      paidSpendingControlsReady: true
    }),
    { allowed: true, tier: "paid", reason: "paid_models_authorized" }
  );
});

test("client-shaped or unavailable catalogue records fail closed", () => {
  assert.equal(evaluateApinexModelAccess({
    providerId: "apinex",
    model: { id: "paid-model", tier: "paid", available: true },
    paidModelsEnabled: false
  }).allowed, false);
  assert.equal(evaluateApinexModelAccess({
    providerId: "apinex",
    model: { id: "free/model", tier: "free", available: false },
    paidModelsEnabled: true
  }).reason, "model_not_in_trusted_catalogue");
  assert.equal(evaluateApinexModelAccess({
    providerId: "apinex",
    model: { id: "free/model", tier: "free" }
  }).allowed, false);
});

test("paid authorization does not accept truthy non-boolean values", () => {
  assert.equal(evaluateApinexModelAccess({
    providerId: "apinex",
    model: paidModel,
    paidModelsEnabled: "true"
  }).allowed, false);
});

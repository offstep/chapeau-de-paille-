import test from "node:test";
import assert from "node:assert/strict";
import { validateWalletRequest, walletDirection } from "../src/domain/wallet.mjs";
import { ACTION, ROLE, authorize } from "../src/domain/policy.mjs";

test("wallet request accepts supported currencies and normalizes input", () => {
  const request = validateWalletRequest({
    requestType: "expense", amount: "5.00", currency: "xof",
    reason: "Achat de crédits API", beneficiary: "État-major"
  });
  assert.equal(request.currency, "XOF");
  assert.equal(request.amount, "5.00");
  assert.equal(request.reason, "Achat de crédits API");
});

test("wallet request rejects zero, invalid currency and short reason", () => {
  assert.throws(() => validateWalletRequest({ requestType: "expense", amount: "0", currency: "EUR", reason: "test" }));
  assert.throws(() => validateWalletRequest({ requestType: "expense", amount: "4", currency: "GBP", reason: "Achat de crédits API" }));
  assert.throws(() => validateWalletRequest({ requestType: "expense", amount: "4", currency: "EUR", reason: "court" }));
});

test("wallet credits and debits are mapped deterministically", () => {
  assert.equal(walletDirection("deposit"), "credit");
  assert.equal(walletDirection("refund"), "credit");
  assert.equal(walletDirection("expense"), "debit");
  assert.equal(walletDirection("payment"), "debit");
  assert.throws(() => walletDirection("salary"));
});

test("only the President can review and execute wallet requests", () => {
  assert.equal(authorize({ role: ROLE.PRESIDENT, action: ACTION.REVIEW_WALLET_REQUEST }).allowed, true);
  assert.equal(authorize({ role: ROLE.AGENT, action: ACTION.REVIEW_WALLET_REQUEST }).allowed, false);
  assert.equal(authorize({ role: ROLE.PRIME_MINISTER, action: ACTION.EXECUTE_WALLET_REQUEST }).allowed, false);
  assert.equal(authorize({ role: ROLE.AGENT, action: ACTION.SUBMIT_WALLET_REQUEST }).allowed, true);
  assert.equal(authorize({ role: ROLE.AGENT, action: ACTION.VIEW_WALLET }).allowed, false);
});

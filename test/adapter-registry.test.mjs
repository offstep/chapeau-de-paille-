import test from "node:test";
import assert from "node:assert/strict";
import { getIntegrationAdapter, registerIntegrationAdapter } from "../src/integrations/adapter-registry.mjs";

test("adapter registry returns registered provider adapters", () => {
  const dispose = registerIntegrationAdapter("example-provider", { test: async () => ({ ok: true }) });
  assert.equal(typeof getIntegrationAdapter("example-provider").test, "function");
  dispose();
  assert.equal(getIntegrationAdapter("example-provider"), null);
});

test("adapter registry rejects invalid registrations", () => {
  assert.throws(() => registerIntegrationAdapter("../unsafe", { test() {} }), /Identifiant fournisseur/);
  assert.throws(() => registerIntegrationAdapter("provider-valid", {}), /fonction test/);
});

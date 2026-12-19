import test from "node:test";
import assert from "node:assert/strict";
import {
  CONNECTORS,
  CONNECTOR_STATUS,
  getConnector,
  isSensitiveConnectorAction,
  listConnectors,
} from "../src/integrations/catalog.mjs";

test("catalogue includes the requested business connectors, all planned and non-connected", () => {
  const expected = [
    "slack", "discord", "notion", "stripe", "hubspot", "meta-business",
    "tiktok-business", "google-analytics", "google-search-console",
    "cloudinary", "n8n", "odoo", "whatsapp-business",
  ];
  for (const id of expected) assert.ok(getConnector(id), `missing connector: ${id}`);
  assert.ok(CONNECTORS.length >= 20);
  assert.ok(CONNECTORS.every((item) => item.status === CONNECTOR_STATUS.planned));
});

test("connector lookup returns a defensive copy", () => {
  const connector = getConnector("shopify");
  assert.equal(connector.provider, "Shopify");
  connector.capabilities.push("unapproved.capability");
  assert.equal(getConnector("shopify").capabilities.includes("unapproved.capability"), false);
});

test("unknown connector actions fail closed", () => {
  assert.equal(isSensitiveConnectorAction("unknown", "anything"), true);
});

test("sensitive operations are identified", () => {
  assert.equal(isSensitiveConnectorAction("gmail", "messages.send"), true);
  assert.equal(isSensitiveConnectorAction("gmail", "messages.read"), false);
  assert.equal(isSensitiveConnectorAction("shopify", "refunds.create"), true);
  assert.equal(isSensitiveConnectorAction("stripe", "refunds.create"), true);
  assert.equal(isSensitiveConnectorAction("meta-business", "ads.create"), true);
  assert.equal(isSensitiveConnectorAction("tiktok-business", "budget.change"), true);
  assert.equal(isSensitiveConnectorAction("whatsapp-business", "messages.send"), true);
  assert.equal(isSensitiveConnectorAction("n8n", "executions.trigger"), true);
  assert.equal(isSensitiveConnectorAction("odoo", "invoices.post"), true);
});

test("catalogue can be filtered by status", () => {
  assert.equal(listConnectors({ status: CONNECTOR_STATUS.configured }).length, 0);
  assert.equal(listConnectors({ status: CONNECTOR_STATUS.planned }).length, CONNECTORS.length);
});

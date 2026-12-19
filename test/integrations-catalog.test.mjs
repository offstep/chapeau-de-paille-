import test from "node:test";
import assert from "node:assert/strict";
import {
  CONNECTORS,
  CONNECTOR_STATUS,
  getConnector,
  isSensitiveConnectorAction,
  listConnectors,
} from "../src/integrations/catalog.mjs";

test("catalogue starts with planned, non-connected integrations", () => {
  assert.ok(CONNECTORS.length >= 10);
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
});

test("catalogue can be filtered by status", () => {
  assert.equal(listConnectors({ status: CONNECTOR_STATUS.configured }).length, 0);
  assert.equal(listConnectors({ status: CONNECTOR_STATUS.planned }).length, CONNECTORS.length);
});

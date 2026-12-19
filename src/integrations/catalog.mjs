/**
 * Catalogue déclaratif des connecteurs prévus pour Chapeau de Paille.
 * Ce catalogue ne connecte aucun compte et n'accorde aucune permission.
 * L'exécution réelle passe par la passerelle d'autorisation du runtime.
 */

export const CONNECTOR_STATUS = Object.freeze({
  planned: "planned",
  available: "available",
  configured: "configured",
  disabled: "disabled",
});

export const CONNECTORS = Object.freeze([
  {
    id: "google-drive",
    provider: "Google",
    service: "Drive",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["files.search", "files.read", "folders.create", "files.create"],
    sensitiveActions: ["files.create", "files.update", "files.delete", "sharing.change"],
  },
  {
    id: "gmail",
    provider: "Google",
    service: "Gmail",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["messages.search", "messages.read", "drafts.create"],
    sensitiveActions: ["messages.send", "messages.delete", "filters.update"],
  },
  {
    id: "google-calendar",
    provider: "Google",
    service: "Calendar",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["events.list", "availability.read"],
    sensitiveActions: ["events.create", "events.update", "events.delete", "invitations.send"],
  },
  {
    id: "google-docs",
    provider: "Google",
    service: "Docs",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["documents.read", "documents.create_draft"],
    sensitiveActions: ["documents.publish", "documents.share", "documents.delete"],
  },
  {
    id: "google-sheets",
    provider: "Google",
    service: "Sheets",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["spreadsheets.read", "spreadsheets.create_draft"],
    sensitiveActions: ["spreadsheets.update", "spreadsheets.share", "spreadsheets.delete"],
  },
  {
    id: "browser",
    provider: "Browser",
    service: "Isolated Playwright / Chrome",
    status: CONNECTOR_STATUS.planned,
    access: "scoped",
    capabilities: ["pages.navigate", "pages.extract", "screenshots.capture", "downloads.fetch"],
    sensitiveActions: ["forms.submit", "accounts.change", "purchases.commit", "content.publish"],
  },
  {
    id: "youtube",
    provider: "Google",
    service: "YouTube",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["videos.search", "channels.read", "analytics.read"],
    sensitiveActions: ["videos.upload", "videos.update", "comments.publish", "videos.delete"],
  },
  {
    id: "shopify",
    provider: "Shopify",
    service: "Admin API",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["products.read", "orders.read", "inventory.read", "customers.read", "analytics.read"],
    sensitiveActions: ["products.write", "orders.fulfill", "inventory.write", "refunds.create", "discounts.create"],
  },
  {
    id: "slack-or-discord",
    provider: "Communications",
    service: "Slack or Discord",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["messages.read", "channels.read", "notifications.draft"],
    sensitiveActions: ["messages.send", "channels.manage", "members.invite"],
  },
  {
    id: "notion",
    provider: "Notion",
    service: "Workspace",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["pages.search", "pages.read", "pages.create_draft"],
    sensitiveActions: ["pages.publish", "pages.share", "pages.delete"],
  },
  {
    id: "stripe",
    provider: "Stripe",
    service: "Payments",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["balances.read", "payments.read", "invoices.read"],
    sensitiveActions: ["refunds.create", "payments.capture", "payouts.create"],
  },
]);

export function listConnectors({ status } = {}) {
  return CONNECTORS
    .filter((connector) => !status || connector.status === status)
    .map((connector) => structuredClone(connector));
}

export function getConnector(connectorId) {
  const connector = CONNECTORS.find(({ id }) => id === connectorId);
  return connector ? structuredClone(connector) : null;
}

export function isSensitiveConnectorAction(connectorId, operation) {
  const connector = CONNECTORS.find(({ id }) => id === connectorId);
  if (!connector) return true;
  return connector.sensitiveActions.includes(operation);
}

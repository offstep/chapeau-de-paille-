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
    id: "slack",
    provider: "Slack",
    service: "Workspace API",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["messages.search", "messages.read", "channels.read", "notifications.draft"],
    sensitiveActions: ["messages.send", "channels.manage", "members.invite", "files.upload"],
  },
  {
    id: "discord",
    provider: "Discord",
    service: "Bot API",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["guilds.read", "channels.read", "messages.read", "notifications.draft"],
    sensitiveActions: ["messages.send", "channels.manage", "members.manage", "webhooks.create"],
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
    id: "hubspot",
    provider: "HubSpot",
    service: "CRM",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["contacts.read", "companies.read", "deals.read", "engagements.read"],
    sensitiveActions: ["contacts.write", "deals.write", "emails.send", "workflows.publish"],
  },
  {
    id: "meta-business",
    provider: "Meta",
    service: "Instagram / Facebook Graph and Marketing APIs",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["pages.read", "instagram.insights.read", "ads.insights.read", "campaigns.draft"],
    sensitiveActions: ["posts.publish", "ads.create", "ads.update", "budget.change", "messages.send"],
  },
  {
    id: "tiktok-business",
    provider: "TikTok",
    service: "TikTok for Business API",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["advertisers.read", "campaigns.read", "reports.read", "campaigns.draft"],
    sensitiveActions: ["campaigns.create", "campaigns.update", "ads.publish", "budget.change"],
  },
  {
    id: "google-analytics",
    provider: "Google",
    service: "Analytics Data API",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["properties.list", "reports.run", "realtime.read"],
    sensitiveActions: ["properties.configure", "data_streams.update", "audiences.publish"],
  },
  {
    id: "google-search-console",
    provider: "Google",
    service: "Search Console API",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["sites.list", "search_analytics.query", "sitemaps.list"],
    sensitiveActions: ["sitemaps.submit", "sites.add", "sites.delete"],
  },
  {
    id: "cloudinary",
    provider: "Cloudinary",
    service: "Media API",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["assets.search", "assets.read", "transformations.preview"],
    sensitiveActions: ["assets.upload", "assets.overwrite", "assets.delete", "transformations.create"],
  },
  {
    id: "n8n",
    provider: "n8n",
    service: "Workflow API",
    status: CONNECTOR_STATUS.planned,
    access: "scoped",
    capabilities: ["workflows.list", "workflows.read", "executions.read"],
    sensitiveActions: ["workflows.create", "workflows.update", "workflows.activate", "executions.trigger", "credentials.update"],
  },
  {
    id: "odoo",
    provider: "Odoo",
    service: "ERP API",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["products.read", "partners.read", "orders.read", "invoices.read", "inventory.read"],
    sensitiveActions: ["orders.confirm", "invoices.post", "payments.register", "inventory.write", "accounting.write"],
  },
  {
    id: "whatsapp-business",
    provider: "Meta",
    service: "WhatsApp Business Platform",
    status: CONNECTOR_STATUS.planned,
    access: "read",
    capabilities: ["templates.read", "messages.status.read", "contacts.read"],
    sensitiveActions: ["messages.send", "templates.create", "templates.submit", "phone_numbers.manage"],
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

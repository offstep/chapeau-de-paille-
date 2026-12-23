const adapters = new Map();

export function registerIntegrationAdapter(providerId, adapter) {
  if (typeof providerId !== "string" || !/^[a-z0-9][a-z0-9._-]{1,100}$/i.test(providerId)) {
    throw new TypeError("Identifiant fournisseur invalide.");
  }
  if (!adapter || typeof adapter !== "object" || typeof adapter.test !== "function") {
    throw new TypeError("Un adaptateur doit exposer une fonction test().");
  }
  adapters.set(providerId, Object.freeze({ ...adapter }));
  return () => adapters.delete(providerId);
}

export function getIntegrationAdapter(providerId) {
  return adapters.get(providerId) ?? null;
}

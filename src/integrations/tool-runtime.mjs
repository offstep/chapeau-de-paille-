export function validateIntegrationToolInput(providerId, toolKey, input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Object.assign(new Error("Un objet input est obligatoire."), { statusCode: 400 });
  const valid = (["openai","anthropic","google-gemini","mistral"].includes(providerId) && toolKey==="generate_text") ||
    (["tavily","brave-search"].includes(providerId) && toolKey==="web_search") ||
    (providerId==="firecrawl" && toolKey==="scrape_url");
  if (!valid) throw Object.assign(new Error("Outil inconnu ou non autorisé pour ce fournisseur."), { statusCode: 400 });
  return input;
}

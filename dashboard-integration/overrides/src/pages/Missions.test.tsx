import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
Object.assign(globalThis, { __API_URL__: "http://127.0.0.1:3000", matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }) });
const { DirectMissionsPage, MissionMarkdown, titleFromObjective, preserveConnectedProviders, providerOptionLabel, modelOptionLabel, missionResultText } = await import("./Missions");

test("mission composer offers a single objective field and one launch action", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.match(html, /Quelle mission doit être accomplie/);
  assert.match(html, /aria-label="Objectif de la mission"/);
  assert.match(html, /Lancer la mission/);
  assert.match(html, /compétences déjà enregistrées/);
});

test("mission composer keeps agent staffing automatic but requires a connected provider and model", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.doesNotMatch(html, /Compétences nécessaires|Pôle souhaité|Projet associé/);
  assert.match(html, /Fournisseur IA/);
  assert.match(html, /Modèle IA/);
  assert.match(html, /Agent et pôle attribués automatiquement/);
});

test("mission title is generated from the first sentence of the objective", () => {
  assert.equal(titleFromObjective("Analyse le marché au Bénin. Donne trois opportunités."), "Analyse le marché au Bénin");
  assert.equal(titleFromObjective("   Prépare un rapport\nAjoute des recommandations"), "Prépare un rapport");
});

test("mission history renders a real loading state and no simulated execution result", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.match(html, /Historique des missions/);
  assert.match(html, /Chargement des missions/);
  assert.match(html, /Le fournisseur et le modèle sont validés côté serveur/);
});


test("mission provider choices show every connected provider and retain pricing status per model", () => {
  const providers = [
    {
      connectionId: "anthropic-connection",
      providerId: "anthropic",
      providerName: "Anthropic",
      displayName: "Claude",
      models: [
        { id: "claude-opus-5-6", name: "Claude Opus 5.6", pricingConfigured: true },
        { id: "claude-sonnet-unpriced", name: "Claude Sonnet", pricingConfigured: false }
      ]
    },
    {
      connectionId: "openai-connection",
      providerId: "openai",
      providerName: "OpenAI",
      displayName: "OpenAI",
      models: [{ id: "gpt-unpriced", name: "GPT Unpriced", pricingConfigured: false }]
    },
    {
      connectionId: "google-connection",
      providerId: "google-gemini",
      providerName: "Google",
      displayName: "Gemini",
      models: [{ id: "gemini-unpriced", name: "Gemini", pricingConfigured: false }]
    },
    {
      connectionId: "mistral-connection",
      providerId: "mistral",
      providerName: "Mistral",
      displayName: "Mistral",
      models: [{ id: "mistral-unpriced", name: "Mistral Large", pricingConfigured: false }]
    }
  ];
  const result = preserveConnectedProviders(providers);
  assert.deepEqual(result.map(provider => provider.providerId), ["anthropic", "openai", "google-gemini", "mistral"]);
  assert.equal(result[1].models[0].pricingConfigured, false);
});

test("mission provider selector clearly distinguishes custom API-compatible connections from native providers", () => {
  assert.equal(providerOptionLabel({
    connectionId: "custom-connection",
    providerId: "custom-12345678-1234-1234-1234-123456789012",
    providerName: "APInex",
    displayName: "APInex",
    models: []
  }), "APInex — API personnalisée");
  assert.equal(providerOptionLabel({
    connectionId: "anthropic-connection",
    providerId: "anthropic",
    providerName: "Anthropic",
    displayName: "Anthropic — Claude | Chapeau de Paille",
    models: []
  }), "Anthropic — Claude | Chapeau de Paille");
});

test("mission result viewer extracts persisted provider output without starting a new run", () => {
  assert.equal(missionResultText({ text: "Réponse complète du modèle" }), "Réponse complète du modèle");
  assert.equal(missionResultText({ outputText: "Réponse Responses API" }), "Réponse Responses API");
  assert.equal(missionResultText({ response: { outputText: "Réponse imbriquée" } }), "Réponse imbriquée");
  assert.equal(missionResultText("  Résultat texte  "), "Résultat texte");
  assert.equal(missionResultText(null), "");
  assert.equal(missionResultText({ text: "   " }), "");
});

test("mission model selector shows the exact provider model identifier", () => {
  assert.equal(modelOptionLabel({ id: "deepseek-v4-pro", name: "DeepSeek V4 Pro" }), "DeepSeek V4 Pro (deepseek-v4-pro)");
  assert.equal(modelOptionLabel({ id: "gpt-6.3-astra", name: "gpt-6.3-astra" }), "gpt-6.3-astra");
});


test("mission result Markdown is rendered as readable headings, emphasis and lists", () => {
  const html = renderToStaticMarkup(React.createElement(MissionMarkdown, { content: "### Résultat\nNon applicable : mission en cours.\n\n### Éléments réalisés\n1. **Analyse du contexte** : objectif compris.\n2. **Recherche initiale** : critères identifiés.\n\n---\n\n**Idée suggérée :** SkillSwap" }));
  assert.match(html, /<h3/);
  assert.match(html, /<strong[^>]*>Analyse du contexte<\/strong>/);
  assert.match(html, /<ol/);
  assert.match(html, /<li/);
  assert.match(html, /<hr/);
  assert.match(html, /<strong[^>]*>Idée suggérée :<\/strong>/);
});

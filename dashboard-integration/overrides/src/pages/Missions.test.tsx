import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
Object.assign(globalThis, { __API_URL__: "http://127.0.0.1:3000", matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }) });
const { DirectMissionsPage, titleFromObjective } = await import("./Missions");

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

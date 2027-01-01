import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
Object.assign(globalThis, { __API_URL__: "http://127.0.0.1:3000", matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }) });
const { DirectMissionsPage } = await import("./Missions");

test("mission composer offers a single objective field and one launch action", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.match(html, /Quelle mission doit être accomplie/);
  assert.match(html, /aria-label="Objectif de la mission"/);
  assert.match(html, /Lancer la mission/);
  assert.match(html, /compétences déjà enregistrées/);
});

test("mission composer does not require skills, a pole, a project, or a model", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.doesNotMatch(html, /Compétences nécessaires|Pôle souhaité|Projet associé|Sélectionner un modèle/);
  assert.match(html, /Agent et pôle attribués automatiquement/);
});

test("mission history renders truthful statuses and no simulated execution result", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.match(html, /Historique des missions/);
  assert.match(html, /Aucune mission pour le moment/);
  assert.match(html, /Aucun résultat d'exécution n'est annoncé/);
});

import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
Object.assign(globalThis, { __API_URL__: "http://127.0.0.1:3000", matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }) });
const { DirectMissionsPage } = await import("./Missions");

test("missions workspace exposes its operational overview and accessible filters", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.match(html, /Pilotage opérationnel/);
  assert.match(html, /De l’objectif à l’exécution/);
  assert.match(html, /Toutes les missions/);
  assert.match(html, /En cours/);
  assert.match(html, /À traiter/);
  assert.match(html, /Terminées/);
  assert.match(html, /aria-label="Rechercher une mission"/);
  assert.match(html, /aria-label="Filtrer par statut"/);
  assert.match(html, /aria-label="Filtrer par priorité"/);
  assert.match(html, /Gérer les missions/);
});

test("missions workspace keeps a responsive card grid and truthful execution state", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.match(html, /sm:grid-cols-2 xl:grid-cols-3/);
  assert.match(html, /Le lancement automatique des agents et l’exécution IA ne sont pas activés/);
});

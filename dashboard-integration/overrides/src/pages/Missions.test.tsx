import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
Object.assign(globalThis, { __API_URL__: "http://127.0.0.1:3000", matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }) });
const { DirectMissionsPage } = await import("./Missions");

test("direct mission page exposes accessible provider, model and message controls", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.match(html, /Échange direct avec le modèle IA choisi/);
  assert.match(html, /Aucun agent ni pôle n(?:&#x27;|')est mobilisé/);
  assert.match(html, /<label[^>]*>Fournisseur/);
  assert.match(html, /<label[^>]*>Modèle/);
  assert.match(html, /<textarea[^>]*maxlength="16000"/i);
  assert.match(html, /placeholder="Écris ta question à Claude ou à un autre modèle/);
  assert.match(html, /Envoyer au modèle/);
  assert.match(html, /disabled=""/);
});

test("direct mission page keeps its conversation layout responsive on narrow screens", () => {
  const html = renderToStaticMarkup(React.createElement(DirectMissionsPage));
  assert.match(html, /xl:grid-cols-\[280px_minmax\(0,1fr\)\]/);
  assert.match(html, /sm:grid-cols-2/);
  assert.match(html, /max-h-\[56vh\]/);
});

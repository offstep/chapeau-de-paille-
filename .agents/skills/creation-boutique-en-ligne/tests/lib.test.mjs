import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../lib/sections.js";
import { esc, safeUrl } from "../lib/shared/html.js";
import { money } from "../lib/shared/money.js";
import { selectProducts } from "../lib/features/catalog.js";
import { addItem, setQty, removeItem, subtotal } from "../lib/features/cart.js";
import { buildOrderRequest, deliveryFee } from "../lib/features/checkout.js";
import { toggleFavorite } from "../lib/features/favorites.js";

const evil = `"><img src=x onerror=alert(1)>`;
const product = { id: "p", name: "Été", price: 100, options: [{ name: "Taille", values: ["S"] }] };

test("échappement et URL dangereuses", () => {
  assert.ok(!esc(evil).includes("<"));
  for (const u of ["javascript:alert(1)", " JaVa\tScript:alert(1)", "data:text/html,<b>"]) assert.equal(safeUrl(u), "");
  assert.equal(safeUrl("img/a.png"), "img/a.png");
});

test("aucune section ne laisse passer du HTML venu des données", () => {
  const p = { id: evil, name: evil, description: evil, price: 1, image: evil, options: [{ name: evil, values: [evil] }] };
  const out = [
    S.headerNav({ name: evil, variant: evil, links: [{ action: evil, label: evil }] }), S.hero({ title: evil, image: evil, video: evil }),
    S.productDetail({ product: p, error: evil }), S.productGrid({ products: [p], title: evil }), S.categorySection({ categories: [evil] }),
    S.faq({ items: [{ q: evil, a: evil }] }), S.editorial({ looks: [{ title: evil, image: evil, productId: evil }] }),
    S.footer({ name: evil, links: [{ url: "javascript:x", label: evil }] }), S.testimonials({ reviews: [{ verified: true, text: evil, author: evil }] }),
    S.promoBanner({ text: evil }), S.mediaCarousel({ items: [{ image: evil }] }),
  ].join("");
  assert.ok(!out.includes("<img src=x"));
  assert.ok(!out.includes("javascript:"));
});

test("sections vides, avis non vérifiés et promotion expirée masqués", () => {
  assert.equal(S.productGrid({ products: [] }), "");
  assert.equal(S.faq({}), "");
  assert.equal(S.testimonials({ reviews: [{ text: "x", verified: false }, { text: "y", verified: "true" }] }), "");
  assert.equal(S.promoBanner({ text: "x", ends_at: "2000-01-01" }), "");
});

test("montants, recherche, favoris", () => {
  assert.equal(money(1234567), "1 234 567 FCFA");
  const list = [{ name: "Été", price: 2 }, { name: "Autre", price: 1 }];
  assert.equal(selectProducts(list, { query: "ete" }).length, 1);
  assert.equal(selectProducts(list, { sort: "price-asc" })[0].name, "Autre");
  assert.deepEqual(toggleFavorite(toggleFavorite([], 1), 1), []);
});

test("panier : option obligatoire, fusion, bornes, retrait", () => {
  assert.throws(() => addItem([], product), /Taille/);
  let cart = addItem(addItem([], product, { Taille: "S" }), product, { Taille: "S" });
  assert.equal(cart.length, 1);
  assert.equal(subtotal(cart), 200);
  assert.equal(setQty(cart, cart[0].key, -5)[0].qty, 1);
  assert.equal(removeItem(cart, cart[0].key).length, 0);
});

test("commande : aucun prix envoyé, paiement mobile à vérifier, retrait sans frais", () => {
  const zones = [{ id: "r", pickup: true, fee: 500 }, { id: "d", fee: 500 }];
  const cart = addItem([], product, { Taille: "S" });
  const base = { cart, zones, zoneId: "r", customer: { name: "A", phone: "00000000" }, payment: "mobile-money" };
  assert.equal(buildOrderRequest(base).ok, false);
  const { request } = buildOrderRequest({ ...base, proof: { reference: "X" } });
  assert.ok(!JSON.stringify(request).includes("price"));
  assert.equal(request.paymentStatus, "to-verify");
  assert.equal(buildOrderRequest({ ...base, zoneId: "d", payment: "cod" }).ok, false);
  assert.equal(deliveryFee(zones, "r"), 0);
});
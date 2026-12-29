// Sections indépendantes : chacune reçoit ses données et rend une chaîne HTML ("" si elle n'a rien à montrer).
import { esc, safeUrl } from "./shared/html.js";
import { money } from "./shared/money.js";

const list = (v) => (Array.isArray(v) ? v : []);
const media = (m, alt) => (safeUrl(m?.video) ? `<video src="${safeUrl(m.video)}" poster="${safeUrl(m.image)}" autoplay muted loop playsinline preload="metadata" aria-label="${esc(alt)}"></video>`
  : safeUrl(m?.image) ? `<img src="${safeUrl(m.image)}" alt="${esc(alt)}" loading="lazy">` : "");
const wrap = (id, variant, inner, title) => `<section class="s-${id} v-${esc(variant)}" data-module="${id}">${title ? `<h2>${esc(title)}</h2>` : ""}${inner}</section>`;

export const headerNav = ({ name, links = [], count = 0, variant = "barre-flottante" }) =>
  `<header class="s-header-nav v-${esc(variant)}" data-module="header-nav"><button class="brand" data-action="home">${esc(name)}</button><nav>${list(links).map((l) => `<button data-action="${esc(l.action)}">${esc(l.label)}</button>`).join("")}<button data-action="cart" aria-label="Panier">Panier (${Number(count) || 0})</button></nav></header>`;
export const hero = ({ title, image, video, variant = "plein-ecran" }) =>
  wrap("hero", variant, `<div class="media">${media({ image, video }, title)}</div><h1>${esc(title)}</h1><button data-action="catalog">Voir la boutique</button>`);
export const mediaCarousel = ({ items, title, variant = "bande" }) => (list(items).length ? wrap("media-carousel", variant, `<div class="track">${items.map((m) => `<figure>${media(m, m.alt || title)}</figure>`).join("")}</div>`, title) : "");
export const productCard = ({ product: p, variant = "bord-fin", currency }) =>
  `<article class="card v-${esc(variant)}"><button data-action="open" data-id="${esc(p.id)}">${media(p, p.name) || '<i class="ph" aria-hidden="true"></i>'}<b>${esc(p.name)}</b><span>${money(p.price, currency)}</span></button></article>`;
export const productGrid = ({ products, limit = 6, title, variant = "deux-colonnes", card, currency }) =>
  (list(products).length ? wrap("product-grid", variant, `<div class="grid">${products.slice(0, limit).map((product) => productCard({ product, variant: card, currency })).join("")}</div>`, title) : "");
export const categorySection = ({ categories, variant = "tuiles", title = "Catégories" }) =>
  (list(categories).length ? wrap("category-section", variant, `<div class="cats">${categories.map((c) => `<button data-action="category" data-id="${esc(c)}">${esc(c)}</button>`).join("")}</div>`, title) : "");
export const productDetail = ({ product: p, choices = {}, error = "", variant = "galerie-haut", currency }) =>
  wrap("product-detail", variant, `${media(p, p.name)}<h1>${esc(p.name)}</h1><p class="price">${money(p.price, currency)}</p><p>${esc(p.description)}</p>${list(p.options).map((o) => `<fieldset><legend>${esc(o.name)}</legend>${o.values.map((v) => `<button data-action="choose" data-option="${esc(o.name)}" data-value="${esc(v)}" aria-pressed="${choices[o.name] === v}">${esc(v)}</button>`).join("")}</fieldset>`).join("")}${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}<button data-action="add" data-id="${esc(p.id)}">Ajouter au panier</button>`);
export const testimonials = ({ reviews }) => {
  const real = list(reviews).filter((r) => r.verified === true);
  return real.length ? wrap("testimonials", "citations", real.map((r) => `<blockquote>${esc(r.text)}<cite>${esc(r.author)}</cite></blockquote>`).join(""), "Avis vérifiés") : "";
};
export const faq = ({ items }) => (list(items).length ? wrap("faq", "accordeon", items.map((i) => `<details><summary>${esc(i.q)}</summary><p>${esc(i.a)}</p></details>`).join(""), "Questions fréquentes") : "");
export const promoBanner = ({ text, ends_at, now = Date.now() }) => (text && (!ends_at || Date.parse(ends_at) > now) ? wrap("promo-banner", "bandeau", `<p>${esc(text)}</p>`) : "");
export const editorial = ({ looks, variant = "defilement", title = "Inspirations" }) =>
  (list(looks).length ? wrap("editorial", variant, `<div class="track">${looks.map((l) => `<figure>${media(l, l.title)}<figcaption>${esc(l.title)}${l.productId ? ` <button data-action="open" data-id="${esc(l.productId)}">Voir</button>` : ""}</figcaption></figure>`).join("")}</div>`, title) : "");
export const footer = ({ name, links = [], variant = "compact" }) =>
  `<footer class="s-footer v-${esc(variant)}" data-module="footer"><b>${esc(name)}</b>${list(links).map((l) => (safeUrl(l.url) ? `<a href="${safeUrl(l.url)}">${esc(l.label)}</a>` : "")).join("")}</footer>`;
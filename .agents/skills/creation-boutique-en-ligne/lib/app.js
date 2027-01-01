// Assembleur d'exécution (pile vanilla) : n'affiche que les modules choisis.
import * as S from "./sections.js";
import { esc } from "./shared/html.js";
import { money } from "./shared/money.js";
import { selectProducts } from "./features/catalog.js";
import { addItem, setQty, removeItem, subtotal } from "./features/cart.js";
import { buildOrderRequest, deliveryFee } from "./features/checkout.js";
import { toggleFavorite } from "./features/favorites.js";

export function mount(root, config, data, adapter) {
  const mods = new Map(config.modules.map((m) => [m.id, m]));
  const has = (id) => mods.has(id);
  const v = (id) => mods.get(id)?.variant;
  const cur = config.currency;
  const st = { page: "home", id: "", cart: [], favs: [], choices: {}, error: "", query: "", category: "", sort: "", done: "" };
  const byId = (id) => data.products.find((p) => String(p.id) === id);

  const home = {
    hero: () => S.hero({ ...data.hero, variant: v("hero") }),
    "promo-banner": () => S.promoBanner(data.promo || {}),
    "media-carousel": () => S.mediaCarousel({ items: data.media, variant: v("media-carousel") }),
    "category-section": () => S.categorySection({ categories: data.categories, variant: v("category-section") }),
    "product-grid": () => S.productGrid({ products: data.products, title: "Sélection", variant: v("product-grid"), card: v("product-card"), currency: cur }),
    editorial: () => S.editorial({ looks: data.looks, variant: v("editorial") }),
    testimonials: () => S.testimonials({ reviews: data.reviews }),
    faq: () => S.faq({ items: data.faq }),
  };
  const catalog = () => {
    const found = selectProducts(data.products, st);
    const tools = has("search-filter-sort")
      ? `<form class="tools" data-form="search"><input name="query" aria-label="Rechercher" value="${esc(st.query)}"><select name="sort" aria-label="Trier"><option value="">Tri</option><option value="price-asc"${st.sort === "price-asc" ? " selected" : ""}>Prix croissant</option><option value="price-desc"${st.sort === "price-desc" ? " selected" : ""}>Prix décroissant</option></select><button>Chercher</button></form>` : "";
    return `${tools}${S.productGrid({ products: found, limit: found.length, title: st.category || "Catalogue", card: v("product-card"), currency: cur }) || "<p>Aucun article.</p>"}`;
  };
  const product = () => {
    const p = byId(st.id);
    if (!p) return "<p>Article introuvable.</p>";
    const fav = has("favorites") ? `<button data-action="fav" data-id="${esc(p.id)}" aria-pressed="${st.favs.includes(p.id)}">Favori</button>` : "";
    return S.productDetail({ product: p, choices: st.choices, error: st.error, currency: cur, variant: v("product-detail") }) + fav;
  };
  const cart = () => (st.cart.length
    ? `<h1>Panier</h1>${st.cart.map((l, i) => `<div class="line"><span>${esc(l.name)} ${esc(Object.values(l.choices).join(" / "))}</span><span><button data-action="qty" data-i="${i}" data-d="-1" aria-label="Moins">−</button><b class="q">${l.qty}</b><button data-action="qty" data-i="${i}" data-d="1" aria-label="Plus">+</button><button data-action="remove" data-i="${i}">Retirer</button></span></div>`).join("")}<p class="total">${money(subtotal(st.cart), cur)}</p>${has("checkout") ? '<button data-action="checkout">Commander</button>' : ""}`
    : "<h1>Panier</h1><p>Ton panier est vide.</p>");
  const checkout = () => {
    const zones = (data.zones || []).filter((z) => has("store-pickup") || !z.pickup);
    const pay = [has("payment-cod") && ["cod", "À la livraison"], has("payment-mobile-money") && ["mobile-money", "Mobile Money"]].filter(Boolean);
    const momo = has("payment-mobile-money") ? `<fieldset><legend>Mobile Money</legend><p>${esc(mods.get("payment-mobile-money").props.recipient_name)} : ${esc(mods.get("payment-mobile-money").props.recipient_number)}</p><label>Référence<input name="reference"></label></fieldset>` : "";
    return `<h1>Commande</h1><form data-form="order" novalidate><label>Nom<input name="name" autocomplete="name"></label><label>Téléphone<input name="phone" type="tel"></label><label>Zone<select name="zone"><option value="">Choisir</option>${zones.map((z) => `<option value="${esc(z.id)}">${esc(z.name)} : ${money(deliveryFee(zones, z.id), cur)}</option>`).join("")}</select></label><label>Adresse<input name="address"></label><label>Paiement<select name="payment">${pay.map(([val, l]) => `<option value="${val}">${l}</option>`).join("")}</select></label>${momo}<p class="err" role="alert">${esc(st.error)}</p><button>Valider</button></form>`;
  };
  const views = {
    home: () => config.home.filter((id) => has(id) && home[id]).map((id) => home[id]()).join(""),
    catalog, product, cart, checkout,
    done: () => `<h1>Commande reçue</h1><p>${esc(st.done)}</p>`,
  };

  function draw() {
    const head = has("header-nav") ? S.headerNav({ name: config.name, variant: v("header-nav"), links: [{ action: "catalog", label: "Catalogue" }], count: st.cart.reduce((n, l) => n + l.qty, 0) }) : "";
    const foot = has("footer") ? S.footer({ name: config.name, links: data.links }) : "";
    root.innerHTML = `${config.demo ? '<p class="demo">Démonstration : données fictives</p>' : ""}${head}<main>${views[st.page]()}</main>${foot}`;
  }
  const go = (page, extra = {}) => { Object.assign(st, { page, error: "" }, extra); draw(); window.scrollTo(0, 0); };

  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const { action, id, i, d, option, value } = b.dataset;
    if (action === "home") go("home");
    else if (action === "catalog") go("catalog", { category: "", query: "", sort: "" });
    else if (action === "category") go("catalog", { category: id, query: "" });
    else if (action === "open") go("product", { id, choices: {} });
    else if (action === "cart") go("cart");
    else if (action === "checkout") go("checkout");
    else if (action === "choose") { st.choices = { ...st.choices, [option]: value }; st.error = ""; draw(); }
    else if (action === "fav") { st.favs = toggleFavorite(st.favs, byId(id).id); draw(); }
    else if (action === "add") { try { st.cart = addItem(st.cart, byId(id), st.choices); go("cart"); } catch (err) { st.error = err.message; draw(); } }
    else if (action === "qty") { const l = st.cart[i]; st.cart = setQty(st.cart, l.key, l.qty + Number(d)); draw(); }
    else if (action === "remove") { st.cart = removeItem(st.cart, st.cart[i].key); draw(); }
  });
  root.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (e.target.dataset.form === "search") return go("catalog", { query: f.query, sort: f.sort });
    const result = buildOrderRequest({ cart: st.cart, customer: { name: f.name, phone: f.phone, address: f.address }, zoneId: f.zone, zones: data.zones, payment: f.payment, proof: { reference: f.reference } });
    const fail = (msg) => { st.error = msg; e.target.querySelector(".err").textContent = msg; };
    if (!result.ok) return fail(result.errors.join(" "));
    if (!adapter?.submitOrder) return fail("Aucun serveur raccordé : la commande n'a pas été envoyée.");
    const button = e.target.querySelector("button");
    button.disabled = true;
    try { const answer = await adapter.submitOrder(result.request); st.cart = []; go("done", { done: answer.message }); }
    catch { button.disabled = false; fail("La commande n'est pas passée. Réessaie."); }
  });
  draw();
}
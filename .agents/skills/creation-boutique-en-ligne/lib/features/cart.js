import { missingOptions } from "./variants.js";

const keyOf = (id, choices) => JSON.stringify([id, Object.entries(choices).sort()]);

export function addItem(cart, product, choices = {}, qty = 1) {
  const missing = missingOptions(product, choices);
  if (missing.length) throw new Error(`Choisis : ${missing.join(", ")}`);
  const key = keyOf(product.id, choices);
  if (cart.some((l) => l.key === key)) return cart.map((l) => (l.key === key ? { ...l, qty: Math.min(99, l.qty + qty) } : l));
  return [...cart, { key, id: product.id, name: product.name, price: product.price, choices: { ...choices }, qty }];
}
export const setQty = (cart, key, qty) => cart.map((l) => (l.key === key ? { ...l, qty: Math.max(1, Math.min(99, Math.trunc(qty) || 1)) } : l));
export const removeItem = (cart, key) => cart.filter((l) => l.key !== key);
export const subtotal = (cart) => cart.reduce((s, l) => s + l.price * l.qty, 0);
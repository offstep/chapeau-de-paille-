// La demande envoyée au serveur ne contient ni prix ni total : le serveur les relit.
export function buildOrderRequest({ cart, customer = {}, zoneId, zones = [], payment, proof = {} }) {
  const errors = [];
  if (!cart?.length) errors.push("Le panier est vide.");
  if (!String(customer.name || "").trim()) errors.push("Indique ton nom.");
  if (String(customer.phone || "").replace(/\D/g, "").length < 8) errors.push("Numéro de téléphone invalide.");
  const zone = zones.find((z) => z.id === zoneId);
  if (!zone) errors.push("Choisis une zone.");
  else if (!zone.pickup && !String(customer.address || "").trim()) errors.push("Indique ton adresse.");
  if (!["cod", "mobile-money"].includes(payment)) errors.push("Choisis un paiement.");
  if (payment === "mobile-money" && !String(proof.reference || "").trim() && !proof.screenshot) errors.push("Ajoute la référence ou une capture.");
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    request: {
      items: cart.map(({ id, qty, choices }) => ({ id, qty, choices })),
      customer, zoneId, payment,
      ...(payment === "mobile-money" ? { reference: String(proof.reference || "").trim(), hasScreenshot: Boolean(proof.screenshot), paymentStatus: "to-verify" } : {}),
    },
  };
}
export const deliveryFee = (zones, zoneId) => { const z = zones.find((x) => x.id === zoneId); return !z || z.pickup ? 0 : z.fee; };
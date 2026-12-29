const plain = (v) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function selectProducts(products, { query = "", category = "", sort = "" } = {}) {
  const q = plain(query).trim();
  const out = (products || []).filter((p) => (!category || p.category === category) && (!q || plain(p.name).includes(q)));
  if (sort === "price-asc") out.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") out.sort((a, b) => b.price - a.price);
  return out;
}
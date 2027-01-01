export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// N'accepte que http(s), les chemins relatifs et les images en data:. Le résultat est échappé.
export function safeUrl(v) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  const scheme = s.replace(/[\u0000-\u0020]/g, "").match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase();
  if (scheme && !["http", "https"].includes(scheme) && !/^data:image\/(png|jpe?g|webp|gif|svg\+xml)[;,]/i.test(s)) return "";
  return esc(s);
}
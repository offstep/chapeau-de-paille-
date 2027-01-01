import { useEffect, useState } from "react";
import { authClient } from "../auth";
import { Card, PageHeader } from "../components/ui";

declare const __API_URL__: string;
type Setting = { enabled: boolean; updatedAt?: string | null };

async function requestSetting(method: "GET" | "PUT", enabled?: boolean): Promise<Setting> {
  const { data } = await authClient.token();
  const token = typeof data?.token === "string" ? data.token : null;
  if (!token) throw new Error("Session expirée. Reconnecte-toi.");
  const response = await fetch(__API_URL__.replace(/\/$/, "") + "/api/admin/api-pricing", {
    method,
    headers: { authorization: "Bearer " + token, ...(method === "PUT" ? { "content-type": "application/json" } : {}) },
    body: method === "PUT" ? JSON.stringify({ enabled }) : undefined
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error ?? "Impossible de modifier le réglage.");
  return payload as Setting;
}

export function ApiPricingPage() {
  const [setting, setSetting] = useState<Setting>({ enabled: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    requestSetting("GET").then(value => { if (alive) setSetting(value); })
      .catch(cause => { if (alive) setError(cause instanceof Error ? cause.message : "Chargement impossible."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  async function toggle() {
    if (saving || loading) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const saved = await requestSetting("PUT", !setting.enabled);
      setSetting(saved);
      setNotice(saved.enabled ? "Tarification API activée." : "Tarification API désactivée. Les missions ne seront plus bloquées par l'absence de tarifs.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Modification impossible.");
    } finally { setSaving(false); }
  }

  return <>
    <PageHeader title="Tarification API" lead="Un seul réglage pour activer ou désactiver le contrôle des tarifs des fournisseurs IA." />
    <Card>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">Contrôle des tarifs API</p>
          <p className="mt-1 max-w-2xl text-sm text-muted">{setting.enabled
            ? "Activé : les tarifs configurés côté serveur sont exigés avant chaque appel."
            : "Désactivé : aucun tarif par modèle n'est exigé pour lancer une mission."}</p>
          <p className="mt-2 text-xs text-muted">Ce réglage ne modifie pas les clés API et ne révèle jamais leurs secrets.</p>
        </div>
        <button type="button" onClick={() => void toggle()} disabled={loading || saving}
          aria-pressed={setting.enabled}
          className={"min-h-11 min-w-36 rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 " + (setting.enabled ? "bg-emerald-600" : "bg-slate-600")}>
          {loading ? "Chargement…" : saving ? "Enregistrement…" : setting.enabled ? "Désactiver" : "Activer"}
        </button>
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <p className="text-sm">État : <strong>{loading ? "Chargement" : setting.enabled ? "Tarification activée" : "Tarification désactivée"}</strong></p>
        {notice && <p role="status" className="mt-2 text-sm text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="mt-2 text-sm text-rose-600">{error}</p>}
      </div>
    </Card>
  </>;
}

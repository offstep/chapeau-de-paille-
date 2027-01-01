import { useEffect, useState } from "react";
import { authClient } from "../auth";
import { Card, PageHeader } from "../components/ui";

declare const __API_URL__: string;
type Setting = { enabled: boolean; updatedAt?: string | null };
type PaidAuthorization = { enabled: boolean; updatedAt?: string | null; updatedBy?: string | null };

async function authenticatedRequest<T>(path: string, method: "GET" | "PUT", body?: unknown): Promise<T> {
  const { data } = await authClient.token();
  const token = typeof data?.token === "string" ? data.token : null;
  if (!token) throw new Error("Session expirée. Reconnecte-toi.");
  const response = await fetch(__API_URL__.replace(/\/$/, "") + path, {
    method,
    headers: {
      authorization: "Bearer " + token,
      ...(method === "PUT" ? { "content-type": "application/json" } : {})
    },
    body: method === "PUT" ? JSON.stringify(body) : undefined
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error ?? "Impossible de modifier le réglage.");
  return payload as T;
}

async function requestSetting(method: "GET" | "PUT", enabled?: boolean): Promise<Setting> {
  return authenticatedRequest<Setting>("/api/admin/api-pricing", method, method === "PUT" ? { enabled } : undefined);
}

async function requestPaidAuthorization(method: "GET" | "PUT", enabled?: boolean): Promise<PaidAuthorization> {
  return authenticatedRequest<PaidAuthorization>(
    "/api/admin/apinex-paid-model-authorization",
    method,
    method === "PUT" ? { enabled } : undefined
  );
}

export function ApiPricingPage() {
  const [setting, setSetting] = useState<Setting>({ enabled: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [paidAuthorization, setPaidAuthorization] = useState<PaidAuthorization>({ enabled: false });
  const [paidLoading, setPaidLoading] = useState(true);
  const [paidSaving, setPaidSaving] = useState(false);
  const [paidError, setPaidError] = useState("");
  const [paidNotice, setPaidNotice] = useState("");

  useEffect(() => {
    let alive = true;
    requestSetting("GET").then(value => { if (alive) setSetting(value); })
      .catch(cause => { if (alive) setError(cause instanceof Error ? cause.message : "Chargement impossible."); })
      .finally(() => { if (alive) setLoading(false); });
    requestPaidAuthorization("GET").then(value => { if (alive) setPaidAuthorization(value); })
      .catch(cause => { if (alive) setPaidError(cause instanceof Error ? cause.message : "Chargement impossible."); })
      .finally(() => { if (alive) setPaidLoading(false); });
    return () => { alive = false; };
  }, []);

  async function togglePricing() {
    if (saving || loading) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const saved = await requestSetting("PUT", !setting.enabled);
      setSetting(saved);
      setNotice(saved.enabled ? "Contrôle des tarifs activé." : "Contrôle des tarifs désactivé.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Modification impossible.");
    } finally { setSaving(false); }
  }

  async function togglePaidAuthorization() {
    if (paidSaving || paidLoading) return;
    setPaidSaving(true); setPaidError(""); setPaidNotice("");
    try {
      const saved = await requestPaidAuthorization("PUT", !paidAuthorization.enabled);
      setPaidAuthorization(saved);
      setPaidNotice(saved.enabled
        ? "Autorisation enregistrée. Les modèles payants restent soumis aux budgets et au solde APInex."
        : "Autorisation désactivée. Les nouveaux appels aux modèles payants seront bloqués.");
    } catch (cause) {
      setPaidError(cause instanceof Error ? cause.message : "Modification impossible.");
    } finally { setPaidSaving(false); }
  }

  return <>
    <PageHeader title="Tarification API" lead="Contrôle des coûts et autorisations de dépense pour les modèles IA." />

    <Card>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">Contrôle des tarifs API</p>
          <p className="mt-1 max-w-2xl text-sm text-muted">{setting.enabled
            ? "Activé : les tarifs configurés côté serveur sont exigés avant chaque appel."
            : "Désactivé : aucun tarif par modèle n'est exigé pour lancer une mission."}</p>
          <p className="mt-2 text-xs text-muted">Ce réglage contrôle la vérification comptable des tarifs. Il n'autorise pas les dépenses sur le portefeuille APInex.</p>
        </div>
        <button type="button" onClick={() => void togglePricing()} disabled={loading || saving}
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

    <Card>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">Autoriser les modèles payants APInex</p>
          <p className="mt-1 max-w-2xl text-sm text-muted">{paidAuthorization.enabled
            ? "Activé : le moteur peut sélectionner des modèles payants APInex si le mandat, les budgets et le solde le permettent."
            : "Désactivé : seuls les modèles gratuits APInex éligibles peuvent être utilisés."}</p>
          <p className="mt-2 text-xs text-muted">Cette autorisation est désactivée par défaut. L'activer enregistre ton accord présidentiel, mais les appels payants restent bloqués tant que les contrôles de solde, de budget et de rapprochement APInex ne sont pas raccordés.</p>
        </div>
        <button type="button" onClick={() => void togglePaidAuthorization()} disabled={paidLoading || paidSaving}
          aria-pressed={paidAuthorization.enabled}
          className={"min-h-11 min-w-36 rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 " + (paidAuthorization.enabled ? "bg-emerald-600" : "bg-slate-600")}>
          {paidLoading ? "Chargement…" : paidSaving ? "Enregistrement…" : paidAuthorization.enabled ? "Désactiver" : "Activer"}
        </button>
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <p className="text-sm">État : <strong>{paidLoading ? "Chargement" : paidAuthorization.enabled ? "Modèles payants autorisés" : "Modèles payants interdits"}</strong></p>
        {paidNotice && <p role="status" className="mt-2 text-sm text-emerald-700">{paidNotice}</p>}
        {paidError && <p role="alert" className="mt-2 text-sm text-rose-600">{paidError}</p>}
      </div>
    </Card>
  </>;
}

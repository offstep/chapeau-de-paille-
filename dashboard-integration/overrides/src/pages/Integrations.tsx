import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { api } from "../services";
import { Card, PageHeader } from "../components/ui";

type Row = Record<string, unknown>;
type Data = { catalog: Row[]; connections: Row[]; tools: Row[]; permissions: Row[]; grants: Row[]; agents: Row[] };
type IntegrationApi = {
  catalog: () => Promise<unknown[]>;
  connections: () => Promise<unknown[]>;
  tools: () => Promise<unknown[]>;
  permissions: () => Promise<unknown[]>;
  grants: () => Promise<unknown[]>;
  connectApiKey: (id: string, input: { apiKey: string; displayName: string }) => Promise<void>;
  connectCustom: (id: string, input: { name: string; baseUrl: string; apiKey: string; model: string }) => Promise<void>;
  test: (id: string) => Promise<string>;
  refresh: (id: string) => Promise<string>;
  disconnect: (id: string) => Promise<void>;
  revoke: (id: string) => Promise<void>;
  setPermission: (input: { agentId: string; providerId: string; allowed: boolean; scopes?: string[] }) => Promise<void>;
  setToolEnabled: (id: string, enabled: boolean) => Promise<void>;
  setGrant: (input: { agentId: string; toolId: string }, granted: boolean) => Promise<void>;
};

const blank: Data = { catalog: [], connections: [], tools: [], permissions: [], grants: [], agents: [] };
const value = (v: unknown, fallback = "—") => v === null || v === undefined || v === "" ? fallback : typeof v === "object" ? JSON.stringify(v) : String(v);
const records = (items: unknown[]) => items.filter((item): item is Row => !!item && typeof item === "object" && !Array.isArray(item));
const statusTone = (status: string) => /active|connected|success|verified|enabled|ok/i.test(status) ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600" : /error|failed|revoked|disabled/i.test(status) ? "border-rose-500/30 bg-rose-500/10 text-rose-600" : "border-amber-500/30 bg-amber-500/10 text-amber-600";

function Status({ value: status }: { value: unknown }) {
  const label = value(status, "État inconnu");
  return <span className={"inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold " + statusTone(label)}>{label}</span>;
}
function ActionButton({ children, onClick, disabled = false, danger = false }: { children: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return <button type="button" onClick={onClick} disabled={disabled} className={"inline-flex min-h-9 items-center justify-center rounded-lg border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 " + (danger ? "border-rose-500/30 text-rose-600 hover:bg-rose-500/10" : "border-line hover:border-accent/50 hover:bg-raised")}>{children}</button>;
}
function SectionTitle({ title, detail, count }: { title: string; detail: string; count?: number }) {
  return <div className="mb-4 flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-base font-semibold">{title}</h2><p className="mt-1 text-sm text-muted">{detail}</p></div>{count !== undefined && <span className="text-xs text-muted">{count} élément(s)</span>}</div>;
}
function Metric({ label, amount, note }: { label: string; amount: number; note: string }) {
  return <div className="rounded-2xl border border-line bg-surface p-4"><p className="text-xs font-medium text-muted">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{amount}</p><p className="mt-1 text-xs text-muted">{note}</p></div>;
}

export function IntegrationsPage() {
  const integrationApi = api.integrations as unknown as IntegrationApi;
  const [data, setData] = useState<Data>(blank);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [showCredential, setShowCredential] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [credentialName, setCredentialName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [customName, setCustomName] = useState("");
  const [customBaseUrl, setCustomBaseUrl] = useState("");
  const [customApiKey, setCustomApiKey] = useState("");
  const [customModel, setCustomModel] = useState("");
  const [selectedAgent, setSelectedAgent] = useState("");
  const [selectedTool, setSelectedTool] = useState("");
  const [testDialog, setTestDialog] = useState<{ id: string; name: string; phase: "waiting" | "success" | "error"; message: string }>();

  const loadData = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    setError("");
    try {
      const [catalog, connections, tools, permissions, grants, agents] = await Promise.all([
        integrationApi.catalog(), integrationApi.connections(), integrationApi.tools(),
        integrationApi.permissions(), integrationApi.grants(), api.agents.list()
      ]);
      setData({ catalog: records(catalog), connections: records(connections), tools: records(tools), permissions: records(permissions), grants: records(grants), agents: records(agents) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de charger les intégrations.");
    } finally { if (initial) setLoading(false); }
  }, [integrationApi]);

  useEffect(() => { void loadData(true); }, [loadData]);

  const connectedCount = data.connections.filter(row => /connected|active|success|verified/i.test(value(row.status, ""))).length;
  const enabledTools = data.tools.filter(row => row.enabled === true).length;
  const activeAgents = data.agents.filter(row => row.status === "active").length;
  const filteredConnections = useMemo(() => data.connections.filter(row => {
    const text = [row.display_name, row.provider_name, row.provider_id, row.status].map(v => value(v, "")).join(" ").toLowerCase();
    return text.includes(search.toLowerCase());
  }), [data.connections, search]);

  async function runAction(key: string, action: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(key); setError(""); setNotice("");
    try {
      const result = await action();
      setNotice(typeof result === "string" && result ? result : success);
      await loadData(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "L'action a échoué.");
    } finally { setBusy(""); }
  }

  async function testConnection(id: string, name: string) {
    if (busy) return;
    setBusy(id + ":test"); setError(""); setNotice("");
    setTestDialog({ id, name, phase: "waiting", message: "Demande envoyée. En attente de la réponse réelle du fournisseur…" });
    try {
      const message = await integrationApi.test(id);
      setTestDialog({ id, name, phase: "success", message: message || "Le fournisseur a répondu. Connexion vérifiée." });
      await loadData(false);
    } catch (cause) {
      setTestDialog({ id, name, phase: "error", message: cause instanceof Error ? cause.message : "Le test a échoué." });
      await loadData(false);
    } finally { setBusy(""); }
  }

  async function saveCredential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProvider || !credentialName.trim() || apiKey.trim().length < 8) return;
    await runAction("credential", async () => {
      await integrationApi.connectApiKey(selectedProvider, { apiKey: apiKey.trim(), displayName: credentialName.trim() });
      setApiKey(""); setCredentialName(""); setShowCredential(false);
      return "Clé enregistrée côté serveur. Lance un test pour confirmer la connexion.";
    }, "Connexion enregistrée.");
  }

  async function grantTool(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const agent = data.agents.find(item => String(item.id) === selectedAgent);
    const tool = data.tools.find(item => String(item.id) === selectedTool);
    if (!agent || !tool || tool.enabled !== true) return;
    await runAction("grant", async () => {
      const scopes = [String(tool.tool_key ?? "")].filter(Boolean);
      await integrationApi.setPermission({ agentId: selectedAgent, providerId: String(tool.provider_id), allowed: true, scopes });
      await integrationApi.setGrant({ agentId: selectedAgent, toolId: selectedTool }, true);
      setSelectedTool("");
      return "Accès fournisseur et délégation accordés.";
    }, "Outil attribué.");
  }

  return <>
    <PageHeader title="Centre des intégrations" lead="Pilote les fournisseurs IA, les connexions, les outils et les autorisations depuis un seul espace." />
    <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Metric label="Connexions vérifiées" amount={connectedCount} note="D'après les statuts retournés par le backend" />
      <Metric label="Outils activés" amount={enabledTools} note="Disponibles pour attribution" />
      <Metric label="Agents actifs" amount={activeAgents} note="Éligibles aux autorisations" />
    </div>

    {error && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 text-sm"><span>{error}</span><ActionButton onClick={() => void loadData(true)}>Réessayer</ActionButton></div>}
    {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700">{notice}</p>}

    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold">Connexions fournisseurs</h2><p className="mt-1 text-sm text-muted">Teste, actualise ou révoque chaque connexion. Les clés ne sont jamais affichées.</p></div>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Rechercher un fournisseur" value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…" className="h-10 w-44 rounded-lg border border-line bg-surface px-3 text-sm" />
        <ActionButton disabled={loading || !!busy} onClick={() => void loadData(true)}>{loading ? "Chargement…" : "Actualiser"}</ActionButton>
        <ActionButton onClick={() => setShowCredential(v => !v)}>+ Ajouter une clé API</ActionButton>
      </div>
    </div>

    {showCredential && <Card>
      <div className="mb-4 flex items-center justify-between gap-3"><div><h3 className="font-semibold">Nouvelle connexion API</h3><p className="mt-1 text-sm text-muted">La clé est transmise au backend pour chiffrement. Elle n'est pas conservée dans l'interface.</p></div><ActionButton onClick={() => setShowCredential(false)}>Fermer</ActionButton></div>
      <form onSubmit={saveCredential} className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">Fournisseur<select required value={selectedProvider} onChange={e => setSelectedProvider(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3"><option value="">Sélectionner</option>{data.catalog.filter(row => row.auth_type === "api_key" && row.status !== "disabled").map(row => <option key={String(row.id)} value={String(row.id)}>{value(row.name)}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Nom de la connexion<input required minLength={2} maxLength={180} value={credentialName} onChange={e => setCredentialName(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3" placeholder="Ex. Claude — production" /></label>
        <label className="grid gap-1 text-sm md:col-span-2">Clé API<input required type="password" autoComplete="off" minLength={8} maxLength={8192} value={apiKey} onChange={e => setApiKey(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3" placeholder="Coller la clé du fournisseur" /></label>
        <div className="md:col-span-2"><button type="submit" disabled={!!busy || !selectedProvider || !credentialName.trim() || apiKey.trim().length < 8} className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-45">{busy === "credential" ? "Chiffrement et enregistrement…" : "Enregistrer la connexion"}</button></div>
      </form>
    </Card>}

    <Card>
      <div className="mb-4"><h3 className="font-semibold">API personnalisée compatible OpenAI</h3><p className="mt-1 text-sm text-muted">Connecte un agrégateur ou un endpoint compatible. La clé est chiffrée côté serveur et n'est jamais renvoyée à l'interface.</p></div>
      <form onSubmit={event => { event.preventDefault(); if (!customName.trim() || !customBaseUrl.trim() || customApiKey.trim().length < 8 || !customModel.trim()) return; void runAction("custom-provider", async () => { await integrationApi.connectCustom("custom", {name:customName.trim(),baseUrl:customBaseUrl.trim(),apiKey:customApiKey.trim(),model:customModel.trim()}); setCustomApiKey(""); setCustomName(""); setCustomBaseUrl(""); setCustomModel(""); return "API personnalisée enregistrée. Lance le test de connexion."; }, "API personnalisée enregistrée."); }} className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">Nom du fournisseur<input required minLength={2} maxLength={120} value={customName} onChange={e=>setCustomName(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3" placeholder="Mon agrégateur IA" /></label>
        <label className="grid gap-1 text-sm">URL de base HTTPS<input required type="url" value={customBaseUrl} onChange={e=>setCustomBaseUrl(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3" placeholder="https://api.exemple.com/v1" /></label>
        <label className="grid gap-1 text-sm">Clé API<input required type="password" autoComplete="off" minLength={8} maxLength={4096} value={customApiKey} onChange={e=>setCustomApiKey(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3" placeholder="Clé API secrète" /></label>
        <label className="grid gap-1 text-sm">Modèle par défaut<input required maxLength={160} value={customModel} onChange={e=>setCustomModel(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3" placeholder="provider/model-name" /></label>
        <div className="md:col-span-2"><button type="submit" disabled={!!busy || customName.trim().length<2 || !customBaseUrl.trim() || customApiKey.trim().length<8 || !customModel.trim()} className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-45">{busy==="custom-provider" ? "Chiffrement et enregistrement…" : "Ajouter l'API personnalisée"}</button></div>
      </form>
    </Card>

    <div className="mb-7 grid gap-3">
      {loading ? <Card><p role="status" className="text-sm text-muted">Chargement des connexions…</p></Card> : filteredConnections.length === 0 ? <Card><p className="font-medium">Aucune connexion trouvée</p><p className="mt-1 text-sm text-muted">{search ? "Modifie ta recherche." : "Ajoute une clé API pour connecter ton premier fournisseur."}</p></Card> : filteredConnections.map(row => {
        const id = String(row.id ?? "");
        const name = value(row.display_name ?? row.provider_name ?? "Fournisseur");
        return <Card key={id}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{name}</h3><Status value={row.status} /></div><p className="mt-1 break-all text-xs text-muted">{value(row.provider_name ?? row.provider_id)} · {value(row.auth_type, "API")}</p><p className="mt-2 text-xs text-muted">Dernier test : {value(row.last_tested_at, "Jamais testé")}</p></div>
            <div className="flex flex-wrap gap-2">
              <ActionButton disabled={!!busy} onClick={() => void testConnection(id, name)}>{busy === id + ":test" ? "Test en cours…" : "Tester la connexion"}</ActionButton>
              <ActionButton disabled={!!busy} onClick={() => void runAction(id + ":refresh", () => integrationApi.refresh(id), "Connexion actualisée.")}>Actualiser</ActionButton>
              <ActionButton disabled={!!busy} onClick={() => void runAction(id + ":disconnect", () => integrationApi.disconnect(id), "Connexion déconnectée.")}>Déconnecter</ActionButton>
              <ActionButton danger disabled={!!busy} onClick={() => void runAction(id + ":revoke", () => integrationApi.revoke(id), "Accès révoqué.")}>Révoquer</ActionButton>
            </div>
          </div>
        </Card>;
      })}
    </div>

    <div className="mb-7 grid gap-6 xl:grid-cols-2">
      <Card>
        <SectionTitle title="Outils disponibles" detail="Active ou désactive les capacités exposées aux agents." count={data.tools.length} />
        <div className="space-y-3">{data.tools.length === 0 ? <p className="text-sm text-muted">Aucun outil fourni par le backend.</p> : data.tools.map(row => {
          const id = String(row.id ?? ""); const enabled = row.enabled === true;
          return <div key={id} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{value(row.name ?? row.tool_name ?? row.tool_key)}</p><p className="mt-1 truncate text-xs text-muted">{value(row.provider_name ?? row.provider_id)}</p></div><ActionButton disabled={!!busy} onClick={() => void runAction(id + ":enabled", () => integrationApi.setToolEnabled(id, !enabled), enabled ? "Outil désactivé." : "Outil activé.")}>{enabled ? "Désactiver" : "Activer"}</ActionButton></div>;
        })}</div>
      </Card>
      <Card>
        <SectionTitle title="Attribuer un outil" detail="Donne à un agent actif l'accès au fournisseur et à l'outil choisi." />
        <form onSubmit={grantTool} className="grid gap-3">
          <label className="grid gap-1 text-sm">Agent<select required value={selectedAgent} onChange={e => setSelectedAgent(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3"><option value="">Choisir un agent actif</option>{data.agents.filter(row => row.status === "active").map(row => <option key={String(row.id)} value={String(row.id)}>{value(row.name)} · {value(row.role)}</option>)}</select></label>
          <label className="grid gap-1 text-sm">Outil<select required value={selectedTool} onChange={e => setSelectedTool(e.target.value)} className="h-11 rounded-lg border border-line bg-surface px-3"><option value="">Choisir un outil activé</option>{data.tools.filter(row => row.enabled === true).map(row => <option key={String(row.id)} value={String(row.id)}>{value(row.provider_name ?? row.provider_id)} — {value(row.name ?? row.tool_key)}</option>)}</select></label>
          <button type="submit" disabled={!!busy || !selectedAgent || !selectedTool} className="min-h-10 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-45">{busy === "grant" ? "Attribution…" : "Accorder l'outil"}</button>
        </form>
      </Card>
    </div>

    <div className="grid gap-6 xl:grid-cols-2">
      <Card><SectionTitle title="Autorisations fournisseurs" detail="Contrôle l'accès des agents aux fournisseurs." count={data.permissions.length} />
        <div className="space-y-2">{data.permissions.length === 0 ? <p className="text-sm text-muted">Aucune autorisation configurée.</p> : data.permissions.map((row, index) => {
          const agentId = String(row.agent_id ?? ""); const providerId = String(row.provider_id ?? ""); const allowed = row.allowed === true;
          return <div key={String(row.id ?? index)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3"><div><p className="text-sm font-medium">{value(row.agent_name ?? agentId)}</p><p className="text-xs text-muted">{value(row.provider_name ?? providerId)}</p></div><ActionButton disabled={!!busy} onClick={() => void runAction(agentId + providerId, () => integrationApi.setPermission({ agentId, providerId, allowed: !allowed, scopes: Array.isArray(row.scopes) ? row.scopes as string[] : [] }), allowed ? "Accès retiré." : "Accès autorisé.")}>{allowed ? "Retirer l'accès" : "Autoriser"}</ActionButton></div>;
        })}</div>
      </Card>
      <Card><SectionTitle title="Délégations d'outils" detail="Suit les outils accordés à chaque agent." count={data.grants.length} />
        <div className="space-y-2">{data.grants.length === 0 ? <p className="text-sm text-muted">Aucune délégation configurée.</p> : data.grants.map((row, index) => {
          const agentId = String(row.agent_id ?? ""); const toolId = String(row.tool_id ?? ""); const granted = row.granted === true;
          return <div key={String(row.id ?? index)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3"><div><p className="text-sm font-medium">{value(row.agent_name ?? agentId)}</p><p className="text-xs text-muted">{value(row.tool_name ?? toolId)}</p></div><ActionButton disabled={!!busy} onClick={() => void runAction(agentId + toolId, () => integrationApi.setGrant({ agentId, toolId }, !granted), granted ? "Délégation retirée." : "Délégation accordée.")}>{granted ? "Retirer" : "Accorder"}</ActionButton></div>;
        })}</div>
      </Card>
    </div>

    {testDialog && <div className="fixed inset-0 z-[100] grid place-items-center bg-black/65 p-4" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="integration-test-title" className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-muted">Diagnostic fournisseur</p><h2 id="integration-test-title" className="mt-1 text-lg font-semibold">{testDialog.name}</h2></div><button type="button" disabled={testDialog.phase === "waiting"} onClick={() => setTestDialog(undefined)} aria-label="Fermer" className="rounded-lg border border-line px-2 py-1 disabled:opacity-40">✕</button></div>
        {testDialog.phase === "waiting" ? <div className="py-7"><div className="mb-4 flex items-center gap-3"><span className="size-7 animate-spin rounded-full border-[3px] border-accent/20 border-t-accent" /><div><p className="font-semibold">Test réellement en cours</p><p className="mt-1 text-sm text-muted">{testDialog.message}</p></div></div><div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full w-1/3 animate-pulse rounded-full bg-accent" /></div><p className="mt-3 text-xs text-muted">L'indicateur reste animé jusqu'à la réponse du backend. Aucun faux pourcentage.</p></div> : <div className="py-6"><p className={"font-semibold " + (testDialog.phase === "success" ? "text-emerald-600" : "text-rose-600")}>{testDialog.phase === "success" ? "Connexion vérifiée" : "Échec de la vérification"}</p><p role={testDialog.phase === "success" ? "status" : "alert"} className="mt-2 break-words text-sm text-muted">{testDialog.message}</p><button type="button" onClick={() => setTestDialog(undefined)} className="mt-5 w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white">Fermer</button></div>}
      </section>
    </div>}
  </>;
}

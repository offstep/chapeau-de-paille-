import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { api } from "../services";
import { Card, Empty, PageHeader } from "../components/ui";

type DataRecord = Record<string, unknown>;
type SectionProps = { title: string; lead: string; load: () => Promise<unknown> };

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function ConnectedList({ title, lead, load }: SectionProps) {
  const [data, setData] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    try { setData(await load()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Chargement impossible."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void refresh(); }, [load]);

  const groups = useMemo(() => {
    if (Array.isArray(data)) return [{ name: title, rows: data.filter((row): row is DataRecord => !!row && typeof row === "object" && !Array.isArray(row)) }];
    if (!data || typeof data !== "object") return [];
    return Object.entries(data as DataRecord)
      .filter(([, value]) => Array.isArray(value))
      .map(([name, value]) => ({ name, rows: (value as unknown[]).filter((row): row is DataRecord => !!row && typeof row === "object" && !Array.isArray(row)) }));
  }, [data, title]);

  const visibleGroups = groups.map(group => ({
    ...group,
    rows: group.rows.filter(row => !search || Object.values(row).some(value => displayValue(value).toLowerCase().includes(search.toLowerCase())))
  }));

  return <>
    <PageHeader title={title} lead={lead} />
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-semibold">Données synchronisées</h2><p className="mt-1 text-xs text-muted">{groups.reduce((total, group) => total + group.rows.length, 0)} enregistrement(s) reçus du backend</p></div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-lg border border-line px-3 py-2 text-sm disabled:opacity-50">{loading ? "Actualisation…" : "Actualiser"}</button>
      </div>
      {!loading && !error && groups.some(group => group.rows.length > 0) && <input aria-label="Rechercher dans les données" value={search} onChange={event => setSearch(event.target.value)} placeholder="Rechercher…" className="mb-4 w-full rounded-xl border border-line bg-transparent px-3 py-2 text-sm outline-none focus:border-accent" />}
      {loading ? <p role="status" className="text-sm text-muted">Chargement des données…</p>
        : error ? <div role="alert" className="rounded-xl border border-bad/30 bg-bad/5 p-4 text-sm"><p>{error}</p><button type="button" onClick={() => void refresh()} className="mt-3 underline">Réessayer</button></div>
        : groups.length === 0 || groups.every(group => group.rows.length === 0) ? <Empty title="Aucune donnée enregistrée" hint="Les éléments apparaîtront ici dès leur création dans le système." />
        : visibleGroups.map(group => <section key={group.name} className="mb-6 last:mb-0">
            <h3 className="mb-3 text-sm font-semibold capitalize">{group.name.replaceAll("_", " ")} <span className="text-muted">({group.rows.length})</span></h3>
            {group.rows.length === 0 ? <p className="text-sm text-muted">Aucun résultat pour cette recherche.</p> : <div className="overflow-x-auto rounded-xl border border-line"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-raised"><tr>{Object.keys(group.rows[0]).map(key => <th key={key} className="px-3 py-2 font-medium capitalize">{key.replaceAll("_", " ")}</th>)}</tr></thead><tbody>{group.rows.map((row, index) => <tr key={String(row.id ?? index)} className="border-t border-line align-top">{Object.keys(group.rows[0]).map(key => <td key={key} className="max-w-[320px] break-words px-3 py-2">{displayValue(row[key])}</td>)}</tr>)}</tbody></table></div>}
          </section>)}
    </Card>
  </>;
}

const loadOrganisation = () => api.organisation.roles();
const loadAgents = () => api.agents.list();
const loadMissions = () => api.missions.list();
const loadSkills = () => api.skills.list();
const loadEvents = () => api.events.list();
const loadCompanies = () => api.companies.list();
const loadReports = () => api.reports.finance();
const loadIntegrations = async () => {
  const [catalog, connections, tools, permissions, grants] = await Promise.all([
    api.integrations.catalog(), api.integrations.connections(), api.integrations.tools(),
    api.integrations.permissions(), api.integrations.grants()
  ]);
  return { catalog, connections, tools, permissions, grants };
};

export function OrganisationPage() { return <ConnectedList title="Organisation" lead="Rôles, unités et structure organisationnelle." load={loadOrganisation} />; }
export function AgentsPage() { return <ConnectedList title="Agents" lead="Agents enregistrés, affectations et capacités." load={loadAgents} />; }
export function MissionsPage() { return <ConnectedList title="Missions" lead="Missions, priorités, responsables et avancement." load={loadMissions} />; }
export function SkillsPage() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("general");
  const [level, setLevel] = useState("intermediate");
  const [status, setStatus] = useState("active");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);

  async function saveSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setSaveError(""); setSaved(false);
    try {
      const save = api.skills.save as unknown as (skill: DataRecord) => Promise<void>;
      await save({ id: crypto.randomUUID(), name: name.trim(), description: description.trim(), category: category.trim() || "general", proficiency_level: level, status, metadata: {} });
      setName(""); setDescription(""); setCategory("general"); setLevel("intermediate"); setStatus("active"); setSaved(true);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    } finally { setSaving(false); }
  }

  return <>
    <PageHeader title="Skills" lead="Compétences disponibles dans le système." />
    <Card>
      <h2 className="mb-3 font-semibold">Ajouter une compétence</h2>
      <form onSubmit={saveSkill} className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">Nom<input required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2" /></label>
        <label className="grid gap-1 text-sm">Catégorie<input maxLength={80} value={category} onChange={e => setCategory(e.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2" /></label>
        <label className="grid gap-1 text-sm">Niveau<select value={level} onChange={e => setLevel(e.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2"><option value="beginner">Débutant</option><option value="intermediate">Intermédiaire</option><option value="advanced">Avancé</option><option value="expert">Expert</option></select></label>
        <label className="grid gap-1 text-sm">Statut<select value={status} onChange={e => setStatus(e.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2"><option value="draft">Brouillon</option><option value="active">Actif</option><option value="archived">Archivé</option></select></label>
        <label className="grid gap-1 text-sm md:col-span-2">Description<textarea rows={3} maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2" /></label>
        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Enregistrement…" : "Enregistrer la compétence"}</button>
          {saved && <span role="status" className="text-sm text-emerald-600">Compétence enregistrée.</span>}
          {saveError && <span role="alert" className="text-sm text-bad">{saveError}</span>}
        </div>
      </form>
    </Card>
    <div className="mt-5"><ConnectedList title="Compétences enregistrées" lead="Catalogue synchronisé avec Neon." load={loadSkills} /></div>
  </>;
}
type IntegrationApi = {
  catalog: () => Promise<unknown[]>;
  connections: () => Promise<unknown[]>;
  tools: () => Promise<unknown[]>;
  permissions: () => Promise<unknown[]>;
  grants: () => Promise<unknown[]>;
  connectApiKey: (id: string, input: { apiKey: string; displayName: string }) => Promise<void>;
  test: (id: string) => Promise<string>;
  refresh: (id: string) => Promise<string>;
  disconnect: (id: string) => Promise<void>;
  revoke: (id: string) => Promise<void>;
  setPermission: (input: { agentId: string; providerId: string; allowed: boolean; scopes?: string[] }) => Promise<void>;
  setToolEnabled: (id: string, enabled: boolean) => Promise<void>;
  setGrant: (input: { agentId: string; toolId: string }, granted: boolean) => Promise<void>;
};

function IntegrationRows({ title, rows, action }: { title: string; rows: DataRecord[]; action?: (row: DataRecord) => ReactNode }) {
  return <section className="mb-6 last:mb-0">
    <h3 className="mb-3 text-sm font-semibold">{title} <span className="text-muted">({rows.length})</span></h3>
    {rows.length === 0 ? <p className="text-sm text-muted">Aucun élément enregistré.</p> :
      <div className="overflow-x-auto rounded-xl border border-line"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-raised"><tr><th className="px-3 py-2">Élément</th><th className="px-3 py-2">Détails</th><th className="px-3 py-2">État</th><th className="px-3 py-2">Actions</th></tr></thead>
      <tbody>{rows.map((row,index)=><tr key={String(row.id ?? index)} className="border-t border-line align-top">
        <td className="px-3 py-3 font-medium">{displayValue(row.name ?? row.display_name ?? row.tool_name ?? row.tool_key ?? row.provider_name ?? row.provider_id)}</td>
        <td className="max-w-[360px] break-words px-3 py-3 text-muted">{displayValue(row.description ?? row.agent_id ?? row.scopes ?? row.auth_type ?? row.tool_id)}</td>
        <td className="px-3 py-3">{displayValue(row.status ?? (row.enabled ?? row.allowed ?? row.granted))}</td>
        <td className="px-3 py-3">{action ? action(row) : "—"}</td>
      </tr>)}</tbody></table></div>}
  </section>;
}

export function IntegrationsPage() {
  const integrationApi = api.integrations as unknown as IntegrationApi;
  const [data,setData] = useState<{catalog:DataRecord[];connections:DataRecord[];tools:DataRecord[];permissions:DataRecord[];grants:DataRecord[];agents:DataRecord[]}>({catalog:[],connections:[],tools:[],permissions:[],grants:[],agents:[]});
  const [selectedAgent,setSelectedAgent] = useState("");
  const [selectedTool,setSelectedTool] = useState("");
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState("");
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [selectedProvider,setSelectedProvider] = useState("");
  const [credentialName,setCredentialName] = useState("");
  const [apiKey,setApiKey] = useState("");
  const [testDialog,setTestDialog] = useState<{name:string; phase:"waiting"|"success"|"error"; message:string}>();

  async function refresh() {
    setLoading(true); setError("");
    try {
      const [catalog,connections,tools,permissions,grants,agents] = await Promise.all([integrationApi.catalog(),integrationApi.connections(),integrationApi.tools(),integrationApi.permissions(),integrationApi.grants(),api.agents.list()]);
      const records = (items: unknown[]) => items.filter((item): item is DataRecord => !!item && typeof item === "object" && !Array.isArray(item));
      setData({catalog:records(catalog),connections:records(connections),tools:records(tools),permissions:records(permissions),grants:records(grants),agents:records(agents)});
    } catch(cause) { setError(cause instanceof Error ? cause.message : "Chargement des intégrations impossible."); }
    finally { setLoading(false); }
  }

  async function act(key: string, fn: () => Promise<unknown>) {
    setBusy(key); setError(""); setNotice("");
    try { const result = await fn(); setNotice(typeof result === "string" ? result : "Modification enregistrée."); await refresh(); }
    catch(cause) { setError(cause instanceof Error ? cause.message : "Action impossible."); }
    finally { setBusy(""); }
  }

  async function testConnection(id: string, name: string) {
    setBusy(id + ":test");
    setError("");
    setNotice("");
    setTestDialog({ name, phase: "waiting", message: "Requête envoyée. Attente de la réponse du fournisseur…" });
    try {
      const message = await integrationApi.test(id);
      setTestDialog({ name, phase: "success", message: message || "Le fournisseur a répondu : connexion vérifiée." });
      await refresh();
    } catch(cause) {
      setTestDialog({ name, phase: "error", message: cause instanceof Error ? cause.message : "Le test de connexion a échoué." });
      await refresh();
    } finally {
      setBusy("");
    }
  }

  useEffect(() => { void refresh(); }, []);

  return <>
    <PageHeader title="Centre des intégrations" lead="Catalogue, connexions, outils et autorisations des fournisseurs." />
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-semibold">Administration des intégrations</h2><p className="mt-1 text-xs text-muted">Les changements de droits et d'activation sont enregistrés dans Neon et audités.</p></div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-lg border border-line px-3 py-2 text-sm disabled:opacity-50">{loading ? "Actualisation…" : "Actualiser"}</button>
      </div>
      {error && <p role="alert" className="mb-3 rounded-xl border border-bad/30 bg-bad/5 p-3 text-sm">{error}</p>}
      {notice && <p role="status" className="mb-3 rounded-xl border border-line p-3 text-sm">{notice}</p>}
      <div className="mb-5 rounded-xl border border-line bg-raised p-4 text-sm">
        <p className="font-semibold">Connecteurs externes</p>
        <p className="mt-1 text-muted">Les clés API sont chiffrées côté serveur. Les sept fournisseurs du catalogue disposent maintenant d’un contrôle de connexion dédié ; OAuth et MCP restent à intégrer. Le test Tavily lance une recherche minimale et consomme 1 crédit. Aucun secret n’est affiché dans le tableau.</p>
      </div>
      {loading ? <p role="status" className="text-sm text-muted">Chargement des intégrations…</p> : <>
        {data.catalog.some(provider => provider.auth_type === "api_key" && provider.status !== "disabled") && <section className="mb-6 rounded-xl border border-line p-4">
          <h3 className="font-semibold">Enregistrer une clé API</h3>
          <p className="mt-1 text-sm text-muted">La clé est chiffrée côté serveur. Après enregistrement, utilisez « Tester » pour vérifier la connexion auprès du fournisseur.</p>
          <form className="mt-3 grid gap-3 md:grid-cols-2" onSubmit={event => {
            event.preventDefault();
            if (!selectedProvider || !apiKey.trim() || !credentialName.trim()) return;
            void act("credential", async () => {
              await integrationApi.connectApiKey(selectedProvider, { apiKey: apiKey.trim(), displayName: credentialName.trim() });
              setApiKey(""); setCredentialName("");
              return "Clé chiffrée et enregistrée. Lancez « Tester » pour vérifier la connexion.";
            });
          }}>
            <label className="grid gap-1 text-sm">Fournisseur
              <select required value={selectedProvider} onChange={event => setSelectedProvider(event.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2">
                <option value="">Choisir un fournisseur</option>
                {data.catalog.filter(provider => provider.auth_type === "api_key" && provider.status !== "disabled").map(provider => <option key={String(provider.id)} value={String(provider.id)}>{displayValue(provider.name)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Nom de la connexion
              <input required minLength={2} maxLength={180} value={credentialName} onChange={event => setCredentialName(event.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2" />
            </label>
            <label className="grid gap-1 text-sm md:col-span-2">Clé API
              <input required minLength={8} maxLength={8192} type="password" autoComplete="off" value={apiKey} onChange={event => setApiKey(event.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2" />
            </label>
            <div className="md:col-span-2">
              <button type="submit" disabled={!!busy || !selectedProvider || !credentialName.trim() || apiKey.trim().length < 8} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === "credential" ? "Chiffrement…" : "Chiffrer et enregistrer"}</button>
            </div>
          </form>
        </section>}
        <section className="mb-6 rounded-xl border border-line p-4">
          <div className="mb-3">
            <h3 className="font-semibold">Attribuer un outil à un agent</h3>
            <p className="mt-1 text-sm text-muted">Cette action crée ou met à jour les deux niveaux de contrôle : accès au fournisseur et délégation de l’outil. Seuls les agents actifs et les outils activés sont proposés.</p>
          </div>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={event => {
            event.preventDefault();
            const agent = data.agents.find(item => String(item.id) === selectedAgent);
            const tool = data.tools.find(item => String(item.id) === selectedTool);
            if (!agent || !tool || tool.enabled !== true) return;
            void act("grant:"+selectedAgent+":"+selectedTool, async () => {
              const scopes = [String(tool.tool_key ?? "")].filter(Boolean);
              await integrationApi.setPermission({agentId:selectedAgent,providerId:String(tool.provider_id),allowed:true,scopes});
              await integrationApi.setGrant({agentId:selectedAgent,toolId:selectedTool},true);
              setSelectedTool("");
              return "Accès fournisseur et délégation de l’outil accordés à l’agent.";
            });
          }}>
            <label className="grid gap-1 text-sm">Agent
              <select required value={selectedAgent} onChange={event => setSelectedAgent(event.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2">
                <option value="">Choisir un agent actif</option>
                {data.agents.filter(agent => agent.status === "active").map(agent => <option key={String(agent.id)} value={String(agent.id)}>{displayValue(agent.name)} · {displayValue(agent.role)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Outil
              <select required value={selectedTool} onChange={event => setSelectedTool(event.target.value)} className="rounded-xl border border-line bg-transparent px-3 py-2">
                <option value="">Choisir un outil activé</option>
                {data.tools.filter(tool => tool.enabled === true).map(tool => <option key={String(tool.id)} value={String(tool.id)}>{displayValue(tool.provider_name ?? tool.provider_id)} — {displayValue(tool.name ?? tool.tool_key)}</option>)}
              </select>
            </label>
            <div className="md:col-span-2 flex flex-wrap items-center gap-3">
              <button type="submit" disabled={!!busy || !selectedAgent || !selectedTool || data.agents.every(agent => agent.status !== "active") || data.tools.every(tool => tool.enabled !== true)} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy.startsWith("grant:") ? "Attribution…" : "Accorder l’outil"}</button>
              <span className="text-xs text-muted">{data.agents.filter(agent => agent.status === "active").length} agent(s) actif(s) · {data.tools.filter(tool => tool.enabled === true).length} outil(s) activé(s)</span>
            </div>
          </form>
        </section>
        <IntegrationRows title="Catalogue fournisseurs" rows={data.catalog} />
        <IntegrationRows title="Connexions" rows={data.connections} action={row => {
          const id=String(row.id ?? "");
          return <div className="flex flex-wrap gap-2">
            <button disabled={!!busy} onClick={()=>void testConnection(id, displayValue(row.display_name ?? row.provider_name ?? "Fournisseur"))} className="rounded-lg border border-line px-2 py-1 text-xs disabled:opacity-50">{busy === id + ":test" ? "Test en cours…" : "Tester"}</button>
            <button disabled={!!busy} onClick={()=>void act(id+":refresh",()=>integrationApi.refresh(id))} className="rounded-lg border border-line px-2 py-1 text-xs disabled:opacity-50">Actualiser</button>
            <button disabled={!!busy} onClick={()=>void act(id+":disconnect",()=>integrationApi.disconnect(id))} className="rounded-lg border border-line px-2 py-1 text-xs disabled:opacity-50">Déconnecter</button>
            <button disabled={!!busy} onClick={()=>void act(id+":revoke",()=>integrationApi.revoke(id))} className="rounded-lg border border-bad/30 px-2 py-1 text-xs disabled:opacity-50">Révoquer</button>
          </div>;
        }} />
        <IntegrationRows title="Outils disponibles" rows={data.tools} action={row => {
          const id=String(row.id ?? ""); const enabled=row.enabled===true;
          return <button disabled={!!busy} onClick={()=>void act(id+":enabled",()=>integrationApi.setToolEnabled(id,!enabled))} className="rounded-lg border border-line px-2 py-1 text-xs disabled:opacity-50">{enabled ? "Désactiver" : "Activer"}</button>;
        }} />
        <IntegrationRows title="Autorisations fournisseur par agent" rows={data.permissions} action={row => {
          const agentId=String(row.agent_id ?? ""); const providerId=String(row.provider_id ?? ""); const allowed=row.allowed===true;
          return <button disabled={!!busy} onClick={()=>void act(agentId+providerId,()=>integrationApi.setPermission({agentId,providerId,allowed:!allowed,scopes:Array.isArray(row.scopes)?row.scopes as string[]:[]}))} className="rounded-lg border border-line px-2 py-1 text-xs disabled:opacity-50">{allowed ? "Retirer l'accès" : "Autoriser"}</button>;
        }} />
        <IntegrationRows title="Autorisations par outil" rows={data.grants} action={row => {
          const agentId=String(row.agent_id ?? ""); const toolId=String(row.tool_id ?? ""); const granted=row.granted===true;
          return <button disabled={!!busy} onClick={()=>void act(agentId+toolId,()=>integrationApi.setGrant({agentId,toolId},!granted))} className="rounded-lg border border-line px-2 py-1 text-xs disabled:opacity-50">{granted ? "Retirer" : "Accorder"}</button>;
        }} />
      </>}
    </Card>
      {testDialog && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="connection-test-title" className="w-full max-w-md rounded-2xl border border-line bg-raised p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Vérification du fournisseur</p>
              <h2 id="connection-test-title" className="mt-1 text-lg font-semibold">{testDialog.name}</h2>
            </div>
            <button type="button" onClick={() => setTestDialog(undefined)} disabled={testDialog.phase === "waiting"} aria-label="Fermer" className="rounded-lg border border-line px-2 py-1 text-sm disabled:opacity-40">✕</button>
          </div>
          {testDialog.phase === "waiting" ? <>
            <div className="my-5 flex items-center gap-3">
              <span className="h-6 w-6 shrink-0 animate-spin rounded-full border-2 border-accent/25 border-t-accent" aria-hidden="true" />
              <div><p className="text-sm font-medium">Test en cours</p><p className="mt-1 text-sm text-muted">{testDialog.message}</p></div>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full w-1/3 animate-pulse rounded-full bg-accent" /></div>
            <p className="mt-3 text-xs text-muted">La durée dépend du temps de réponse de l’API. Aucun pourcentage artificiel n’est affiché.</p>
          </> : <>
            <div className="my-5 flex items-start gap-3">
              <span className={testDialog.phase === "success" ? "text-emerald-600" : "text-bad"} aria-hidden="true">{testDialog.phase === "success" ? "✓" : "!"}</span>
              <div><p className="text-sm font-semibold">{testDialog.phase === "success" ? "Connexion vérifiée" : "Échec du test"}</p><p role={testDialog.phase === "success" ? "status" : "alert"} className="mt-1 break-words text-sm text-muted">{testDialog.message}</p></div>
            </div>
            <button type="button" onClick={() => setTestDialog(undefined)} className="w-full rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white">Fermer</button>
          </>}
        </section>
      </div>}
  </>;
}
export function ActivityPage() { return <ConnectedList title="Journal d'activité" lead="Événements et traces d'audit du système." load={loadEvents} />; }
export function CompaniesPage() { return <ConnectedList title="Entreprises" lead="Entreprises et organisations partenaires." load={loadCompanies} />; }
export function ReportsPage() { return <ConnectedList title="Rapports" lead="Indicateurs financiers réels issus de Neon." load={loadReports} />; }

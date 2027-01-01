import { useEffect, useState, type FormEvent } from "react";
import * as lu from "react-icons/lu";
import { api } from "../services";
import { Empty, PageHeader } from "../components/ui";

type Mission = {
  id: string;
  title: string;
  objective?: string;
  status: string;
  priority?: string;
  unit_name?: string;
  lead_agent_name?: string;
  created_at?: string;
  ai_provider_name?: string;
  ai_provider_id?: string;
  ai_model?: string;
};

type ProviderOption = {
  connectionId: string;
  providerId: string;
  providerName: string;
  displayName: string;
  models: Array<{ id: string; name: string; pricingConfigured?: boolean }>;
  modelError?: string;
};

type DirectAiCatalogApi = {
  catalog: () => Promise<{ providers: ProviderOption[] }>;
};

type WorkspaceApi = {
  createMission: (input: Record<string, unknown>) => Promise<{ id: string; [key: string]: unknown }>;
  routeMission: (id: string) => Promise<{ routed?: boolean; staffed?: boolean; pole?: { name?: string }; agents?: Array<{ name?: string }>; execution?: { status?: string; error?: string; code?: string; result?: { text?: string } } }>;
};

const statusLabels: Record<string, string> = {
  draft: "Brouillon", proposed: "À traiter", approved: "Approuvée",
  in_progress: "En cours", blocked: "Bloquée", completed: "Terminée",
  failed: "Échec", cancelled: "Annulée"
};

const statusStyles: Record<string, string> = {
  draft: "border-line bg-raised text-muted",
  proposed: "border-violet-500/25 bg-violet-500/10 text-violet-600",
  approved: "border-sky-500/25 bg-sky-500/10 text-sky-600",
  in_progress: "border-cyan-500/25 bg-cyan-500/10 text-cyan-600",
  blocked: "border-amber-500/25 bg-amber-500/10 text-amber-600",
  completed: "border-emerald-500/25 bg-emerald-500/10 text-emerald-600",
  failed: "border-rose-500/25 bg-rose-500/10 text-rose-600",
  cancelled: "border-line bg-raised text-muted"
};

export function preserveConnectedProviders(providers: ProviderOption[]) {
  // Keep every tested connection visible; pricing is a launch requirement, not a visibility filter.
  return providers;
}

export function titleFromObjective(objective: string) {
  const firstLine = objective.trim().split(/[.!?\n]/, 1)[0]?.trim() ?? "";
  return (firstLine || objective.trim()).slice(0, 180);
}

export function DirectMissionsPage() {
  const workspace = (api as unknown as { workspace: WorkspaceApi }).workspace;
  const directAi = (api as unknown as { directAi: DirectAiCatalogApi }).directAi;
  const [missions, setMissions] = useState<Mission[]>([]);
  const [objective, setObjective] = useState("");
  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [selectedConnectionId, setSelectedConnectionId] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(true);

  const availableProviders = preserveConnectedProviders(providers);
  const selectedProvider = availableProviders.find(provider => provider.connectionId === selectedConnectionId);
  const availableModels = selectedProvider?.models ?? [];
  const selectedModelOption = availableModels.find(model => model.id === selectedModel);
  const selectedModelReady = selectedModelOption?.pricingConfigured === true;

  async function refresh(initial = false) {
    if (initial) setLoading(true); else setRefreshing(true);
    setError("");
    try {
      const rows = await api.missions.list();
      setMissions(Array.isArray(rows) ? rows as Mission[] : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de charger les missions.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void refresh(true);
    void directAi.catalog().then(catalog => {
      const rows = Array.isArray(catalog.providers) ? catalog.providers : [];
      setProviders(rows);
      // L'utilisateur choisit explicitement le fournisseur et le modèle pour chaque mission.
      setSelectedConnectionId("");
      setSelectedModel("");
    }).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "Impossible de charger les fournisseurs IA.");
    }).finally(() => setCatalogLoading(false));
  }, []);

  async function launchMission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanObjective = objective.trim();
    if (cleanObjective.length < 3 || launching || !selectedProvider || !selectedModelReady) return;
    setLaunching(true);
    setError("");
    setNotice("");
    try {
      const mission = await workspace.createMission({
        title: titleFromObjective(cleanObjective),
        objective: cleanObjective,
        instructions: "",
        priority: "normal",
        status: "proposed",
        required_capabilities: [],
        ai_provider_connection_id: selectedProvider.connectionId,
        ai_provider_id: selectedProvider.providerId,
        ai_model: selectedModel
      });
      setObjective("");
      let routeError = "";
      try {
        const routed = await workspace.routeMission(mission.id);
        if (routed.staffed === false) {
          setNotice("Mission enregistrée, mais aucun agent actif ne peut encore la prendre en charge. Elle est bloquée.");
        } else {
          const agent = routed.agents?.[0]?.name;
          const pole = routed.pole?.name;
          const execution = routed.execution;
          if (execution?.status === "succeeded") {
            setNotice("Mission exécutée automatiquement" + (agent ? " par " + agent : "") + (pole ? " · " + pole : "") + " · " + selectedProvider.displayName + " / " + selectedModel + ".");
          } else if (execution?.status === "blocked" || execution?.status === "failed") {
            setNotice("Mission attribuée automatiquement" + (agent ? " à " + agent : "") + ", mais l'exécution est " + (execution.status === "blocked" ? "bloquée" : "en échec") + ".");
            if (execution.error) setError(execution.error);
          } else {
            setNotice("Mission attribuée automatiquement" + (agent ? " à " + agent : "") + (pole ? " · " + pole : "") + " · " + selectedProvider.displayName + " / " + selectedModel + ". État : " + (execution?.status ?? "en attente") + ".");
          }
        }
      } catch (cause) {
        routeError = cause instanceof Error ? cause.message : "Routage indisponible.";
        setNotice("Mission enregistrée, mais elle n'a pas pu être confiée à un agent.");
      }
      await refresh();
      if (routeError) setError(routeError);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La création de la mission a échoué.");
    } finally {
      setLaunching(false);
    }
  }

  return <div className="space-y-6">
    <PageHeader title="Missions" lead="Décris le résultat attendu. Le système s'occupe du reste." />

    <section className="relative overflow-hidden rounded-3xl border border-line bg-surface p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-accent/10 blur-3xl" />
      <div className="relative max-w-3xl">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-line bg-raised px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
          <lu.LuZap className="size-3.5 text-accent" /> Lancement rapide
        </div>
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Quelle mission doit être accomplie ?</h2>
        <p className="mt-2 text-sm leading-6 text-muted">Une seule consigne suffit. Les compétences déjà enregistrées sur les agents sont réutilisées automatiquement.</p>

        <form onSubmit={launchMission} className="mt-5 space-y-3">
          <label htmlFor="mission-objective" className="sr-only">Objectif de la mission</label>
          <textarea
            id="mission-objective"
            aria-label="Objectif de la mission"
            required
            minLength={3}
            maxLength={3000}
            rows={4}
            value={objective}
            onChange={event => setObjective(event.target.value)}
            placeholder="Ex. Analyse le marché des chaussures au Bénin et identifie les trois meilleures opportunités commerciales…"
            className="w-full resize-y rounded-2xl border border-line bg-raised px-4 py-3 text-sm leading-6 outline-none transition focus:border-accent"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium text-muted">
              Fournisseur IA
              <select aria-label="Fournisseur IA" value={selectedConnectionId} disabled={catalogLoading || availableProviders.length === 0} onChange={event => {
                const next = availableProviders.find(provider => provider.connectionId === event.target.value);
                setSelectedConnectionId(event.target.value);
                setSelectedModel("");
              }} className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-main outline-none focus:border-accent">
                <option value="">{catalogLoading ? "Chargement des fournisseurs…" : availableProviders.length === 0 ? "Aucun fournisseur prêt" : "Choisir un fournisseur connecté"}</option>
                {availableProviders.map(provider => <option key={provider.connectionId} value={provider.connectionId}>{provider.displayName}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-muted">
              Modèle
              <select aria-label="Modèle IA" value={selectedModel} disabled={!selectedProvider || availableModels.length === 0} onChange={event => setSelectedModel(event.target.value)} className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-main outline-none focus:border-accent">
                <option value="">{selectedProvider ? "Choisir un modèle" : "Sélectionner d'abord un fournisseur"}</option>
                {availableModels.map(model => <option key={model.id} value={model.id} disabled={model.pricingConfigured !== true}>{model.name}{model.pricingConfigured === true ? "" : " · tarif à configurer"}</option>)}
              </select>
            </label>
          </div>
          {!catalogLoading && availableProviders.length === 0 && <p role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-700">Aucun fournisseur connecté et testé n'a été renvoyé par le catalogue. Vérifie les connexions dans Intégrations.</p>}
          {!catalogLoading && selectedProvider?.modelError && <p role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-700">{selectedProvider.modelError}</p>}
          {!catalogLoading && selectedProvider && availableModels.length > 0 && !availableModels.some(model => model.pricingConfigured === true) && <p role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-700">Les modèles de ce fournisseur sont visibles, mais leur tarification doit être configurée côté serveur avant de pouvoir lancer une mission.</p>}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-5 text-muted">Agent et pôle attribués automatiquement. Le fournisseur et le modèle choisis sont enregistrés avec la mission.</p>
            <button type="submit" disabled={launching || objective.trim().length < 3 || !selectedProvider || !selectedModelReady || catalogLoading} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
              {launching ? <><lu.LuLoaderCircle className="size-4 animate-spin" />Lancement…</> : <><lu.LuZap className="size-4" />Lancer la mission</>}
            </button>
          </div>
        </form>
        {notice && <p role="status" className="mt-4 rounded-xl border border-line bg-raised p-3 text-sm">{notice}</p>}
        {error && <p role="alert" className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 text-sm text-rose-600">{error}</p>}
      </div>
    </section>

    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-semibold">Historique des missions</h2><p className="mt-1 text-xs text-muted">{missions.length} mission(s) enregistrée(s)</p></div>
        <button type="button" onClick={() => void refresh()} disabled={refreshing || loading} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-medium disabled:opacity-50">
          <lu.LuRefreshCw className={"size-3.5 " + (refreshing ? "animate-spin" : "")} />Actualiser
        </button>
      </div>
      {loading ? <p role="status" className="py-8 text-sm text-muted">Chargement des missions…</p>
        : missions.length === 0 ? <Empty title="Aucune mission pour le moment" hint="Ta première mission apparaîtra ici après son lancement." />
        : <div className="space-y-3">
          {missions.map(mission => <article key={mission.id} className="rounded-xl border border-line p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1"><h3 className="font-semibold">{mission.title}</h3><p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm leading-5 text-muted">{mission.objective}</p></div>
              <span className={"shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold " + (statusStyles[mission.status] ?? statusStyles.draft)}>{statusLabels[mission.status] ?? mission.status}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              <span>{mission.lead_agent_name || "Agent à attribuer"}</span>
              <span>{mission.unit_name || "Pôle à déterminer"}</span>
              {mission.ai_provider_name && <span>{mission.ai_provider_name} · {mission.ai_model}</span>}
              {mission.created_at && <span>{new Date(mission.created_at).toLocaleDateString()}</span>}
            </div>
          </article>)}
        </div>}
    </section>
    <p className="px-1 text-xs text-muted">Le fournisseur et le modèle sont validés côté serveur, puis transmis au worker. Aucun budget interne ne bloque le lancement.</p>
  </div>;
}

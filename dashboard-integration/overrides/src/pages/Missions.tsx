import { Fragment, useEffect, useState, type FormEvent } from "react";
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
  progress?: number;
  result?: { text?: string; outputText?: string; response?: { outputText?: string } } | string | null;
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
  archiveMission: (id: string) => Promise<unknown>;
  restoreMission: (id: string) => Promise<unknown>;
  deleteMission: (id: string) => Promise<unknown>;
  routeMission: (id: string) => Promise<{ routed?: boolean; staffed?: boolean; pole?: { name?: string }; agents?: Array<{ name?: string }>; execution?: { status?: string; error?: string; code?: string; result?: { text?: string } } }>;
};

const statusLabels: Record<string, string> = {
  draft: "Brouillon", proposed: "À traiter", approved: "Approuvée",
  in_progress: "En cours", blocked: "Bloquée", completed: "Terminée",
  failed: "Échec", cancelled: "Annulée", archived: "Archivée", deleted: "Supprimée"
};

const statusStyles: Record<string, string> = {
  draft: "border-line bg-raised text-muted",
  proposed: "border-violet-500/25 bg-violet-500/10 text-violet-600",
  approved: "border-sky-500/25 bg-sky-500/10 text-sky-600",
  in_progress: "border-cyan-500/25 bg-cyan-500/10 text-cyan-600",
  blocked: "border-amber-500/25 bg-amber-500/10 text-amber-600",
  completed: "border-emerald-500/25 bg-emerald-500/10 text-emerald-600",
  failed: "border-rose-500/25 bg-rose-500/10 text-rose-600",
  cancelled: "border-line bg-raised text-muted",
  archived: "border-line bg-raised text-muted",
  deleted: "border-rose-500/25 bg-rose-500/5 text-rose-600"
};

export function preserveConnectedProviders(providers: ProviderOption[]) {
  // Keep every tested connection visible; pricing is a launch requirement, not a visibility filter.
  return providers;
}

export function providerOptionLabel(provider: ProviderOption) {
  const connectionName = provider.displayName.trim();
  if (provider.providerId.startsWith("custom-")) {
    return (connectionName || provider.providerName) + " — API personnalisée";
  }
  const providerName = provider.providerName.trim();
  if (!providerName || connectionName.toLowerCase().startsWith(providerName.toLowerCase())) {
    return connectionName || providerName;
  }
  return providerName + " · " + connectionName;
}

export function modelOptionLabel(model: { id: string; name: string }) {
  return model.name === model.id ? model.name : model.name + " (" + model.id + ")";
}

export function missionResultText(result: Mission["result"]): string {
  if (typeof result === "string") return result.trim();
  if (!result || typeof result !== "object") return "";
  const candidates = [result.text, result.outputText, result.response?.outputText];
  return candidates.find(value => typeof value === "string" && value.trim().length > 0)?.trim() ?? "";
}


function InlineMissionMarkdown({ text }: { text: string }) {
  const tokens = text.split(/(\\*\\*[^*]+\\*\\*|`[^`]+`|\\*[^*]+\\*)/g).filter(Boolean);
  return <>{tokens.map((token, index) => {
    if (token.startsWith("**") && token.endsWith("**")) return <strong key={index} className="font-semibold text-main">{token.slice(2, -2)}</strong>;
    if (token.startsWith("`") && token.endsWith("`")) return <code key={index} className="rounded-md bg-raised px-1.5 py-0.5 font-mono text-[0.9em]">{token.slice(1, -1)}</code>;
    if (token.startsWith("*") && token.endsWith("*")) return <em key={index}>{token.slice(1, -1)}</em>;
    return <Fragment key={index}>{token}</Fragment>;
  })}</>;
}

function MissionMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\\r/g, "").split("\\n");
  const blocks: Array<{ type: string; value: string[]; level?: number }> = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) { index++; continue; }
    if (/^(---+|\\*\\*\\*+)$/.test(line)) { blocks.push({ type: "rule", value: [] }); index++; continue; }
    const heading = /^(#{1,3})\\s+(.+)$/.exec(line);
    if (heading) { blocks.push({ type: "heading", value: [heading[2]], level: heading[1].length }); index++; continue; }
    const ordered = /^\\d+\\.\\s+/.test(line);
    const unordered = /^[-*]\\s+/.test(line);
    if (ordered || unordered) {
      const items: string[] = [];
      while (index < lines.length && (ordered ? /^\\s*\\d+\\.\\s+/.test(lines[index]) : /^\\s*[-*]\\s+/.test(lines[index]))) {
        items.push(lines[index].replace(/^\\s*(?:\\d+\\.|[-*])\\s+/, "").trim());
        index++;
      }
      blocks.push({ type: ordered ? "ordered" : "unordered", value: items });
      continue;
    }
    if (line.startsWith("```")) {
      index++;
      const code: string[] = [];
      while (index < lines.length && !lines[index].trim().startsWith("```")) code.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push({ type: "code", value: [code.join("\\n")] });
      continue;
    }
    const paragraph = [line];
    index++;
    while (index < lines.length && lines[index].trim() && !/^(#{1,3}\\s|---+$|\\*\\*\\*+$|\\d+\\.\\s+|[-*]\\s+|```)/.test(lines[index].trim())) {
      paragraph.push(lines[index].trim());
      index++;
    }
    blocks.push({ type: "paragraph", value: [paragraph.join(" ")] });
  }

  return <div className="mx-auto w-full max-w-3xl space-y-4 text-[15px] leading-7 text-main">
    {blocks.map((block, i) => {
      if (block.type === "rule") return <hr key={i} className="border-line" />;
      if (block.type === "heading") {
        const headingClass = block.level === 1 ? "text-xl font-bold tracking-tight" : block.level === 2 ? "text-lg font-semibold tracking-tight" : "text-base font-semibold";
        return <h3 key={i} className={headingClass}><InlineMissionMarkdown text={block.value[0]} /></h3>;
      }
      if (block.type === "ordered" || block.type === "unordered") {
        const Tag = block.type === "ordered" ? "ol" : "ul";
        return <Tag key={i} className={block.type === "ordered" ? "list-decimal space-y-2 pl-6 marker:font-semibold marker:text-accent" : "list-disc space-y-2 pl-6 marker:text-accent"}>
          {block.value.map((item, j) => <li key={j} className="pl-1"><InlineMissionMarkdown text={item} /></li>)}
        </Tag>;
      }
      if (block.type === "code") return <pre key={i} className="overflow-x-auto rounded-xl border border-line bg-raised p-4 text-sm leading-6"><code>{block.value[0]}</code></pre>;
      return <p key={i} className="whitespace-normal break-words"><InlineMissionMarkdown text={block.value[0]} /></p>;
    })}
  </div>;
}

export function titleFromObjective(objective: string) {
  const firstLine = objective.trim().split(/[.!?\n]/, 1)[0]?.trim() ?? "";
  return (firstLine || objective.trim()).slice(0, 180);
}

export function DirectMissionsPage() {
  const workspace = (api as unknown as { workspace: WorkspaceApi }).workspace;
  const missionApi = api.missions as unknown as { list: (includeDeleted?: boolean) => Promise<Mission[]> };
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
  const [statusFilter, setStatusFilter] = useState("all");
  const [actionBusy, setActionBusy] = useState("");
  const [selectedMission, setSelectedMission] = useState<Mission | null>(null);

  const availableProviders = preserveConnectedProviders(providers);
  const selectedProvider = availableProviders.find(provider => provider.connectionId === selectedConnectionId);
  const availableModels = selectedProvider?.models ?? [];
  const selectedModelOption = availableModels.find(model => model.id === selectedModel);
  const selectedModelReady = !!selectedModelOption;
  const visibleMissions = missions.filter(mission => statusFilter === "all" ? mission.status !== "deleted" : statusFilter === "active" ? ["draft","proposed","approved","in_progress","blocked"].includes(mission.status) : statusFilter === "finished" ? ["completed","failed","cancelled"].includes(mission.status) : mission.status === statusFilter);

  async function missionAction(id: string, action: "archive" | "restore" | "delete") {
    if (actionBusy) return;
    const prompt = action === "delete" ? "Supprimer cette mission de la liste ? Son historique technique sera conservé." : action === "archive" ? "Archiver cette mission ?" : "Restaurer cette mission ?";
    if (!window.confirm(prompt)) return;
    setActionBusy(id + ":" + action);
    setError("");
    try {
      if (action === "archive") await workspace.archiveMission(id);
      else if (action === "restore") await workspace.restoreMission(id);
      else await workspace.deleteMission(id);
      setNotice(action === "delete" ? "Mission supprimée de la liste." : action === "archive" ? "Mission archivée." : "Mission restaurée.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de modifier cette mission.");
    } finally { setActionBusy(""); }
  }

  async function refresh(initial = false) {
    if (initial) setLoading(true); else setRefreshing(true);
    setError("");
    try {
      const rows = await missionApi.list(true);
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
                {availableProviders.map(provider => <option key={provider.connectionId} value={provider.connectionId}>{providerOptionLabel(provider)}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-muted">
              Modèle
              <select aria-label="Modèle IA" value={selectedModel} disabled={!selectedProvider || availableModels.length === 0} onChange={event => setSelectedModel(event.target.value)} className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-main outline-none focus:border-accent">
                <option value="">{selectedProvider ? "Choisir un modèle" : "Sélectionner d'abord un fournisseur"}</option>
                {availableModels.map(model => <option key={model.id} value={model.id}>{modelOptionLabel(model)}</option>)}
              </select>
            </label>
          </div>
          {!catalogLoading && availableProviders.length === 0 && <p role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-700">Aucun fournisseur connecté et testé n'a été renvoyé par le catalogue. Vérifie les connexions dans Intégrations.</p>}
          {!catalogLoading && selectedProvider?.providerId.startsWith("custom-") && <p role="status" className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-xs leading-5 text-sky-700">Cette connexion est une API personnalisée compatible OpenAI. Elle n'utilise pas automatiquement ta connexion native Anthropic, OpenAI ou Gemini.</p>}
          {!catalogLoading && selectedProvider?.modelError && <p role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-700">{selectedProvider.modelError}</p>}
          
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
        <div><h2 className="font-semibold">Historique des missions</h2><p className="mt-1 text-xs text-muted">{visibleMissions.length} / {missions.length} mission(s)</p></div>
        <div className="flex flex-wrap items-center gap-2"><select aria-label="Filtrer les missions" value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className="min-h-9 rounded-lg border border-line bg-raised px-3 text-xs"><option value="all">Toutes</option><option value="active">Actives</option><option value="finished">Terminées / échecs</option><option value="archived">Archivées</option><option value="deleted">Supprimées</option></select><button type="button" onClick={() => void refresh()} disabled={refreshing || loading} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-medium disabled:opacity-50">
          <lu.LuRefreshCw className={"size-3.5 " + (refreshing ? "animate-spin" : "")} />Actualiser
        </button></div>
      </div>
      {loading ? <p role="status" className="py-8 text-sm text-muted">Chargement des missions…</p>
        : visibleMissions.length === 0 ? <Empty title="Aucune mission dans cette vue" hint="Change le filtre ou lance une nouvelle mission." />
        : <div className="space-y-3">
          {visibleMissions.map(mission => <article key={mission.id} className="rounded-xl border border-line p-4">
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
            <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-line pt-3">
              {mission.status === "completed" && <button type="button" onClick={() => setSelectedMission(mission)} className="inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:brightness-110"><lu.LuFileText className="size-3.5" />Voir le résultat</button>}
              {["archived", "deleted"].includes(mission.status)
                ? <button type="button" onClick={() => void missionAction(mission.id, "restore")} disabled={!!actionBusy} className="rounded-lg border border-line px-3 py-2 text-xs font-medium disabled:opacity-50">{actionBusy === mission.id + ":restore" ? "Restauration…" : "Restaurer"}</button>
                : <button type="button" onClick={() => void missionAction(mission.id, "archive")} disabled={!!actionBusy} className="rounded-lg border border-line px-3 py-2 text-xs font-medium disabled:opacity-50">{actionBusy === mission.id + ":archive" ? "Archivage…" : "Archiver"}</button>}
              <button type="button" onClick={() => void missionAction(mission.id, "delete")} disabled={!!actionBusy} className="rounded-lg border border-rose-500/25 px-3 py-2 text-xs font-medium text-rose-600 disabled:opacity-50">{actionBusy === mission.id + ":delete" ? "Suppression…" : "Supprimer"}</button>
            </div>
          </article>)}
        </div>}
    </section>
    {selectedMission && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-3 sm:p-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedMission(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="mission-result-title" className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-line p-4 sm:p-6">
          <div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Résultat de mission</p><h2 id="mission-result-title" className="mt-1 text-lg font-semibold sm:text-xl">{selectedMission.title}</h2><p className="mt-1 text-xs text-muted">{selectedMission.ai_provider_name || selectedMission.ai_provider_id || "Fournisseur inconnu"}{selectedMission.ai_model ? " · " + selectedMission.ai_model : ""}</p></div>
          <button type="button" onClick={() => setSelectedMission(null)} aria-label="Fermer le résultat" className="shrink-0 rounded-lg border border-line p-2 text-muted hover:bg-raised"><lu.LuX className="size-4" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {missionResultText(selectedMission.result) ? <MissionMarkdown content={missionResultText(selectedMission.result)} /> : <div role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm leading-6 text-amber-700">La mission est marquée comme terminée, mais aucun texte de résultat n’est présent dans les données renvoyées. Aucune nouvelle génération n’a été lancée. Actualise l’historique ou vérifie l’enregistrement du résultat côté serveur.</div>}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4"><span className="text-xs text-muted">Résultat enregistré · consultation sans nouvel appel IA</span><button type="button" onClick={() => setSelectedMission(null)} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">Fermer</button></footer>
      </section>
    </div>}
    <p className="px-1 text-xs text-muted">Le fournisseur et le modèle sont validés côté serveur, puis transmis au worker. Aucun budget interne ne bloque le lancement.</p>
  </div>;
}

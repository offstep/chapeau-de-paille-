import { useEffect, useMemo, useState } from "react";
import * as lu from "react-icons/lu";
import { api } from "../services";
import { Card, Empty, PageHeader } from "../components/ui";

type Mission = {
  id: string; title: string; objective?: string; instructions?: string; status: string;
  priority?: string; unit_name?: string; lead_agent_name?: string; lead_agent_id?: string;
  budget_limit?: number | string | null; due_at?: string | null; result?: unknown;
  created_at?: string; updated_at?: string;
};

const statusLabels: Record<string, string> = {
  draft: "Brouillon", proposed: "À valider", approved: "Approuvée", in_progress: "En cours",
  blocked: "Bloquée", completed: "Terminée", failed: "Échec", cancelled: "Annulée"
};
const priorityLabels: Record<string, string> = { low: "Basse", normal: "Normale", high: "Haute", urgent: "Urgente" };
const statusStyles: Record<string, string> = {
  draft: "border-line bg-raised text-muted", proposed: "border-violet-500/25 bg-violet-500/10 text-violet-600",
  approved: "border-sky-500/25 bg-sky-500/10 text-sky-600", in_progress: "border-cyan-500/25 bg-cyan-500/10 text-cyan-600",
  blocked: "border-amber-500/25 bg-amber-500/10 text-amber-600", completed: "border-emerald-500/25 bg-emerald-500/10 text-emerald-600",
  failed: "border-rose-500/25 bg-rose-500/10 text-rose-600", cancelled: "border-line bg-raised text-muted"
};
const priorityStyles: Record<string, string> = {
  urgent: "text-rose-600", high: "text-amber-600", normal: "text-muted", low: "text-muted"
};
const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Non définie";

function Metric({ label, value, detail, icon: Icon }: { label: string; value: number; detail: string; icon: typeof lu.LuTarget }) {
  return <Card><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted">{label}</p><p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs text-muted">{detail}</p></div><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Icon className="size-5" /></span></div></Card>;
}

function MissionCard({ mission, onOpen }: { mission: Mission; onOpen: (mission: Mission) => void }) {
  const priority = mission.priority ?? "normal";
  return <button type="button" onClick={() => onOpen(mission)} className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-lg hover:shadow-black/[0.04] sm:p-5">
    <div className="flex items-start justify-between gap-3">
      <span className={"inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold " + (statusStyles[mission.status] ?? statusStyles.draft)}>{statusLabels[mission.status] ?? mission.status}</span>
      <span className={"flex items-center gap-1.5 text-[11px] font-semibold " + (priorityStyles[priority] ?? "text-muted")}><span className={"size-1.5 rounded-full " + (priority === "urgent" ? "bg-rose-500" : priority === "high" ? "bg-amber-500" : "bg-current opacity-50")} />{priorityLabels[priority] ?? priority}</span>
    </div>
    <h3 className="mt-4 line-clamp-2 text-base font-semibold leading-6 tracking-tight group-hover:text-accent">{mission.title}</h3>
    <p className="mt-2 line-clamp-3 min-h-[3.75rem] text-sm leading-5 text-muted">{mission.objective || mission.instructions || "Aucun objectif détaillé."}</p>
    <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
      <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Responsable</p><p className="mt-1 truncate text-xs font-medium">{mission.lead_agent_name || "Non attribué"}</p></div>
      <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Pôle</p><p className="mt-1 truncate text-xs font-medium">{mission.unit_name || "À définir"}</p></div>
    </div>
    <div className="mt-4 flex items-center justify-between text-[11px] text-muted"><span className="inline-flex items-center gap-1.5"><lu.LuCalendarClock className="size-3.5" />Échéance : {dateLabel(mission.due_at)}</span><lu.LuArrowUpRight className="size-4 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" /></div>
  </button>;
}

export function DirectMissionsPage() {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [selected, setSelected] = useState<Mission | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [priority, setPriority] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function refresh(initial = false) {
    if (initial) setLoading(true); else setRefreshing(true);
    setError("");
    try {
      const rows = await api.missions.list();
      setMissions(Array.isArray(rows) ? rows as Mission[] : []);
      setSelected(current => current ? ((rows as Mission[]).find(item => item.id === current.id) ?? null) : null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de charger les missions.");
    } finally { setLoading(false); setRefreshing(false); }
  }

  useEffect(() => { void refresh(true); }, []);

  const counts = useMemo(() => ({
    total: missions.length,
    active: missions.filter(item => item.status === "in_progress").length,
    pending: missions.filter(item => ["draft", "proposed", "approved"].includes(item.status)).length,
    completed: missions.filter(item => item.status === "completed").length
  }), [missions]);

  const visible = useMemo(() => missions.filter(item => {
    const matchesStatus = filter === "all" || item.status === filter;
    const matchesPriority = priority === "all" || (item.priority ?? "normal") === priority;
    const needle = query.trim().toLocaleLowerCase();
    const matchesSearch = !needle || [item.title, item.objective, item.instructions, item.unit_name, item.lead_agent_name].some(value => String(value ?? "").toLocaleLowerCase().includes(needle));
    return matchesStatus && matchesPriority && matchesSearch;
  }), [missions, filter, priority, query]);

  return <div className="space-y-6">
    <PageHeader title="Missions" lead="Définis les objectifs, suis les responsabilités et garde une vue claire sur l’avancement de chaque mission." />
    <section className="relative overflow-hidden rounded-3xl border border-line bg-surface p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-12 -top-20 size-64 rounded-full bg-accent/10 blur-3xl" />
      <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl"><div className="mb-3 inline-flex items-center gap-2 rounded-full border border-line bg-raised px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted"><lu.LuTarget className="size-3.5 text-accent" />Pilotage opérationnel</div><h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">De l’objectif à l’exécution.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-muted">Un espace central pour retrouver les missions, identifier les blocages et suivre les équipes responsables.</p></div>
        <a href="#/centre-commande" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"><lu.LuPlus className="size-4" />Gérer les missions<lu.LuArrowUpRight className="size-4" /></a>
      </div>
    </section>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Toutes les missions" value={counts.total} detail="Enregistrées dans le système" icon={lu.LuLayers3} />
      <Metric label="En cours" value={counts.active} detail="Exécution déclarée active" icon={lu.LuActivity} />
      <Metric label="À traiter" value={counts.pending} detail="Brouillons, propositions et validations" icon={lu.LuClock3} />
      <Metric label="Terminées" value={counts.completed} detail="Missions clôturées" icon={lu.LuCheckCircle2} />
    </div>

    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div><h2 className="font-semibold">Vue des missions</h2><p className="mt-1 text-xs text-muted">{visible.length} résultat(s) sur {missions.length}</p></div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative min-w-0 sm:w-64"><lu.LuSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><input aria-label="Rechercher une mission" value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher une mission…" className="h-10 w-full rounded-xl border border-line bg-raised pl-9 pr-3 text-sm outline-none focus:border-accent" /></label>
          <select aria-label="Filtrer par statut" value={filter} onChange={event => setFilter(event.target.value)} className="h-10 rounded-xl border border-line bg-raised px-3 text-sm"><option value="all">Tous les statuts</option>{Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
          <select aria-label="Filtrer par priorité" value={priority} onChange={event => setPriority(event.target.value)} className="h-10 rounded-xl border border-line bg-raised px-3 text-sm"><option value="all">Toutes les priorités</option>{Object.entries(priorityLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
          <button type="button" onClick={() => void refresh()} disabled={refreshing || loading} aria-label="Actualiser les missions" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line px-3 text-sm hover:bg-raised disabled:opacity-50"><lu.LuRefreshCw className={"size-4 " + (refreshing ? "animate-spin" : "")} />Actualiser</button>
        </div>
      </div>
      {error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 text-sm text-rose-600"><lu.LuCircleAlert className="mt-0.5 size-4 shrink-0" /><span>{error}</span><button type="button" onClick={() => void refresh()} className="ml-auto shrink-0 underline">Réessayer</button></div>}
      {loading ? <div role="status" className="grid gap-3 pt-5 sm:grid-cols-2 xl:grid-cols-3">{[1,2,3].map(item => <div key={item} className="h-56 animate-pulse rounded-2xl border border-line bg-raised" />)}</div>
        : visible.length === 0 ? <div className="py-12"><Empty title={missions.length ? "Aucun résultat" : "Aucune mission enregistrée"} hint={missions.length ? "Essaie de modifier les filtres ou la recherche." : "Les missions créées dans le centre de commande apparaîtront ici."} /></div>
        : <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{visible.map(item => <MissionCard key={item.id} mission={item} onOpen={setSelected} />)}</div>}
    </section>

    {selected && <div className="fixed inset-0 z-40 flex justify-end bg-black/45" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null); }}>
      <aside role="dialog" aria-modal="true" aria-labelledby="mission-detail-title" className="h-full w-full max-w-xl overflow-y-auto border-l border-line bg-surface p-5 shadow-2xl sm:p-7">
        <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wider text-muted">Détail de la mission</span><button type="button" onClick={() => setSelected(null)} aria-label="Fermer le détail" className="rounded-lg border border-line p-2 hover:bg-raised"><lu.LuX className="size-4" /></button></div>
        <div className="mt-6 flex flex-wrap items-center gap-2"><span className={"rounded-full border px-2.5 py-1 text-xs font-semibold " + (statusStyles[selected.status] ?? statusStyles.draft)}>{statusLabels[selected.status] ?? selected.status}</span><span className={"text-xs font-semibold " + (priorityStyles[selected.priority ?? "normal"] ?? "text-muted")}>Priorité {priorityLabels[selected.priority ?? "normal"] ?? selected.priority}</span></div>
        <h2 id="mission-detail-title" className="mt-4 text-2xl font-semibold tracking-tight">{selected.title}</h2>
        <div className="mt-6 space-y-5">
          <section><p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Objectif</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{selected.objective || "Aucun objectif renseigné."}</p></section>
          <section><p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Instructions</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">{selected.instructions || "Aucune instruction complémentaire."}</p></section>
          <div className="grid grid-cols-2 gap-4 rounded-2xl border border-line bg-raised/50 p-4"><div><p className="text-[11px] text-muted">Responsable</p><p className="mt-1 text-sm font-medium">{selected.lead_agent_name || "Non attribué"}</p></div><div><p className="text-[11px] text-muted">Pôle</p><p className="mt-1 text-sm font-medium">{selected.unit_name || "À définir"}</p></div><div><p className="text-[11px] text-muted">Créée le</p><p className="mt-1 text-sm font-medium">{dateLabel(selected.created_at)}</p></div><div><p className="text-[11px] text-muted">Échéance</p><p className="mt-1 text-sm font-medium">{dateLabel(selected.due_at)}</p></div><div><p className="text-[11px] text-muted">Budget défini</p><p className="mt-1 text-sm font-medium">{selected.budget_limit == null ? "Non défini" : selected.budget_limit}</p></div></div>
          {selected.result != null && <section><p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Résultat enregistré</p><pre className="mt-2 overflow-x-auto rounded-xl bg-raised p-3 text-xs">{typeof selected.result === "string" ? selected.result : JSON.stringify(selected.result, null, 2)}</pre></section>}
        </div>
        <a href="#/centre-commande" className="mt-8 inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white">Ouvrir le centre de commande<lu.LuArrowUpRight className="size-4" /></a>
      </aside>
    </div>}
    <p className="px-1 text-xs text-muted">Cette vue affiche les données réellement enregistrées. Le lancement automatique des agents et l’exécution IA ne sont pas activés depuis cet écran.</p>
  </div>;
}

import { useCallback, useEffect, useState } from "react";
import { api } from "../services";
import { Card, Empty, PageHeader } from "../components/ui";

type Row = Record<string, unknown>;
type Overview = {
  period?: string;
  totals?: Row;
  byAgent?: Row[];
  bySkill?: Row[];
  byPhase?: Row[];
  recent?: Row[];
};

const usageApi = api as unknown as { skillUsage: { overview: () => Promise<Overview> } };
const n = (v: unknown) => Number(v ?? 0);
const fmt = (v: unknown) => n(v).toLocaleString("fr-FR");
const label = (v: unknown) => v == null || v === "" ? "Non renseigné" : String(v);
const date = (v: unknown) => v ? new Date(String(v)).toLocaleString("fr-FR") : "—";

function Metric({ title, value, hint }: { title: string; value: string; hint: string }) {
  return <Card><p className="text-sm text-muted">{title}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted">{hint}</p></Card>;
}

function Bars({ rows, nameKey, valueKey, empty }: { rows: Row[]; nameKey: string; valueKey: string; empty: string }) {
  const max = Math.max(1, ...rows.map(r => n(r[valueKey])));
  if (!rows.length) return <Empty title={empty} />;
  return <div className="space-y-4">{rows.map((r,i) => <div key={String(r[nameKey] ?? i)}>
    <div className="mb-1 flex items-center justify-between gap-3 text-sm"><span className="min-w-0 truncate">{label(r[nameKey])}</span><b className="shrink-0 tabular-nums">{fmt(r[valueKey])}</b></div>
    <div className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{width: Math.max(2, n(r[valueKey]) / max * 100) + "%"}} /></div>
  </div>)}</div>;
}

export function SkillUsagePage() {
  const [data,setData] = useState<Overview | null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await usageApi.skillUsage.overview()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Chargement impossible."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const totals = data?.totals ?? {};
  const recent = data?.recent ?? [];
  return <>
    <PageHeader title="Consommation des skills" lead="Suivi mensuel des tokens réellement utilisés par les agents, ventilé par compétence et par phase." />
    <div className="mb-5 flex justify-end"><button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-lg border border-line px-3 py-2 text-sm disabled:opacity-50">{loading ? "Actualisation…" : "Actualiser"}</button></div>
    {loading ? <Card><p role="status" className="text-sm text-muted">Chargement des statistiques…</p></Card>
      : error ? <Card><div role="alert" className="text-sm"><p>{error}</p><button type="button" onClick={() => void refresh()} className="mt-3 underline">Réessayer</button></div></Card>
      : <>
        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric title="Tokens d'entrée" value={fmt(totals.input_tokens)} hint="Depuis le début du mois" />
          <Metric title="Tokens de sortie" value={fmt(totals.output_tokens)} hint="Depuis le début du mois" />
          <Metric title="Total de tokens" value={fmt(totals.total_tokens)} hint="Compteurs remontés par les fournisseurs" />
          <Metric title="Événements sans appel IA" value={fmt((data?.byPhase ?? []).reduce((s,r)=>s+n(r.no_llm_events),0))} hint="Recherche et chargement locaux" />
        </div>
        <div className="mb-5 grid gap-5 xl:grid-cols-2">
          <Card><h2 className="mb-4 font-semibold">Tokens par agent</h2><Bars rows={data?.byAgent ?? []} nameKey="agent_name" valueKey="tokens" empty="Aucune consommation par agent." /></Card>
          <Card><h2 className="mb-4 font-semibold">Skills les plus sollicités</h2><Bars rows={data?.bySkill ?? []} nameKey="skill_id" valueKey="tokens" empty="Aucun skill utilisé." /></Card>
        </div>
        <div className="mb-5 grid gap-5 xl:grid-cols-2">
          <Card><h2 className="mb-4 font-semibold">Répartition par phase</h2>
            {(data?.byPhase ?? []).length ? <div className="space-y-3">{data?.byPhase?.map(r=><div key={String(r.phase)} className="flex items-center justify-between gap-3 border-b border-line pb-3 last:border-0"><div><p className="font-medium capitalize">{label(r.phase)}</p><p className="text-xs text-muted">{fmt(r.events)} événement(s) · {fmt(r.no_llm_events)} sans IA</p></div><b className="tabular-nums">{fmt(r.tokens)} tokens</b></div>)}</div> : <Empty title="Aucune phase enregistrée." />}
          </Card>
          <Card><h2 className="mb-4 font-semibold">Coûts connus</h2>
            <p className="text-sm text-muted">Les montants sont conservés avec leur devise. Ils ne sont pas additionnés entre devises différentes. Le coût reste non renseigné tant qu'un tarif fiable n'est pas disponible.</p>
            <div className="mt-4 space-y-2">{recent.filter(r=>r.cost_amount != null).slice(0,6).map((r,i)=><div key={String(r.id ?? i)} className="flex justify-between gap-3 text-sm"><span className="truncate">{label(r.skill_id)} · {label(r.currency)}</span><b>{label(r.cost_amount)} {label(r.currency)}</b></div>)}</div>
            {!recent.some(r=>r.cost_amount != null) && <p className="mt-3 text-sm text-muted">Aucun coût monétaire fiable enregistré pour le moment.</p>}
          </Card>
        </div>
        <Card>
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Activité récente</h2><span className="text-xs text-muted">100 derniers événements</span></div>
          {recent.length === 0 ? <Empty title="Aucune consommation enregistrée" hint="Les événements apparaîtront lorsque les agents commenceront à rechercher et utiliser des skills." />
            : <div className="overflow-x-auto rounded-xl border border-line"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-raised"><tr>{["Date","Agent","Skill","Phase","Tokens entrée","Tokens sortie","Source"].map(x=><th key={x} className="px-3 py-2 font-medium">{x}</th>)}</tr></thead><tbody>{recent.map((r,i)=><tr key={String(r.id ?? i)} className="border-t border-line"><td className="px-3 py-2">{date(r.occurred_at)}</td><td className="px-3 py-2">{label(r.agent_name)}</td><td className="px-3 py-2">{label(r.skill_id)}</td><td className="px-3 py-2 capitalize">{label(r.phase)}</td><td className="px-3 py-2 tabular-nums">{fmt(r.input_tokens)}</td><td className="px-3 py-2 tabular-nums">{fmt(r.output_tokens)}</td><td className="px-3 py-2">{label(r.token_count_source)}</td></tr>)}</tbody></table></div>}
        </Card>
        <p className="mt-4 text-xs text-muted">Période : mois en cours. Les opérations locales de recherche et de lecture ne génèrent pas de tokens LLM. Les événements marqués « unknown » ne sont pas estimés artificiellement.</p>
      </>}
  </>;
}

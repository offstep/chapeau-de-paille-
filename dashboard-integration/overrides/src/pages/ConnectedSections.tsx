import { useEffect, useMemo, useState } from "react";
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
export function SkillsPage() { return <ConnectedList title="Skills" lead="Compétences disponibles dans le système." load={loadSkills} />; }
export function IntegrationsPage() { return <ConnectedList title="Centre des intégrations" lead="Catalogue, connexions, outils et autorisations des fournisseurs." load={loadIntegrations} />; }
export function ActivityPage() { return <ConnectedList title="Journal d'activité" lead="Événements et traces d'audit du système." load={loadEvents} />; }
export function CompaniesPage() { return <ConnectedList title="Entreprises" lead="Entreprises et organisations partenaires." load={loadCompanies} />; }
export function ReportsPage() { return <ConnectedList title="Rapports" lead="Indicateurs financiers réels issus de Neon." load={loadReports} />; }

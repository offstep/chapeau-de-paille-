import { useEffect, useState } from "react";
import { api } from "../services";
import { Card, Empty, PageHeader } from "../components/ui";

type SectionProps = { title: string; lead: string; load: () => Promise<unknown> };

function ConnectedList({ title, lead, load }: SectionProps) {
  const [data, setData] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    setError("");
    try { setData(await load()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Chargement impossible."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void refresh(); }, [load]);

  return <>
    <PageHeader title={title} lead={lead} />
    <Card>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-semibold">Données du backend</h2>
        <button type="button" onClick={() => void refresh()} className="rounded-lg border border-line px-3 py-2 text-sm">Actualiser</button>
      </div>
      {loading ? <p className="text-sm text-muted">Chargement…</p>
        : error ? <div role="alert" className="rounded-xl border border-bad/30 bg-bad/5 p-4 text-sm"><p>{error}</p><button type="button" onClick={() => void refresh()} className="mt-3 underline">Réessayer</button></div>
        : Array.isArray(data) && data.length === 0 ? <Empty title="Aucune donnée enregistrée" hint="Les éléments apparaîtront ici dès leur création dans le système." />
        : <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-raised p-4 text-xs leading-6">{JSON.stringify(data, null, 2)}</pre>}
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

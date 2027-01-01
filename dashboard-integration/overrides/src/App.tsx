import { useEffect, type ReactElement } from "react";
import { Layout } from "./components/Layout";
import { Empty } from "./components/ui";
import { AuthGate } from "./components/AuthGate";
import { enableTilt } from "./lib/tilt";
import { useRoute } from "./lib/router";
import { useStore } from "./state/store";
import { Overview } from "./pages/Overview";
import { CommandCenterPage } from "./pages/CommandCenter";
import { SkillUsagePage } from "./pages/SkillUsage";
import { Settings } from "./pages/Settings";
import { OrganisationPage, AgentsPage, SkillsPage, ActivityPage, CompaniesPage, ReportsPage } from "./pages/ConnectedSections";
import { DirectMissionsPage } from "./pages/Missions";
import { IntegrationsPage } from "./pages/Integrations";
import { ApiPricingPage } from "./pages/ApiPricing";
import { SocialStudioPage } from "./pages/SocialStudio";
import { api } from "./services";

declare const __APP_ENV__: string;
declare const __API_URL__: string;
declare const __NEON_AUTH_URL__: string;

function Dashboard() {
  const { parts } = useRoute();
  const theme = useStore(s => s.theme);
  useEffect(() => enableTilt(), []);
  useEffect(() => { document.documentElement.classList.toggle("dark", theme === "dark"); }, [theme]);
  const path = parts[0] ?? "";
  const pages: Record<string, () => ReactElement> = { "centre-commande": CommandCenterPage, consommation: SkillUsagePage, organisation: OrganisationPage, agents: AgentsPage, missions: DirectMissionsPage, skills: SkillsPage, integrations: IntegrationsPage, "tarification-api": ApiPricingPage, social: SocialStudioPage, activite: ActivityPage, entreprises: CompaniesPage, rapports: ReportsPage };
  const Page = path === "" ? Overview : path === "parametres" ? Settings : pages[path] ?? null;
  return <Layout>{Page ? <Page /> : <Empty title="Cette section n’est pas encore reliée au backend." hint="Les modules seront activés lorsqu’ils disposeront de routes API réelles." />}</Layout>;
}

function SetupError({ message }: { message: string }) {
  return <main className="grid min-h-dvh place-items-center bg-[#101923] p-5 text-white"><section className="max-w-lg rounded-3xl border border-white/10 bg-white/5 p-8">
    <div className="mb-5 grid size-12 place-items-center rounded-2xl bg-[#e6c37d] font-bold text-[#111b26]">CP</div>
    <h1 className="text-xl font-semibold">Configuration requise</h1><p className="mt-3 text-sm leading-6 text-white/65">{message}</p>
  </section></main>;
}

export function App() {
  if (__APP_ENV__ === "production" && (!__API_URL__ || !__NEON_AUTH_URL__)) {
    return <SetupError message="Le build de production doit recevoir CDP_API_URL et CDP_NEON_AUTH_URL. Le mode démonstration est bloqué pour protéger les données réelles." />;
  }
  if (api.mode === "demo") return <Dashboard />;
  return <AuthGate><Dashboard /></AuthGate>;
}

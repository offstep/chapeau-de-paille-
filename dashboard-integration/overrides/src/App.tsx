import { useEffect } from "react";
import { Layout } from "./components/Layout";
import { Empty } from "./components/ui";
import { AuthGate } from "./components/AuthGate";
import { enableTilt } from "./lib/tilt";
import { useRoute } from "./lib/router";
import { useStore } from "./state/store";
import { Overview } from "./pages/Overview";
import { Settings } from "./pages/Settings";
import { Organisation } from "./pages/Organisation";
import { Agents } from "./pages/Agents";
import { Missions } from "./pages/Missions";
import { Skills } from "./pages/Skills";
import { Integrations } from "./pages/integrations";
import { Activity } from "./pages/Activity";
import { Companies } from "./pages/Companies";
import { Reports } from "./pages/Reports";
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
  const pages: Record<string, () => JSX.Element> = {
    "": Overview,
    organisation: Organisation,
    agents: Agents,
    missions: Missions,
    skills: Skills,
    integrations: Integrations,
    activite: Activity,
    entreprises: Companies,
    rapports: Reports,
    parametres: Settings
  };
  const Page = pages[path];
  return <Layout>{Page ? <Page /> : <Empty title="Page introuvable" hint="Cette adresse ne correspond à aucun écran du centre de commandement." />}</Layout>;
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

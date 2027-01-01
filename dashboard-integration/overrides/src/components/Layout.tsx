import { useState, type ReactNode } from "react";
import * as lu from "react-icons/lu";
import { authClient } from "../auth";
import { go, useRoute } from "../lib/router";
import { api } from "../services";
import { setTheme, useResource, useStore, toast } from "../state/store";
import { ConfirmDialog } from "./ui";

export const NAV = [
  ["", "Vue d'ensemble", lu.LuLayoutDashboard], ["centre-commande", "Centre de commande", lu.LuCommand], ["organisation", "Organisation", lu.LuNetwork], ["agents", "Agents", lu.LuBot],
  ["missions", "Missions", lu.LuTarget], ["skills", "Skills", lu.LuBlocks], ["consommation", "Coût des skills", lu.LuChartNoAxesCombined], ["integrations", "Centre des intégrations", lu.LuPlugZap], ["tarification-api", "Tarification API", lu.LuSlidersHorizontal], ["social", "Social Studio", lu.LuShare2],
  ["activite", "Journal d'activité", lu.LuScrollText], ["entreprises", "Entreprises", lu.LuBuilding2], ["rapports", "Rapports", lu.LuChartColumn],
  ["parametres", "Paramètres", lu.LuSettings]
] as const;

function Search() {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const results = needle ? NAV.map(([path, label]) => ({ label, to: "/" + path }))
    .filter(item => item.label.toLowerCase().includes(needle)).slice(0, 8) : [];
  const open = (to: string) => { setQ(""); go(to); };
  return <div className="relative min-w-0 flex-1 sm:max-w-md">
    <lu.LuSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
    <input value={q} onChange={e => setQ(e.target.value)} aria-label="Recherche globale" placeholder="Rechercher une section…"
      onKeyDown={e => { if (e.key === "Enter" && results[0]) open(results[0].to); if (e.key === "Escape") setQ(""); }}
      className="h-10 w-full rounded-lg border border-line bg-raised pl-9 pr-3 text-[13px]" />
    {needle && <ul className="absolute inset-x-0 top-12 z-30 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
      {results.length === 0 && <li className="p-3 text-muted">Aucun résultat.</li>}
      {results.map(item => <li key={item.to}><button type="button" onClick={() => open(item.to)} className="flex w-full justify-between gap-3 px-3 py-2.5 text-left hover:bg-raised">
        <span className="truncate">{item.label}</span><span className="text-xs text-muted">Page</span></button></li>)}
    </ul>}
  </div>;
}

export function Layout({ children }: { children: ReactNode }) {
  const { parts } = useRoute();
  const current = parts[0] ?? "";
  const theme = useStore(s => s.theme);
  const toasts = useStore(s => s.toasts);
  const system = useResource("system");
  const decisions = useResource("decisions").data ?? [];
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [bell, setBell] = useState(false);
  const alerts = decisions.map(d => ({ text: "Décision attendue : " + d.title, to: "/" }));
  const status = system.error ? ["Backend indisponible", "bg-bad"] : api.mode === "demo" ? ["Démonstration", "bg-warn"] : system.data ? ["Système en ligne", "bg-ok"] : ["Connexion…", "bg-muted"];

  return <div className="flex min-h-dvh">
    {mobile && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMobile(false)} />}
    <aside className={"fixed inset-y-0 left-0 z-40 flex flex-col bg-rail text-white/70 transition-all lg:sticky lg:top-0 lg:h-dvh " + (mobile ? "translate-x-0 " : "-translate-x-full lg:translate-x-0 ") + (collapsed ? "w-64 lg:w-[72px]" : "w-64")}>
      <div className="flex h-16 items-center gap-3 px-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e6c37d] text-sm font-bold text-[#111b26]">CP</span>
        <span className={collapsed ? "leading-tight lg:hidden" : "leading-tight"}><b className="block text-white">Chapeau de Paille</b><span className="text-xs">Centre de commandement</span></span>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        {NAV.map(([path, label, Icon]) => <a key={path} href={"#/" + path} title={label} onClick={() => setMobile(false)} aria-current={current === path ? "page" : undefined}
          className={"flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition " + (current === path ? "bg-white/10 text-white" : "hover:bg-white/5 hover:text-white")}>
          <Icon className={"size-[18px] shrink-0 " + (current === path ? "text-[#e6c37d]" : "")} /><span className={collapsed ? "lg:hidden" : ""}>{label}</span></a>)}
      </nav>
      <button type="button" onClick={() => setCollapsed(!collapsed)} className="hidden items-center gap-3 border-t border-white/10 px-6 py-4 text-[13px] hover:text-white lg:flex">
        {collapsed ? <lu.LuPanelLeftOpen aria-label="Déplier la navigation" /> : <><lu.LuPanelLeftClose />Réduire</>}
      </button>
    </aside>
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-surface/65 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
        <button type="button" aria-label="Ouvrir la navigation" onClick={() => setMobile(true)} className="rounded-lg p-2 lg:hidden"><lu.LuMenu className="size-5" /></button>
        <Search />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-line px-3 py-1.5 text-xs md:flex"><span className={"size-2 rounded-full " + status[1]} />{status[0]}</span>
          <div className="relative">
            <button type="button" aria-label={"Notifications (" + alerts.length + ")"} onClick={() => setBell(!bell)} className="relative rounded-lg p-2 hover:bg-raised">
              <lu.LuBell className="size-5" />{alerts.length > 0 && <span className="absolute right-0.5 top-0.5 grid size-4 place-items-center rounded-full bg-bad text-[10px] font-bold text-white">{alerts.length}</span>}
            </button>
            {bell && <ul className="absolute right-0 top-12 w-72 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
              {alerts.length === 0 && <li className="p-4 text-muted">Aucune notification.</li>}
              {alerts.map(a => <li key={a.text}><button type="button" onClick={() => { setBell(false); go(a.to); }} className="w-full border-b border-line p-3 text-left last:border-0 hover:bg-raised">{a.text}</button></li>)}
            </ul>}
          </div>
          <button type="button" aria-label="Changer de thème" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="rounded-lg p-2 hover:bg-raised">
            {theme === "dark" ? <lu.LuSun className="size-5" /> : <lu.LuMoon className="size-5" />}
          </button>
          <a href="#/parametres" aria-label="Profil" className="flex items-center gap-2 rounded-lg p-1 hover:bg-raised">
            <span className="grid size-8 place-items-center rounded-full bg-accent-soft font-semibold text-accent">{system.data?.user[0] ?? "?"}</span>
            <span className="hidden text-[13px] font-medium xl:block">{system.data?.user ?? "Non identifié"}</span>
          </a>
          {api.mode === "http" && <button type="button" aria-label="Se déconnecter" title="Se déconnecter" onClick={() => void authClient.signOut().catch(e => toast(e instanceof Error ? e.message : "Déconnexion impossible.", "bad"))} className="rounded-lg p-2 hover:bg-raised"><lu.LuLogOut className="size-5" /></button>}
        </div>
      </header>
      {api.mode === "demo" && <p className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-center text-xs text-warn sm:px-6"><b>Données de démonstration.</b> Aucun fournisseur réel n'est connecté.</p>}
      <main key={current} className="rise mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
    <div aria-live="polite" className="fixed bottom-4 right-4 z-50 flex w-[min(24rem,calc(100%-2rem))] flex-col gap-2">
      {toasts.map(t => <p key={t.id} className={"rise rounded-xl border bg-surface px-4 py-3 shadow-lg " + (t.tone === "bad" ? "border-bad/50 text-bad" : "border-ok/40")}>{t.text}</p>)}
    </div>
    <ConfirmDialog />
  </div>;
}

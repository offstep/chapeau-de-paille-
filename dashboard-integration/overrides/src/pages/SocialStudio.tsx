import { useState } from "react";
import * as lu from "react-icons/lu";
import type { IconType } from "react-icons";
import { Card, PageHeader } from "../components/ui";

type Platform = { id: string; name: string; initials: string; tone: string; kind: string; capabilities: string; note: string };
const platforms: Platform[] = [
  { id: "instagram", name: "Instagram", initials: "IG", tone: "bg-fuchsia-500/10 text-fuchsia-600", kind: "Meta Graph API", capabilities: "Reels, publications et statistiques professionnelles", note: "Compte professionnel requis. Application Meta et permissions à valider." },
  { id: "facebook", name: "Facebook", initials: "f", tone: "bg-blue-500/10 text-blue-600", kind: "Meta Graph API", capabilities: "Pages, vidéos, publications et statistiques", note: "Page administrée et permissions Meta App Review nécessaires." },
  { id: "tiktok", name: "TikTok", initials: "♪", tone: "bg-slate-900/10 text-slate-800 dark:text-white", kind: "TikTok for Developers", capabilities: "Publication vidéo et suivi des contenus autorisés", note: "Content Posting API, scopes et audit TikTok requis pour la publication publique." },
  { id: "youtube", name: "YouTube", initials: "▶", tone: "bg-red-500/10 text-red-600", kind: "YouTube Data + Analytics APIs", capabilities: "Mise en ligne vidéo et statistiques de chaîne", note: "Projet Google Cloud, OAuth 2.0 et activation des API nécessaires." },
  { id: "linkedin", name: "LinkedIn", initials: "in", tone: "bg-sky-600/10 text-sky-700", kind: "LinkedIn Community Management", capabilities: "Publications de page et données d'engagement", note: "Accès produit et autorisations LinkedIn soumis à approbation." }
];
const tabs = [
  { id: "overview", label: "Vue d'ensemble", icon: lu.LuLayoutDashboard },
  { id: "accounts", label: "Comptes", icon: lu.LuLink },
  { id: "content", label: "Contenus", icon: lu.LuClapperboard },
  { id: "analytics", label: "Statistiques", icon: lu.LuChartNoAxesCombined },
  { id: "agents", label: "Agents & droits", icon: lu.LuBot }
] as const;
type Tab = typeof tabs[number]["id"];

function Metric({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: IconType }) {
  return <Card><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted">{detail}</p></div><span className="grid size-10 place-items-center rounded-xl bg-raised text-muted"><Icon className="size-5" /></span></div></Card>;
}

function PlatformCard({ platform }: { platform: Platform }) {
  return <Card>
    <div className="flex items-start gap-3">
      <span className={"grid size-11 shrink-0 place-items-center rounded-xl text-lg font-bold " + platform.tone}>{platform.initials}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{platform.name}</h3><span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">Non connecté</span></div>
        <p className="mt-1 text-xs text-muted">{platform.kind}</p>
      </div>
    </div>
    <p className="mt-4 text-sm">{platform.capabilities}</p>
    <p className="mt-2 min-h-10 text-xs leading-5 text-muted">{platform.note}</p>
    <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
      <span className="text-xs text-muted">OAuth à configurer</span>
      <button type="button" disabled title="La connexion sera activée après configuration des applications OAuth et des routes backend." className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-xs font-semibold opacity-55">
        <lu.LuLockKeyhole className="size-3.5" /> Connecter
      </button>
    </div>
  </Card>;
}

function EmptyPanel({ icon: Icon, title, detail }: { icon: IconType; title: string; detail: string }) {
  return <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-line p-6 text-center">
    <div><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-raised text-muted"><Icon className="size-6" /></span><h3 className="mt-4 font-semibold">{title}</h3><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted">{detail}</p></div>
  </div>;
}

export function SocialStudioPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [publishingEnabled, setPublishingEnabled] = useState(false);
  const [approvalRequired, setApprovalRequired] = useState(true);
  const [analyticsRange, setAnalyticsRange] = useState("30");

  return <>
    <PageHeader title="Social Studio" lead="Connecte les réseaux de tes entreprises, orchestre la création de contenu et mesure les résultats depuis Chapeau de Paille." />
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-raised/60 p-4">
      <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent"><lu.LuRadioTower className="size-5" /></span><div><p className="text-sm font-semibold">Centre de pilotage social</p><p className="mt-0.5 text-xs text-muted">5 réseaux sélectionnés · aucune connexion active pour le moment</p></div></div>
      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">Configuration OAuth requise</span>
    </div>
    <nav aria-label="Navigation Social Studio" className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1">
      {tabs.map(item => { const Icon = item.icon; return <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-current={tab === item.id ? "page" : undefined} className={"inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition " + (tab === item.id ? "bg-raised text-strong shadow-sm" : "text-muted hover:bg-raised")}><Icon className="size-4" />{item.label}</button>; })}
    </nav>

    {tab === "overview" && <>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Comptes connectés" value="—" detail="En attente des connexions OAuth" icon={lu.LuUsers} />
        <Metric label="Contenus publiés" value="—" detail="Aucune donnée synchronisée" icon={lu.LuSend} />
        <Metric label="Vues cumulées" value="—" detail="Statistiques non disponibles" icon={lu.LuEye} />
        <Metric label="Interactions" value="—" detail="Statistiques non disponibles" icon={lu.LuHeart} />
      </div>
      <div className="mb-6 flex items-center justify-between gap-3"><div><h2 className="font-semibold">Réseaux à connecter</h2><p className="mt-1 text-sm text-muted">Les connexions réelles seront activées après enregistrement des identifiants OAuth côté serveur.</p></div><button type="button" onClick={() => setTab("accounts")} className="text-xs font-semibold text-accent hover:underline">Gérer les comptes</button></div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{platforms.map(platform => <PlatformCard key={platform.id} platform={platform} />)}</div>
      <div className="mt-6 grid gap-3 xl:grid-cols-2">
        <Card><div className="flex items-center gap-2"><lu.LuWorkflow className="size-5 text-accent"/><h2 className="font-semibold">Pipeline de contenu</h2></div><div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">{["Idées & scripts","Montage vidéo","Validation","Publication"].map((label,index)=><div key={label} className="rounded-xl bg-raised p-3"><span className="text-muted">0{index+1}</span><p className="mt-2 font-semibold">{label}</p></div>)}</div><p className="mt-3 text-xs text-muted">Le skill de montage vidéo alimentera la bibliothèque de contenus. Le montage local n'exige pas de crédits IA par lui-même.</p></Card>
        <Card><div className="flex items-center gap-2"><lu.LuShieldCheck className="size-5 text-accent"/><h2 className="font-semibold">Sécurité de publication</h2></div><p className="mt-3 text-sm text-muted">Par défaut, chaque publication devra être approuvée par toi. Les agents ne pourront agir que sur les comptes et les actions que tu leur autorises.</p><div className="mt-4 flex items-center justify-between gap-3"><span className="text-sm font-medium">Approbation humaine obligatoire</span><span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700">Activée par défaut</span></div></Card>
      </div>
    </>}

    {tab === "accounts" && <><div className="mb-4"><h2 className="font-semibold">Comptes et autorisations</h2><p className="mt-1 text-sm text-muted">Chaque compte sera connecté par OAuth officiel. Aucun mot de passe de réseau social ne sera demandé ni stocké.</p></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{platforms.map(platform => <PlatformCard key={platform.id} platform={platform} />)}</div><Card><h3 className="font-semibold">Prérequis de connexion</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted"><li>Créer et configurer les applications développeur Meta, TikTok, Google et LinkedIn.</li><li>Déclarer les URL de redirection OAuth de Chapeau de Paille.</li><li>Demander les scopes de publication et de lecture des statistiques nécessaires.</li><li>Chiffrer les jetons côté backend et prévoir leur renouvellement et révocation.</li></ul></Card></>}

    {tab === "content" && <><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-semibold">Bibliothèque & calendrier éditorial</h2><p className="mt-1 text-sm text-muted">Les contenus du skill vidéo et les publications sociales seront centralisés ici.</p></div><span className="rounded-full border border-line px-3 py-1.5 text-xs text-muted">Aucun contenu enregistré</span></div><EmptyPanel icon={lu.LuClapperboard} title="La bibliothèque de contenu est prête à être raccordée" detail="Les scripts, rushs, montages, miniatures, sous-titres et légendes seront stockés avec leur statut : brouillon, à valider, planifié, publié ou en erreur."/><div className="mt-4 grid gap-3 md:grid-cols-2"><Card><h3 className="font-semibold">Publication multi-réseaux</h3><p className="mt-2 text-sm text-muted">Un contenu maître pourra recevoir une variante de format, une légende et des paramètres propres à chaque plateforme.</p></Card><Card><h3 className="font-semibold">File de publication</h3><p className="mt-2 text-sm text-muted">Programmation, fuseau horaire, état de publication, identifiant distant et historique des tentatives seront suivis.</p></Card></div></>}

    {tab === "analytics" && <><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Performances des contenus</h2><p className="mt-1 text-sm text-muted">Les métriques seront récupérées depuis les API officielles, selon les droits accordés.</p></div><select value={analyticsRange} onChange={event => setAnalyticsRange(event.target.value)} className="h-10 rounded-lg border border-line bg-surface px-3 text-sm"><option value="7">7 derniers jours</option><option value="30">30 derniers jours</option><option value="90">90 derniers jours</option></select></div><div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Vues" value="—" detail="Données non connectées" icon={lu.LuEye}/><Metric label="Durée moyenne" value="—" detail="Selon plateforme" icon={lu.LuTimer}/><Metric label="Taux d'engagement" value="—" detail="Selon métriques disponibles" icon={lu.LuHeart}/><Metric label="Clics / prospects" value="—" detail="À relier au CRM" icon={lu.LuMousePointerClick}/></div><EmptyPanel icon={lu.LuChartNoAxesCombined} title="Aucune statistique à afficher" detail={"Connecte un compte pour récupérer ses données sur les " + analyticsRange + " derniers jours. Les statistiques non fournies par une plateforme resteront indisponibles, elles ne seront pas estimées."}/></>}

    {tab === "agents" && <><div className="mb-4"><h2 className="font-semibold">Droits des agents</h2><p className="mt-1 text-sm text-muted">Les permissions seront contrôlées côté backend, par agent, compte social et type d'action.</p></div><Card><div className="flex items-start justify-between gap-4"><div><h3 className="font-semibold">Publication autonome</h3><p className="mt-1 max-w-xl text-sm text-muted">Autoriser les agents à publier sans validation humaine. À laisser désactivé au démarrage.</p></div><button type="button" role="switch" aria-checked={publishingEnabled} onClick={() => setPublishingEnabled(value => !value)} className={"relative h-6 w-11 shrink-0 rounded-full transition " + (publishingEnabled ? "bg-accent" : "bg-slate-300")}><span className={"absolute top-1 size-4 rounded-full bg-white transition " + (publishingEnabled ? "left-6" : "left-1")} /></button></div><div className="mt-4 border-t border-line pt-4"><div className="flex items-start justify-between gap-4"><div><h3 className="font-semibold">Approbation avant publication</h3><p className="mt-1 text-sm text-muted">Chaque publication doit être approuvée par un humain.</p></div><button type="button" role="switch" aria-checked={approvalRequired} onClick={() => { setApprovalRequired(value => !value); if (approvalRequired) setPublishingEnabled(false); }} className={"relative h-6 w-11 shrink-0 rounded-full transition " + (approvalRequired ? "bg-accent" : "bg-slate-300")}><span className={"absolute top-1 size-4 rounded-full bg-white transition " + (approvalRequired ? "left-6" : "left-1")} /></button></div></div><p className="mt-4 rounded-xl bg-raised p-3 text-xs text-muted">Prototype d'interface : ces réglages ne sont pas encore enregistrés. Le backend devra appliquer les permissions avant toute action sociale. Les droits de lecture des statistiques seront séparés des droits de publication.</p></Card><div className="mt-4 grid gap-3 md:grid-cols-2"><Card><h3 className="font-semibold">Directeur éditorial</h3><p className="mt-2 text-sm text-muted">Planifie les campagnes, distribue les tâches de création et suit le calendrier.</p><span className="mt-3 inline-flex rounded-full border border-line px-2.5 py-1 text-xs text-muted">Rôle à attribuer</span></Card><Card><h3 className="font-semibold">Analyste social</h3><p className="mt-2 text-sm text-muted">Lit les statistiques, compare les formats et transmet les apprentissages au moteur commercial.</p><span className="mt-3 inline-flex rounded-full border border-line px-2.5 py-1 text-xs text-muted">Lecture seule par défaut</span></Card></div></>}
  </>;
}

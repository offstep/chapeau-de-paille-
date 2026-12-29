import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import * as lu from "react-icons/lu";
import type { IconType } from "react-icons";
import { Card, PageHeader } from "../components/ui";
import { createHttpApi } from "../services/http";

declare const __API_URL__: string;

type Provider = "instagram" | "facebook" | "tiktok" | "youtube" | "linkedin" | "pinterest";
type Platform = { id: Provider; name: string; initials: string; tone: string; kind: string; capabilities: string; note: string; configured: boolean; requestedScopes: string[] };
type Account = { id: string; platform: Provider; provider_account_id: string; display_name: string; username: string | null; scopes: string[]; expires_at: string | null; status: string; metadata: Record<string, unknown> };
const socialApi = createHttpApi(__API_URL__).social;

const platformInfo: Record<Provider, Omit<Platform, "configured" | "requestedScopes">> = {
  instagram: { id: "instagram", name: "Instagram", initials: "IG", tone: "bg-fuchsia-500/10 text-fuchsia-600", kind: "Meta Graph API", capabilities: "Comptes professionnels, publications et statistiques autorisées", note: "Un compte professionnel Instagram relié à une Page Facebook est nécessaire." },
  facebook: { id: "facebook", name: "Facebook", initials: "f", tone: "bg-blue-500/10 text-blue-600", kind: "Meta Graph API", capabilities: "Pages, publications et statistiques autorisées", note: "Tu dois administrer au moins une Page Facebook." },
  tiktok: { id: "tiktok", name: "TikTok", initials: "♪", tone: "bg-slate-900/10 text-slate-800 dark:text-white", kind: "TikTok for Developers", capabilities: "Identité du compte et fonctions autorisées par TikTok", note: "La publication publique dépend de l'approbation de l'application TikTok." },
  youtube: { id: "youtube", name: "YouTube", initials: "▶", tone: "bg-red-500/10 text-red-600", kind: "YouTube Data + Analytics APIs", capabilities: "Chaîne YouTube et données accessibles par OAuth", note: "Le projet Google doit activer les API et scopes nécessaires." },
  linkedin: { id: "linkedin", name: "LinkedIn", initials: "in", tone: "bg-sky-600/10 text-sky-700", kind: "LinkedIn API", capabilities: "Identité et accès autorisés par LinkedIn", note: "Les accès aux Pages et à la publication nécessitent des produits LinkedIn approuvés." },
  pinterest: { id: "pinterest", name: "Pinterest", initials: "P", tone: "bg-rose-500/10 text-rose-600", kind: "Pinterest API v5", capabilities: "Compte, tableaux, Pins et statistiques selon les autorisations accordées", note: "L’application Pinterest doit être enregistrée et approuvée pour les accès demandés." }
};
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

function EmptyPanel({ icon: Icon, title, detail }: { icon: IconType; title: string; detail: string }) {
  return <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-line p-6 text-center"><div><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-raised text-muted"><Icon className="size-6" /></span><h3 className="mt-4 font-semibold">{title}</h3><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted">{detail}</p></div></div>;
}

function PlatformCard({ platform, accounts, busy, onConnect, onDisconnect }: {
  platform: Platform; accounts: Account[]; busy: boolean;
  onConnect: (provider: Provider) => void; onDisconnect: (id: string) => void;
}) {
  const connected = accounts.filter(account => account.status === "connected");
  return <Card>
    <div className="flex items-start gap-3">
      <span className={"grid size-11 shrink-0 place-items-center rounded-xl text-lg font-bold " + platform.tone}>{platform.initials}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{platform.name}</h3><span className={"rounded-full border px-2 py-0.5 text-[10px] font-semibold " + (connected.length ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300")}>{connected.length ? connected.length + " compte(s) connecté(s)" : platform.configured ? "Prêt à connecter" : "Configuration requise"}</span></div>
        <p className="mt-1 text-xs text-muted">{platform.kind}</p>
      </div>
    </div>
    <p className="mt-4 text-sm">{platform.capabilities}</p>
    <p className="mt-2 min-h-10 text-xs leading-5 text-muted">{platform.note}</p>
    {connected.length > 0 && <div className="mt-3 space-y-2">{connected.map(account => <div key={account.id} className="flex items-center justify-between gap-2 rounded-xl bg-raised p-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{account.display_name}</p><p className="truncate text-xs text-muted">{account.username ? "@" + account.username : "ID " + account.provider_account_id}</p></div><button type="button" disabled={busy} onClick={() => onDisconnect(account.id)} className="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold hover:bg-surface disabled:opacity-50">Déconnecter</button></div>)}</div>}
    <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
      <span className="text-xs text-muted">{platform.configured ? "Autorisation OAuth officielle" : "Identifiants serveur manquants"}</span>
      <button type="button" disabled={!platform.configured || busy} onClick={() => onConnect(platform.id)} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-accent px-3 text-xs font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"><lu.LuLink className="size-3.5" />{busy ? "Connexion…" : "Connecter"}</button>
    </div>
  </Card>;
}


function PinterestWorkspace({ accounts }: { accounts: Account[] }) {
  const connected = accounts.filter(account => account.platform === "pinterest" && account.status === "connected");
  const [accountId, setAccountId] = useState("");
  const [boards, setBoards] = useState<Array<{id:string;name:string;description?:string;pin_count?:number}>>([]);
  const [boardId, setBoardId] = useState("");
  const [pins, setPins] = useState<Array<{id:string;title?:string;description?:string;link?:string;media?:Record<string,unknown>}>>([]);
  const [boardName, setBoardName] = useState("");
  const [boardDescription, setBoardDescription] = useState("");
  const [pinTitle, setPinTitle] = useState("");
  const [pinDescription, setPinDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [scheduledPins, setScheduledPins] = useState<Array<{id:string;title:string;board_id:string;scheduled_for:string;status:string;pin_id?:string|null}>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setAccountId(current => connected.some(account => account.id === current) ? current : connected[0]?.id ?? "");
  }, [accounts]);

  const loadBoards = useCallback(async () => {
    if (!accountId) { setBoards([]); setBoardId(""); return; }
    setBusy(true); setError("");
    try {
      const result = await socialApi.pinterestBoards(accountId);
      setBoards(result.items);
      setBoardId(current => result.items.some(board => board.id === current) ? current : result.items[0]?.id ?? "");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de charger les tableaux Pinterest."); }
    finally { setBusy(false); }
  }, [accountId]);

  const loadPins = useCallback(async () => {
    if (!accountId || !boardId) { setPins([]); return; }
    setBusy(true); setError("");
    try { const result = await socialApi.pinterestPins(accountId, boardId); setPins(result.items); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de charger les Pins."); }
    finally { setBusy(false); }
  }, [accountId, boardId]);

  const loadScheduledPins = useCallback(async () => {
    if (!accountId) { setScheduledPins([]); return; }
    try { const result = await socialApi.pinterestScheduledPins(accountId); setScheduledPins(result.items); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de charger les publications programmées."); }
  }, [accountId]);

  useEffect(() => { void loadBoards(); }, [loadBoards]);
  useEffect(() => { void loadPins(); }, [loadPins]);
  useEffect(() => { void loadScheduledPins(); }, [loadScheduledPins]);

  async function createBoard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!accountId || !boardName.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await socialApi.createPinterestBoard(accountId, { name: boardName.trim(), description: boardDescription.trim(), privacy: "PUBLIC" });
      setBoards(current => [result.board, ...current]); setBoardId(result.board.id); setBoardName(""); setBoardDescription("");
      setNotice("Tableau Pinterest créé.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Création du tableau impossible."); }
    finally { setBusy(false); }
  }

  async function createPin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!accountId || !boardId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await socialApi.createPinterestPin(accountId, { board_id: boardId, title: pinTitle.trim(), description: pinDescription.trim(), image_url: imageUrl.trim(), ...(destinationUrl.trim() ? { link: destinationUrl.trim() } : {}) });
      setPins(current => [result.pin, ...current]); setPinTitle(""); setPinDescription(""); setImageUrl(""); setDestinationUrl("");
      setNotice("Pin publié sur Pinterest.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Publication du Pin impossible."); }
    finally { setBusy(false); }
  }

  async function schedulePin() {
    if (!accountId || !boardId || !scheduledFor) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await socialApi.schedulePinterestPin(accountId, {
        board_id: boardId, title: pinTitle.trim(), description: pinDescription.trim(),
        image_url: imageUrl.trim(), ...(destinationUrl.trim() ? { link: destinationUrl.trim() } : {}),
        scheduled_for: new Date(scheduledFor).toISOString()
      });
      setScheduledPins(current => [result.item, ...current]);
      setScheduledFor("");
      setNotice("Pin ajouté au calendrier Pinterest.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Programmation du Pin impossible."); }
    finally { setBusy(false); }
  }

  async function cancelScheduledPin(scheduleId: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      await socialApi.cancelPinterestScheduledPin(accountId, scheduleId);
      setScheduledPins(current => current.map(pin => pin.id === scheduleId ? { ...pin, status: "cancelled" } : pin));
      setNotice("Publication programmée annulée.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Annulation impossible."); }
    finally { setBusy(false); }
  }

  async function deletePin(pinId: string) {
    if (!window.confirm("Supprimer définitivement ce Pin de Pinterest ?")) return;
    setBusy(true); setError(""); setNotice("");
    try { await socialApi.deletePinterestPin(accountId, pinId); setPins(current => current.filter(pin => pin.id !== pinId)); setNotice("Pin supprimé."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Suppression du Pin impossible."); }
    finally { setBusy(false); }
  }

  if (!connected.length) return <EmptyPanel icon={lu.LuLink} title="Connecte d'abord un compte Pinterest" detail="La gestion des tableaux et la publication seront disponibles dès qu'un compte Pinterest sera autorisé." />;

  return <div className="space-y-4">
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid min-w-56 flex-1 gap-1.5 text-xs font-medium text-muted">Compte Pinterest
          <select value={accountId} onChange={event => setAccountId(event.target.value)} className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-strong">{connected.map(account => <option key={account.id} value={account.id}>{account.display_name}{account.username ? " · @" + account.username : ""}</option>)}</select>
        </label>
        <button type="button" onClick={() => { void loadBoards(); void loadPins(); }} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3 text-xs font-semibold disabled:opacity-50"><lu.LuRefreshCw className="size-3.5"/>Actualiser</button>
      </div>
    </Card>
    {error && <div role="alert" className="rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-300">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-300">{notice}</div>}
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <h3 className="font-semibold">Créer un tableau</h3>
        <form onSubmit={createBoard} className="mt-3 space-y-3">
          <label className="grid gap-1 text-xs font-medium text-muted">Nom du tableau<input required maxLength={50} value={boardName} onChange={event => setBoardName(event.target.value)} placeholder="Idées et inspirations" className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-strong"/></label>
          <label className="grid gap-1 text-xs font-medium text-muted">Description<input maxLength={500} value={boardDescription} onChange={event => setBoardDescription(event.target.value)} placeholder="Description facultative" className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-strong"/></label>
          <button disabled={busy || !boardName.trim()} className="min-h-10 rounded-lg bg-accent px-4 text-xs font-semibold text-white disabled:opacity-50">Créer le tableau</button>
        </form>
      </Card>
      <Card>
        <h3 className="font-semibold">Publier un Pin image</h3>
        <form onSubmit={createPin} className="mt-3 space-y-3">
          <label className="grid gap-1 text-xs font-medium text-muted">Tableau<select required value={boardId} onChange={event => setBoardId(event.target.value)} className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-strong"><option value="">Choisir un tableau</option>{boards.map(board => <option key={board.id} value={board.id}>{board.name}</option>)}</select></label>
          <label className="grid gap-1 text-xs font-medium text-muted">Titre<input maxLength={100} value={pinTitle} onChange={event => setPinTitle(event.target.value)} placeholder="Titre du Pin" className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-strong"/></label>
          <label className="grid gap-1 text-xs font-medium text-muted">Description<textarea maxLength={800} rows={3} value={pinDescription} onChange={event => setPinDescription(event.target.value)} placeholder="Décris le contenu…" className="rounded-lg border border-line bg-surface p-3 text-sm text-strong"/></label>
          <label className="grid gap-1 text-xs font-medium text-muted">URL de l'image (HTTPS)<input required type="url" value={imageUrl} onChange={event => setImageUrl(event.target.value)} placeholder="https://exemple.com/image.jpg" className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-strong"/></label>
          <label className="grid gap-1 text-xs font-medium text-muted">Lien de destination (facultatif)<input type="url" value={destinationUrl} onChange={event => setDestinationUrl(event.target.value)} placeholder="https://exemple.com/produit" className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-strong"/></label>
          <button disabled={busy || !boardId || !imageUrl.trim()} className="min-h-10 rounded-lg bg-accent px-4 text-xs font-semibold text-white disabled:opacity-50">Publier maintenant</button>
          <label className="grid gap-1 text-xs font-medium text-muted">Date et heure de publication (heure locale)<input required type="datetime-local" min={new Date(Date.now() + 5 * 60 * 1000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,16)} value={scheduledFor} onChange={event => setScheduledFor(event.target.value)} className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-strong"/></label>
          <button type="button" onClick={() => void schedulePin()} disabled={busy || !boardId || !imageUrl.trim() || !scheduledFor} className="min-h-10 rounded-lg border border-accent px-4 text-xs font-semibold text-accent disabled:opacity-50">Programmer le Pin</button>
        </form>
        <p className="mt-3 text-xs text-muted">Les images doivent être accessibles publiquement en HTTPS. Les publications programmées sont vérifiées toutes les cinq minutes ; un léger décalage est possible.</p>
      </Card>
    </div>
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Pins du tableau</h3><p className="mt-1 text-xs text-muted">{pins.length} Pin(s) chargés</p></div><select value={boardId} onChange={event => setBoardId(event.target.value)} className="h-10 min-w-48 rounded-lg border border-line bg-surface px-3 text-sm text-strong"><option value="">Choisir un tableau</option>{boards.map(board => <option key={board.id} value={board.id}>{board.name}</option>)}</select></div>
      {!boards.length ? <EmptyPanel icon={lu.LuFolder} title="Aucun tableau disponible" detail="Crée ton premier tableau pour organiser tes Pins."/> : !pins.length ? <EmptyPanel icon={lu.LuImage} title="Aucun Pin dans ce tableau" detail="Publie une image pour commencer à alimenter ce tableau."/> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{pins.map(pin => <div key={pin.id} className="rounded-xl border border-line p-3"><p className="font-medium">{pin.title || "Pin sans titre"}</p><p className="mt-1 text-xs text-muted">{pin.description || "Sans description"}</p><div className="mt-3 flex items-center justify-between gap-2"><a href={"https://www.pinterest.com/pin/" + pin.id + "/"} target="_blank" rel="noreferrer" className="text-xs font-semibold text-accent">Voir sur Pinterest</a><button type="button" disabled={busy} onClick={() => void deletePin(pin.id)} className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-red-600 disabled:opacity-50">Supprimer</button></div></div>)}</div>}
    </Card>
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-semibold">Calendrier des publications</h3><p className="mt-1 text-xs text-muted">{scheduledPins.length} publication(s) programmée(s) ou récentes</p></div><button type="button" onClick={() => void loadScheduledPins()} disabled={busy} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold disabled:opacity-50">Actualiser</button></div>
      {!scheduledPins.length ? <EmptyPanel icon={lu.LuCalendarClock} title="Aucune publication programmée" detail="Les Pins planifiés apparaîtront ici avec leur statut."/> : <div className="space-y-2">{scheduledPins.map(pin => <div key={pin.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{pin.title || "Pin sans titre"}</p><p className="mt-1 text-xs text-muted">{new Date(pin.scheduled_for).toLocaleString()} · {({pending:"En attente",publishing:"Publication en cours",published:"Publié",failed:"Échec",cancelled:"Annulé"} as Record<string,string>)[pin.status] || pin.status}</p></div>{pin.status === "pending" && <button type="button" disabled={busy} onClick={() => void cancelScheduledPin(pin.id)} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-red-600 disabled:opacity-50">Annuler</button>}{pin.status === "published" && pin.pin_id && <a href={"https://www.pinterest.com/pin/" + pin.pin_id + "/"} target="_blank" rel="noreferrer" className="text-xs font-semibold text-accent">Voir le Pin</a>}</div>)}</div>}
    </Card>
  </div>;
}

export function SocialStudioPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyProvider, setBusyProvider] = useState<Provider | null>(null);
  const [busyAccount, setBusyAccount] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [analyticsRange, setAnalyticsRange] = useState("30");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [platformResult, accountResult] = await Promise.all([socialApi.platforms(), socialApi.accounts()]);
      const byId = new Map(platformResult.platforms.map(item => [item.id, item]));
      setPlatforms((Object.keys(platformInfo) as Provider[]).map(id => ({ ...platformInfo[id], configured: Boolean(byId.get(id)?.configured), requestedScopes: byId.get(id)?.requestedScopes ?? [] })));
      setAccounts(accountResult.accounts);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de charger les comptes sociaux.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get("social_oauth");
    const provider = params.get("provider");
    if (!outcome) return;
    if (outcome === "success") setNotice("Autorisation " + (provider ?? "sociale") + " réussie. Le compte a été enregistré.");
    else setError("La connexion " + (provider ?? "sociale") + " n'a pas abouti. Vérifie les autorisations et réessaie.");
    params.delete("social_oauth");
    params.delete("provider");
    params.delete("reason");
    const query = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
    void load();
  }, [load]);

  const connectedCount = useMemo(() => accounts.filter(account => account.status === "connected").length, [accounts]);

  async function connect(provider: Provider) {
    setBusyProvider(provider); setError(""); setNotice("");
    try {
      const result = await socialApi.startOAuth(provider);
      if (!result.authorizationUrl || !/^https:\/\//i.test(result.authorizationUrl)) throw new Error("URL d'autorisation invalide retournée par le backend.");
      window.location.assign(result.authorizationUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de démarrer la connexion OAuth.");
      setBusyProvider(null);
    }
  }

  async function disconnect(id: string) {
    if (!window.confirm("Déconnecter ce compte social de Chapeau de Paille ?")) return;
    setBusyAccount(id); setError(""); setNotice("");
    try {
      await socialApi.disconnect(id);
      setNotice("Compte déconnecté de Chapeau de Paille. Le jeton local a été supprimé.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de déconnecter ce compte.");
    } finally {
      setBusyAccount(null);
    }
  }

  const cards = platforms.map(platform => <PlatformCard key={platform.id} platform={platform} accounts={accounts.filter(account => account.platform === platform.id)} busy={busyProvider === platform.id || busyAccount !== null} onConnect={connect} onDisconnect={disconnect} />);

  return <>
    <PageHeader title="Social Studio" lead="Connecte les réseaux de tes entreprises, orchestre la création de contenu et mesure les résultats depuis Chapeau de Paille." />
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-raised/60 p-4">
      <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent"><lu.LuRadioTower className="size-5" /></span><div><p className="text-sm font-semibold">Centre de pilotage social</p><p className="mt-0.5 text-xs text-muted">6 réseaux · {connectedCount} compte(s) connecté(s)</p></div></div>
      <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-xs font-semibold disabled:opacity-50"><lu.LuRefreshCw className={"size-3.5 " + (loading ? "animate-spin" : "")}/>Actualiser</button>
    </div>
    {error && <div role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-sm text-red-700 dark:text-red-300"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Fermer">×</button></div>}
    {notice && <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-300"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Fermer">×</button></div>}
    <nav aria-label="Navigation Social Studio" className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1">
      {tabs.map(item => { const Icon = item.icon; return <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-current={tab === item.id ? "page" : undefined} className={"inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition " + (tab === item.id ? "bg-raised text-strong shadow-sm" : "text-muted hover:bg-raised")}><Icon className="size-4" />{item.label}</button>; })}
    </nav>

    {tab === "overview" && <>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Comptes connectés" value={loading ? "…" : String(connectedCount)} detail="Comptes autorisés et enregistrés" icon={lu.LuUsers} />
        <Metric label="Contenus publiés" value="—" detail="API de publication à intégrer" icon={lu.LuSend} />
        <Metric label="Vues cumulées" value="—" detail="Statistiques à intégrer" icon={lu.LuEye} />
        <Metric label="Interactions" value="—" detail="Statistiques à intégrer" icon={lu.LuHeart} />
      </div>
      <div className="mb-4"><h2 className="font-semibold">Réseaux sociaux</h2><p className="mt-1 text-sm text-muted">Les boutons de connexion utilisent les routes OAuth du backend. Les plateformes non configurées restent désactivées.</p></div>
      {loading && platforms.length === 0 ? <EmptyPanel icon={lu.LuLoaderCircle} title="Chargement des connexions" detail="Récupération de la configuration OAuth et des comptes depuis le backend sécurisé."/> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{cards}</div>}
      <div className="mt-6 grid gap-3 xl:grid-cols-2">
        <Card><div className="flex items-center gap-2"><lu.LuWorkflow className="size-5 text-accent"/><h2 className="font-semibold">Pipeline de contenu</h2></div><div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">{["Idées & scripts","Montage vidéo","Validation","Publication"].map((label,index)=><div key={label} className="rounded-xl bg-raised p-3"><span className="text-muted">0{index+1}</span><p className="mt-2 font-semibold">{label}</p></div>)}</div><p className="mt-3 text-xs text-muted">Le montage vidéo alimentera la bibliothèque. La publication réelle sera ajoutée dans une phase distincte.</p></Card>
        <Card><div className="flex items-center gap-2"><lu.LuShieldCheck className="size-5 text-accent"/><h2 className="font-semibold">Sécurité de publication</h2></div><p className="mt-3 text-sm text-muted">L'autorisation d'un compte ne donne pas automatiquement aux agents le droit de publier. Les droits et validations humaines seront gérés séparément côté serveur.</p><div className="mt-4 flex items-center justify-between gap-3"><span className="text-sm font-medium">Publication autonome</span><span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-700">Désactivée</span></div></Card>
      </div>
    </>}

    {tab === "accounts" && <><div className="mb-4"><h2 className="font-semibold">Comptes et autorisations</h2><p className="mt-1 text-sm text-muted">Les comptes enregistrés sont chargés depuis le backend. Aucun mot de passe de réseau social n'est demandé à Chapeau de Paille.</p></div>{loading ? <EmptyPanel icon={lu.LuLoaderCircle} title="Chargement des comptes" detail="Lecture des comptes liés à ton accès Président."/> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{cards}</div>}<Card><h3 className="font-semibold">À savoir</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted"><li>Chaque connexion ouvre la page officielle du fournisseur.</li><li>Les identifiants OAuth et les jetons restent côté serveur et sont chiffrés.</li><li>Les permissions effectivement accordées sont celles retournées par la plateforme.</li><li>Une déconnexion retire le jeton stocké dans Chapeau de Paille ; elle ne révoque pas nécessairement l'accès dans le compte du fournisseur.</li></ul></Card></>}

    {tab === "content" && <><div className="mb-4"><h2 className="font-semibold">Publication Pinterest</h2><p className="mt-1 text-sm text-muted">Gère les tableaux, publie des Pins image et supprime les contenus depuis le compte connecté.</p></div><PinterestWorkspace accounts={accounts}/></>}

    {tab === "analytics" && <><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Performances des contenus</h2><p className="mt-1 text-sm text-muted">Les statistiques ne sont pas encore synchronisées. Aucune métrique n'est simulée.</p></div><select value={analyticsRange} onChange={event => setAnalyticsRange(event.target.value)} className="h-10 rounded-lg border border-line bg-surface px-3 text-sm"><option value="7">7 derniers jours</option><option value="30">30 derniers jours</option><option value="90">90 derniers jours</option></select></div><div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Vues" value="—" detail="Non synchronisées" icon={lu.LuEye}/><Metric label="Durée moyenne" value="—" detail="Selon plateforme" icon={lu.LuTimer}/><Metric label="Taux d'engagement" value="—" detail="Selon métriques disponibles" icon={lu.LuHeart}/><Metric label="Clics / prospects" value="—" detail="À relier au CRM" icon={lu.LuMousePointerClick}/></div><EmptyPanel icon={lu.LuChartNoAxesCombined} title="Statistiques indisponibles" detail={"La collecte analytique n'est pas encore implémentée pour les " + analyticsRange + " derniers jours. Les données apparaîtront après intégration des API de statistiques."}/></>}

    {tab === "agents" && <><div className="mb-4"><h2 className="font-semibold">Droits des agents</h2><p className="mt-1 text-sm text-muted">La connexion d'un réseau ne donne aucun droit d'action automatique aux agents.</p></div><Card><div className="flex items-center gap-2"><lu.LuShieldCheck className="size-5 text-accent"/><h3 className="font-semibold">Garde-fous actifs dans l'interface</h3></div><ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted"><li>Aucune publication automatique n'est déclenchée par cette interface.</li><li>Aucun réglage local ne prétend modifier les droits serveur.</li><li>La gestion des permissions par agent, compte et action devra être persistée et vérifiée côté backend avant toute publication.</li><li>Une validation humaine restera la règle par défaut.</li></ul><p className="mt-4 rounded-xl bg-raised p-3 text-xs text-muted">Les commandes de publication et les statistiques ne sont pas encore activées. Cette étape concerne uniquement la connexion et la gestion des comptes.</p></Card></>}
  </>;
}

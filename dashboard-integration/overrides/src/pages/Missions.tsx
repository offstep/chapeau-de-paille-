import { useEffect, useState, type FormEvent } from "react";
import { api } from "../services";
import { Card, Empty, PageHeader } from "../components/ui";

type ProviderConnection = {
  connectionId: string; providerId: string; providerName: string; displayName: string;
  models: Array<{ id: string; name: string; pricingConfigured?: boolean }>; modelError?: string;
};
type Conversation = { id: string; title: string; provider_id: string; model: string; created_at: string; updated_at: string };
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; status?: string; error_message?: string; created_at?: string };
type DirectApi = {
  catalog: () => Promise<{ providers: ProviderConnection[]; budgetConfigured: boolean; maxOutputTokens: number }>;
  conversations: () => Promise<Conversation[]>;
  messages: (id: string) => Promise<{ conversation: Conversation; messages: ChatMessage[] }>;
  createConversation: (input: { connectionId: string; model: string; message: string }, key: string) => Promise<Record<string, any>>;
  sendMessage: (id: string, message: string, key: string) => Promise<Record<string, any>>;
};
const direct = (api as unknown as { directAi: DirectApi }).directAi;

export function DirectMissionsPage() {
  const [providers, setProviders] = useState<ProviderConnection[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConnection, setSelectedConnection] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [budgetConfigured, setBudgetConfigured] = useState(false);
  const [pendingRequest, setPendingRequest] = useState<{ message: string; key: string } | null>(null);

  const selectedProvider = providers.find(provider => provider.connectionId === selectedConnection) ?? null;
  const availableModels = selectedProvider?.models ?? [];
  const selectedModelInfo = availableModels.find(model => model.id === selectedModel);
  const activeModelReady = activeConversation
    ? providers.some(provider => provider.providerId === activeConversation.provider_id && provider.models.some(model => model.id === activeConversation.model && model.pricingConfigured))
    : selectedModelInfo?.pricingConfigured === true;

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const [catalog, history] = await Promise.all([direct.catalog(), direct.conversations()]);
      setProviders(catalog.providers);
      setConversations(history);
      setBudgetConfigured(catalog.budgetConfigured);
      const eligible = catalog.providers.find(provider => provider.models.some(model => model.pricingConfigured));
      if (eligible) {
        setSelectedConnection(current => current || eligible.connectionId);
        setSelectedModel(current => current || eligible.models.find(model => model.pricingConfigured)!.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de charger les conversations.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void refresh(); }, []);

  async function openConversation(conversation: Conversation) {
    if (activeConversation?.id !== conversation.id) setPendingRequest(null);
    setError("");
    setBusy(true);
    try {
      const result = await direct.messages(conversation.id);
      setActiveConversation(result.conversation);
      setMessages(result.messages);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d'ouvrir cette conversation.");
    } finally { setBusy(false); }
  }

  function newConversation() {
    setActiveConversation(null);
    setMessages([]);
    setPendingRequest(null);
    setDraft("");
    setError("");
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || busy || !budgetConfigured) return;
    if (!activeConversation && (!selectedConnection || !selectedModel)) return;
    setBusy(true);
    setError("");
    setDraft("");
    const requestStartedAt = Date.now();
    try {
      const key = pendingRequest?.message === message ? pendingRequest.key : crypto.randomUUID();
      setPendingRequest({ message, key });
      const result = activeConversation
        ? await direct.sendMessage(activeConversation.id, message, key)
        : await direct.createConversation({ connectionId: selectedConnection, model: selectedModel, message }, key);
      if (!activeConversation && result.conversation) setActiveConversation(result.conversation as Conversation);
      const userMessage = result.userMessage as ChatMessage | undefined;
      const assistantMessage = result.assistantMessage as ChatMessage | undefined;
      if (userMessage && assistantMessage) setMessages(current => [...current, userMessage, assistantMessage]);
      setPendingRequest(null);
      setConversations(await direct.conversations());
    } catch (cause) {
      // A timed-out browser request may still have completed on the server.
      // Reconcile persisted history before asking the user to retry.
      const history = await direct.conversations().catch(() => null);
      if (history) setConversations(history);
      let candidate = activeConversation;
      if (!candidate && history) {
        const expectedTitle = message.replace(/\\s+/g, " ").slice(0, 100);
        candidate = history.find(item =>
          item.provider_id === selectedProvider?.providerId &&
          item.model === selectedModel &&
          item.title === expectedTitle &&
          Date.parse(item.created_at) >= requestStartedAt - 5_000
        ) ?? null;
      }
      if (candidate) {
        const latest = await direct.messages(candidate.id).catch(() => null);
        const userIndex = latest?.messages.map(item => item.role === "user" && item.content === message).lastIndexOf(true) ?? -1;
        if (latest && userIndex >= 0) {
          setActiveConversation(latest.conversation);
          setMessages(latest.messages);
          const hasAssistantReply = latest.messages.slice(userIndex + 1).some(item => item.role === "assistant");
          if (hasAssistantReply) {
            setPendingRequest(null);
            setDraft("");
            setError("");
          } else {
            setDraft(message);
            setError("Ta demande est enregistrée. La réponse n'est pas encore disponible : tu peux actualiser la conversation avant de réessayer.");
          }
        } else {
          setDraft(message);
          setError(cause instanceof Error ? cause.message : "L'envoi a échoué.");
        }
      } else {
        setDraft(message);
        setError(cause instanceof Error ? cause.message : "L'envoi a échoué.");
      }
    } finally { setBusy(false); }
  }

  return <>
    <PageHeader title="Missions" lead="Échange direct avec le modèle IA choisi. Aucun agent ni pôle n'est mobilisé dans ce mode." />
    <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
      <Card>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-semibold">Conversations</h2>
          <button type="button" onClick={newConversation} className="rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white">+ Nouvelle</button>
        </div>
        {loading ? <p className="text-sm text-muted">Chargement…</p>
          : conversations.length === 0 ? <Empty title="Aucune conversation" hint="Commence une nouvelle discussion avec un modèle." />
          : <div className="grid gap-2">{conversations.map(item =>
            <button key={item.id} type="button" onClick={() => void openConversation(item)}
              className={`rounded-xl border p-3 text-left transition ${activeConversation?.id === item.id ? "border-accent bg-accent/10" : "border-line hover:bg-raised"}`}>
              <span className="block truncate text-sm font-medium">{item.title}</span>
              <span className="mt-1 block truncate text-xs text-muted">{item.provider_id} · {item.model}</span>
              <span className="mt-1 block text-[11px] text-muted">{new Date(item.updated_at).toLocaleString()}</span>
            </button>
          )}</div>}
      </Card>

      <Card>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="font-semibold">{activeConversation?.title ?? "Nouvelle conversation"}</h2>
            <p className="mt-1 text-xs text-muted">Conversation directe · Réponse du fournisseur réel</p>
          </div>
          {activeConversation && <span className="rounded-full border border-line px-3 py-1 text-xs text-muted">{activeConversation.provider_id} / {activeConversation.model}</span>}
        </div>

        {!activeConversation && <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">Fournisseur
            <select value={selectedConnection} onChange={event => {
              const connectionId = event.target.value;
              setSelectedConnection(connectionId);
              setPendingRequest(null);
              const next = providers.find(provider => provider.connectionId === connectionId);
              setSelectedModel(next?.models.find(model => model.pricingConfigured)?.id ?? "");
            }} className="h-11 rounded-xl border border-line bg-transparent px-3 text-sm">
              <option value="">Sélectionner une connexion</option>
              {providers.map(provider => <option key={provider.connectionId} value={provider.connectionId}>{provider.displayName} — {provider.providerName}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Modèle
            <select value={selectedModel} onChange={event => { setSelectedModel(event.target.value); setPendingRequest(null); }} disabled={!availableModels.length}
              className="h-11 rounded-xl border border-line bg-transparent px-3 text-sm disabled:opacity-50">
              {availableModels.map(model => <option key={model.id} value={model.id} disabled={!model.pricingConfigured}>{model.name} · {model.id}{model.pricingConfigured ? "" : " — tarif non configuré"}</option>)}
            </select>
          </label>
          {providers.length === 0 && <p className="text-xs text-muted sm:col-span-2">Aucune connexion fournisseur vérifiée. Connecte puis teste Anthropic dans Intégrations.</p>}
          {selectedProvider?.modelError && <p role="alert" className="text-xs text-bad sm:col-span-2">{selectedProvider.modelError}</p>}
          {selectedProvider && availableModels.length > 0 && !availableModels.some(model => model.pricingConfigured) && <p className="text-xs text-muted sm:col-span-2">Aucun tarif serveur vérifié n'est configuré pour les modèles de cette connexion. Aucun envoi ne sera autorisé.</p>}
        </div>}

        {!budgetConfigured && <div role="alert" className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
          <b>Envoi verrouillé pour protéger le budget.</b>
          <p className="mt-1 text-xs text-muted">Le backend doit recevoir le plafond mensuel et les tarifs vérifiés des modèles avant tout appel facturable.</p>
          <code className="mt-2 block break-all text-[11px]">DIRECT_AI_MONTHLY_BUDGET_MICRO_USD</code>
          <code className="mt-1 block break-all text-[11px]">DIRECT_AI_MODEL_PRICING_JSON</code>
        </div>}

        <div className="mb-4 flex min-h-[300px] max-h-[56vh] flex-col gap-3 overflow-y-auto rounded-2xl border border-line bg-raised/40 p-3 sm:p-4">
          {messages.length === 0 ? <div className="m-auto max-w-md py-10 text-center">
            <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-accent/10 text-xl">✦</div>
            <p className="font-medium">Pose ta première question</p>
            <p className="mt-1 text-sm text-muted">Choisis le fournisseur et le modèle, puis envoie ton message directement.</p>
          </div> : messages.map(message => <div key={message.id} className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-6 ${message.role === "user" ? "ml-auto bg-accent text-white" : "mr-auto border border-line bg-panel"}`}>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider opacity-65">{message.role === "user" ? "Président" : "Modèle IA"}</p>
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
            {message.status === "uncertain" && <p className="mt-2 text-xs text-amber-600">Résultat fournisseur incertain — plafond réservé par sécurité.</p>}
            {message.status === "failed" && <p className="mt-2 text-xs text-bad">{message.error_message ?? "Échec de la requête fournisseur."}</p>}
          </div>)}
          {busy && <p role="status" className="mr-auto rounded-xl border border-line px-3 py-2 text-xs text-muted">Le fournisseur traite la demande…</p>}
        </div>

        {error && <p role="alert" className="mb-3 rounded-xl border border-bad/30 bg-bad/5 p-3 text-sm text-bad">{error}</p>}
        <form onSubmit={send} className="grid gap-3">
          <textarea value={draft} onChange={event => setDraft(event.target.value)} rows={4} maxLength={16000}
            placeholder="Écris ta question à Claude ou à un autre modèle…"
            className="w-full resize-y rounded-2xl border border-line bg-transparent p-4 text-sm outline-none focus:border-accent" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted">{draft.length.toLocaleString()} / 16 000 caractères · Sortie plafonnée à 2 048 tokens</span>
            <button type="submit" disabled={busy || !budgetConfigured || !activeModelReady || !draft.trim() || (!activeConversation && (!selectedConnection || !selectedModel))}
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
              {busy ? "Envoi…" : "Envoyer au modèle"}
            </button>
          </div>
        </form>
      </Card>
    </div>
  </>;
}

import { ApiError, type Api } from "./api";
import { CATALOG } from "./catalog";
import type { Integration } from "../types";

/**
 * Le JWT Neon Auth est demandé à chaque appel et n'est jamais écrit dans le stockage du navigateur.
 * Les clés des fournisseurs et les identifiants de base de données restent côté backend.
 */
let tokenProvider: () => Promise<string | null> = async () => null;

type WorkspaceRecord = { id: string; [key: string]: unknown };
type WorkspaceOverview = {
  agents: WorkspaceRecord[]; missions: WorkspaceRecord[]; projects: WorkspaceRecord[];
  poles: WorkspaceRecord[]; events: WorkspaceRecord[]; generatedAt: string;
};
type WorkspaceApi = {
  overview: () => Promise<WorkspaceOverview>;
  projects: () => Promise<WorkspaceRecord[]>;
  poles: () => Promise<WorkspaceRecord[]>;
  poleParents: () => Promise<WorkspaceRecord[]>;
  poleDetails: (id: string) => Promise<{ pole: WorkspaceRecord; agents: WorkspaceRecord[]; missions: WorkspaceRecord[]; projects: WorkspaceRecord[] }>;
  createProject: (body: Record<string, unknown>) => Promise<WorkspaceRecord>;
  updateProject: (id: string, body: Record<string, unknown>) => Promise<WorkspaceRecord>;
  createPole: (body: Record<string, unknown>) => Promise<WorkspaceRecord>;
  updatePole: (id: string, body: Record<string, unknown>) => Promise<WorkspaceRecord>;
  createMission: (body: Record<string, unknown>) => Promise<WorkspaceRecord>;
  updateMission: (id: string, body: Record<string, unknown>) => Promise<WorkspaceRecord>;
  routeMission: (id: string) => Promise<WorkspaceRecord>;
  archiveMission: (id: string) => Promise<WorkspaceRecord>;
  restoreMission: (id: string) => Promise<WorkspaceRecord>;
  deleteMission: (id: string) => Promise<{ deleted: boolean }>;
  createAgent: (body: Record<string, unknown>) => Promise<WorkspaceRecord>;
  updateAgent: (id: string, body: Record<string, unknown>) => Promise<WorkspaceRecord>;
};
type DirectAiApi = {
  catalog: () => Promise<{ providers: Array<{ connectionId: string; providerId: string; providerName: string; displayName: string; models: Array<{ id: string; name: string; pricingConfigured?: boolean }>; modelError?: string }>; budgetConfigured: boolean; maxOutputTokens: number }>;
  conversations: () => Promise<Array<{ id: string; title: string; provider_id: string; model: string; created_at: string; updated_at: string }>>;
  messages: (id: string) => Promise<{ conversation: Record<string, unknown>; messages: Array<Record<string, unknown>> }>;
  createConversation: (input: { connectionId: string; model: string; message: string }, idempotencyKey: string) => Promise<Record<string, unknown>>;
  sendMessage: (id: string, message: string, idempotencyKey: string) => Promise<Record<string, unknown>>;
};
type SocialProvider = "instagram" | "facebook" | "tiktok" | "youtube" | "linkedin" | "pinterest";
type PinterestBoard = { id: string; name: string; description?: string; privacy?: string; pin_count?: number };
type PinterestPin = { id: string; title?: string; description?: string; link?: string; created_at?: string; media?: Record<string, unknown>; pin_metrics?: Record<string, number> | null };
type PinterestScheduledPin = { id: string; board_id: string; title: string; description: string; image_url: string; link: string | null; scheduled_for: string; status: "pending" | "publishing" | "published" | "failed" | "cancelled"; pin_id?: string | null; error_code?: string | null; attempts: number; created_at: string; published_at?: string | null };
type SocialApi = {
  platforms: () => Promise<{ platforms: Array<{ id: SocialProvider; name: string; configured: boolean; requestedScopes: string[] }> }>;
  accounts: () => Promise<{ accounts: Array<{ id: string; platform: SocialProvider; provider_account_id: string; display_name: string; username: string | null; scopes: string[]; expires_at: string | null; status: string; metadata: Record<string, unknown> }> }>;
  startOAuth: (provider: SocialProvider) => Promise<{ provider: SocialProvider; authorizationUrl: string; expiresInSeconds: number }>;
  disconnect: (accountId: string) => Promise<{ account: { id: string; platform: SocialProvider; status: string } }>;
  pinterestBoards: (accountId: string) => Promise<{ items: PinterestBoard[]; bookmark: string | null }>;
  createPinterestBoard: (accountId: string, input: { name: string; description?: string; privacy?: "PUBLIC" | "SECRET" }) => Promise<{ board: PinterestBoard }>;
  pinterestPins: (accountId: string, boardId: string) => Promise<{ items: PinterestPin[]; bookmark: string | null }>;
  createPinterestPin: (accountId: string, input: { board_id: string; title: string; description?: string; image_url: string; link?: string; alt_text?: string }) => Promise<{ pin: PinterestPin }>;
  deletePinterestPin: (accountId: string, pinId: string) => Promise<{ deleted: boolean; id: string }>;
  pinterestScheduledPins: (accountId: string) => Promise<{ items: PinterestScheduledPin[] }>;
  schedulePinterestPin: (accountId: string, input: { board_id: string; title: string; description: string; image_url: string; link?: string; scheduled_for: string }) => Promise<{ item: PinterestScheduledPin }>;
  cancelPinterestScheduledPin: (accountId: string, scheduleId: string) => Promise<{ item: { id: string; status: string } }>;
};
type ExtendedApi = Api & { skillUsage: { overview: () => Promise<unknown> }; workspace: WorkspaceApi; directAi: DirectAiApi; social: SocialApi };


export function setTokenProvider(provider: typeof tokenProvider) { tokenProvider = provider; }

export function createHttpApi(baseUrl: string, timeoutMs = 15_000): ExtendedApi {
  const directAiRequestTimeoutMs = 135_000;
  async function call<R>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown, extraHeaders: Record<string, string> = {}, requestTimeoutMs = timeoutMs): Promise<R> {
    let token: string | null;
    try {
      token = await tokenProvider();
    } catch {
      throw new ApiError("unauthorized", "Session Neon Auth indisponible. Reconnectez-vous.");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    let res: Response;
    try {
      res = await fetch(baseUrl.replace(/\/$/, "") + path, {
        method,
        headers: {
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(token ? { authorization: "Bearer " + token } : {}),
          ...extraHeaders
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal
      });
    } catch {
      if (controller.signal.aborted) throw new ApiError("server", "Délai dépassé : le backend n'a pas répondu à temps.");
      throw new ApiError("network", "Backend injoignable (réseau ou CORS).");
    } finally {
      clearTimeout(timeout);
    }

    if (res.status === 404) throw new ApiError("not_implemented", "Route pas encore disponible côté backend : " + method + " " + path);
    const data = await res.json().catch(() => null);
    if (res.status === 401) throw new ApiError("unauthorized", "Authentification requise.");
    if (res.status === 403) throw new ApiError("forbidden", data?.error ?? "Action non autorisée.");
    if (!res.ok) throw new ApiError(res.status < 500 ? "invalid" : "server", data?.error ?? "Erreur du serveur.");
    if (data === null) throw new ApiError("server", "Réponse illisible du backend.");
    return data as R;
  }

  const pendingGets = new Map<string, Promise<Record<string, unknown>>>();
  const get = <R>(path: string, key: string): Promise<R> => {
    let pending = pendingGets.get(path);
    if (!pending) {
      pending = call<Record<string, unknown>>("GET", path).finally(() => pendingGets.delete(path));
      pendingGets.set(path, pending);
    }
    return pending.then(data => data[key] as R);
  };
  const post = (path: string, body: unknown = {}) => call<unknown>("POST", path, body).then(() => undefined);
  const put = (path: string, body: unknown) => call<unknown>("PUT", path, body).then(() => undefined);
  const message = (path: string, body: unknown = {}) => call<{ message: string }>("POST", path, body).then(d => d.message);
  const e = encodeURIComponent;

  return {
    mode: "http",
    social: {
      platforms: () => call<{ platforms: Array<{ id: SocialProvider; name: string; configured: boolean; requestedScopes: string[] }> }>("GET", "/api/social/platforms"),
      accounts: () => call<{ accounts: Array<{ id: string; platform: SocialProvider; provider_account_id: string; display_name: string; username: string | null; scopes: string[]; expires_at: string | null; status: string; metadata: Record<string, unknown> }> }>("GET", "/api/social/accounts"),
      startOAuth: provider => call<{ provider: SocialProvider; authorizationUrl: string; expiresInSeconds: number }>("POST", "/api/social/oauth/" + e(provider) + "/start", {}),
      disconnect: accountId => call<{ account: { id: string; platform: SocialProvider; status: string } }>("DELETE", "/api/social/accounts/" + e(accountId)),
      pinterestBoards: accountId => call<{ items: PinterestBoard[]; bookmark: string | null }>("GET", "/api/social/pinterest/accounts/" + e(accountId) + "/boards"),
      createPinterestBoard: (accountId, input) => call<{ board: PinterestBoard }>("POST", "/api/social/pinterest/accounts/" + e(accountId) + "/boards", input),
      pinterestPins: (accountId, boardId) => call<{ items: PinterestPin[]; bookmark: string | null }>("GET", "/api/social/pinterest/accounts/" + e(accountId) + "/boards/" + e(boardId) + "/pins"),
      createPinterestPin: (accountId, input) => call<{ pin: PinterestPin }>("POST", "/api/social/pinterest/accounts/" + e(accountId) + "/pins", input),
      deletePinterestPin: (accountId, pinId) => call<{ deleted: boolean; id: string }>("DELETE", "/api/social/pinterest/accounts/" + e(accountId) + "/pins/" + e(pinId)),
      pinterestScheduledPins: accountId => call<{ items: PinterestScheduledPin[] }>("GET", "/api/social/pinterest/accounts/" + e(accountId) + "/scheduled-pins"),
      schedulePinterestPin: (accountId, input) => call<{ item: PinterestScheduledPin }>("POST", "/api/social/pinterest/accounts/" + e(accountId) + "/scheduled-pins", input),
      cancelPinterestScheduledPin: (accountId, scheduleId) => call<{ item: { id: string; status: string } }>("DELETE", "/api/social/pinterest/accounts/" + e(accountId) + "/scheduled-pins/" + e(scheduleId))
    },
    workspace: {
      overview: () => call<{ overview: any }>("GET", "/api/command-center/overview").then(d => d.overview),
      projects: () => get<any[]>("/api/projects", "projects"),
      poles: () => get<any[]>("/api/poles", "poles"),
      poleParents: () => get<any[]>("/api/pole-parents", "parents"),
      poleDetails: (id: string) => call<{ pole: any; agents: any[]; missions: any[]; projects: any[] }>("GET", "/api/poles/" + e(id)),
      createProject: (body: any) => call<{ project: any }>("POST", "/api/projects", body).then(d => d.project),
      updateProject: (id: string, body: any) => call<{ project: any }>("PUT", "/api/projects/" + e(id), body).then(d => d.project),
      createPole: (body: any) => call<{ pole: any }>("POST", "/api/poles", body).then(d => d.pole),
      updatePole: (id: string, body: any) => call<{ pole: any }>("PUT", "/api/poles/" + e(id), body).then(d => d.pole),
      createMission: (body: any) => call<{ mission: any }>("POST", "/api/missions", body).then(d => d.mission),
      updateMission: (id: string, body: any) => call<{ mission: any }>("PUT", "/api/missions/" + e(id), body).then(d => d.mission),
      routeMission: (id: string) => call<WorkspaceRecord>("POST", "/api/missions/" + e(id) + "/route", {}, {}, directAiRequestTimeoutMs),
      archiveMission: (id: string) => call<{ mission: WorkspaceRecord }>("POST", "/api/missions/" + e(id) + "/archive", {}).then(d => d.mission),
      restoreMission: (id: string) => call<{ mission: WorkspaceRecord }>("POST", "/api/missions/" + e(id) + "/restore", {}).then(d => d.mission),
      deleteMission: (id: string) => call<{ deleted: boolean }>("DELETE", "/api/missions/" + e(id)),
      createAgent: (body: any) => call<{ agent: any }>("POST", "/api/agents", body).then(d => d.agent),
      updateAgent: (id: string, body: any) => call<{ agent: any }>("PUT", "/api/agents/" + e(id), body).then(d => d.agent)
    },
    skillUsage: { overview: () => get("/api/skill-usage/overview", "skillUsage") },
    directAi: {
      catalog: () => call<{ providers: Array<{ connectionId: string; providerId: string; providerName: string; displayName: string; models: Array<{ id: string; name: string; pricingConfigured?: boolean }>; modelError?: string }>; budgetConfigured: boolean; maxOutputTokens: number }>("GET", "/api/direct-ai/catalog"),
      conversations: () => get<Array<{ id: string; title: string; provider_id: string; model: string; created_at: string; updated_at: string }>>("/api/direct-conversations", "conversations"),
      messages: (id: string) => call<{ conversation: Record<string, unknown>; messages: Array<Record<string, unknown>> }>("GET", "/api/direct-conversations/" + e(id) + "/messages"),
      createConversation: (input, idempotencyKey) => call<Record<string, unknown>>("POST", "/api/direct-conversations", input, { "Idempotency-Key": idempotencyKey }, directAiRequestTimeoutMs),
      sendMessage: (id, message, idempotencyKey) => call<Record<string, unknown>>("POST", "/api/direct-conversations/" + e(id) + "/messages", { message }, { "Idempotency-Key": idempotencyKey }, directAiRequestTimeoutMs)
    },
    system: {
      status: async () => {
        await call("GET", "/health");
        const { user } = await call<{ user: { email: string | null; role: string | null } }>("GET", "/api/me");
        return { api: "online", user: user.email ?? "Utilisateur", role: user.role ?? "non attribué" };
      }
    },
    organisation: { roles: () => get("/api/organisation/roles", "roles") },
    agents: { list: () => get("/api/agents", "agents"), save: a => put("/api/agents/" + e(a.id), a) },
    missions: { list: (includeDeleted = false) => get("/api/missions" + (includeDeleted ? "?include_deleted=true" : ""), "missions"), save: m => put("/api/missions/" + e(m.id), m) },
    decisions: {
      list: async () => {
        const rows = await get<{ id: string; title: string; description: string; decision_type: string; status: "pending"; created_at: string }[]>("/api/decisions", "decisions");
        return rows.map(r => ({ id: r.id, title: r.title, description: r.description, type: r.decision_type, status: r.status, createdAt: r.created_at }));
      },
      resolve: (id, outcome, rationale) => post("/api/decisions/" + e(id) + "/" + outcome, { rationale })
    },
    skills: { list: () => get("/api/skills", "skills"), save: s => put("/api/skills/" + e(s.id), s) },
    integrations: {
      catalog: () => get<Integration[]>("/api/integrations/catalog", "integrations").catch(err => {
        if (err instanceof ApiError && err.code === "not_implemented") return CATALOG;
        throw err;
      }),
      connections: () => get("/api/connections", "connections"),
      tools: () => get("/api/tools", "tools"),
      permissions: () => get("/api/permissions", "permissions"),
      grants: () => get("/api/tool-grants", "grants"),
      startOAuth: (providerId, returnUrl) => call("POST", "/api/integrations/" + e(providerId) + "/oauth/start", { returnUrl }),
      oauthStatus: attemptId => call("GET", "/api/oauth/attempts/" + e(attemptId)),
      connectApiKey: (id, input) => post("/api/integrations/" + e(id) + "/api-key", input),
      connectMcp: (id, config) => post("/api/integrations/" + e(id) + "/mcp", config),
      connectCustom: (id, config) => post("/api/integrations/" + e(id) + "/custom", config),
      testDraft: (id, input) => message("/api/integrations/" + e(id) + "/test", input),
      test: id => message("/api/connections/" + e(id) + "/test"),
      refresh: id => message("/api/connections/" + e(id) + "/refresh"),
      configure: (id, input) => put("/api/connections/" + e(id), input),
      revoke: id => post("/api/connections/" + e(id) + "/revoke"),
      disconnect: id => post("/api/connections/" + e(id) + "/disconnect"),
      setPermission: p => put("/api/permissions/" + e(p.agentId) + "/" + e(p.providerId), p),
      setToolEnabled: (id, enabled) => put("/api/tools/" + e(id), { enabled }),
      setGrant: (g, granted) => put("/api/tool-grants/" + e(g.agentId) + "/" + e(g.toolId), { granted })
    },
    events: { list: () => get("/api/events", "events") },
    companies: { list: () => get("/api/companies", "companies") },
    reports: {
      finance: async () => {
        type R = Record<string, string | null>;
        const f = await get<{
          wallet: R[]; operatingExpenses: R[];
          revenue: { totals: R[]; recent: R[] };
          ai: { totals: R[]; byAgent: R[]; byModel: R[]; recent: R[] };
          netProfit: R[];
        }>("/api/finance/overview", "finance");
        const n = (v: string | null | undefined) => Number(v ?? 0);
        return {
          wallet: f.wallet.map(r => ({ id: String(r.wallet_account_id), currency: String(r.currency), label: String(r.label ?? "Compte"), status: String(r.status ?? ""), balance: n(r.balance) })),
          operatingExpenses: f.operatingExpenses.map(r => ({ currency: String(r.currency), expenses: n(r.expenses) })),
          revenue: f.revenue.totals.map(r => ({ currency: String(r.currency), received: n(r.received) })),
          revenueRecent: f.revenue.recent.map(r => ({ id: String(r.id), source: String(r.source), customer: r.customer, description: String(r.description), amount: n(r.amount), currency: String(r.currency), status: String(r.status), at: String(r.received_at ?? r.created_at) })),
          aiCosts: f.ai.totals.map(r => ({ currency: String(r.currency), total: n(r.total_cost), today: n(r.today_cost), month: n(r.month_cost), inputTokens: n(r.input_tokens), outputTokens: n(r.output_tokens) })),
          aiByAgent: f.ai.byAgent.map(r => ({ agentId: String(r.agent_id), currency: String(r.currency), cost: n(r.cost), tokens: n(r.tokens) })),
          aiByModel: f.ai.byModel.map(r => ({ provider: String(r.provider), model: String(r.model), currency: String(r.currency), cost: n(r.cost), tokens: n(r.tokens) })),
          aiRecent: f.ai.recent.map(r => ({ id: String(r.id), provider: String(r.provider), model: String(r.model), agentId: r.agent_id, tokens: n(r.input_tokens) + n(r.output_tokens), cost: n(r.cost_amount), currency: String(r.currency), at: String(r.occurred_at) })),
          netProfit: f.netProfit.map(r => ({ currency: String(r.currency), revenue: n(r.revenue), operatingExpenses: n(r.operating_expenses), aiCosts: n(r.ai_costs), value: n(r.net_profit) }))
        };
      }
    }
  } as ExtendedApi;
}

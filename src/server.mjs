import { createServer } from "node:http";
import { handleCommandCenterRequest } from "./application/command-center-service.mjs";
import { enqueueDueProactiveCycles, claimNextProactiveCycle, heartbeatProactiveCycle, finishProactiveCycle, getAutonomyStatus, setAutonomyControl } from "./application/autonomy-scheduler.mjs";
import { claimNextAssignedWorkItem, heartbeatAssignedWorkItem, finishAssignedWorkItem, delegateAssignedWorkItems } from "./application/work-item-worker.mjs";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { ACTION, ROLE, authorize } from "./domain/policy.mjs";
import { authenticateBearer } from "./http/auth.mjs";
import {
  buildPresidentBriefing,
  resolveDecision,
  submitOpportunity
} from "./application/prime-minister-service.mjs";
import { listPendingDecisions } from "./repositories/decision-repository.mjs";
import { getFinanceOverview, recordAiUsage, createRevenueEntry, confirmRevenueEntry } from "./repositories/finance-repository.mjs";
import { validateWalletRequest } from "./domain/wallet.mjs";
import { normalizeProviderTokenUsage, validateSkillUsage } from "./domain/skill-usage.mjs";
import { getSkillUsageOverview, recordSkillUsage } from "./repositories/skill-usage-repository.mjs";
import { registerBuiltInIntegrationAdapters } from "./integrations/provider-adapters.mjs";
import {
  createWalletRequest,
  executeWalletRequest,
  getWalletOverview,
  reviewWalletRequest
} from "./repositories/wallet-repository.mjs";

const MAX_BODY_BYTES = 1024 * 1024;

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  if (!request.headers["content-type"]?.toLowerCase().includes("application/json")) {
    throw Object.assign(new Error("Content-Type application/json requis."), { statusCode: 415 });
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw Object.assign(new Error("Corps de requête trop volumineux."), { statusCode: 413 });
    }
    chunks.push(chunk);
  }

  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Un objet JSON est requis.");
    }
    return parsed;
  } catch {
    throw Object.assign(new Error("Objet JSON invalide."), { statusCode: 400 });
  }
}

function requirePermission(actor, action) {
  if (actor.status && actor.status !== "active") throw Object.assign(new Error("Ce compte n'est pas actif."), { statusCode: 403 });
  const result = authorize({ role: actor.role, action });
  if (!result.allowed) throw Object.assign(new Error(result.reason), { statusCode: 403 });
}

function validateAiUsage(body) {
  const amount = typeof body.costAmount === "number" ? String(body.costAmount) : body.costAmount;
  if (typeof body.provider !== "string" || body.provider.trim().length < 1 || body.provider.length > 100) throw Object.assign(new Error("Fournisseur IA invalide."), { statusCode: 400 });
  if (typeof body.model !== "string" || body.model.trim().length < 1 || body.model.length > 160) throw Object.assign(new Error("Modèle IA invalide."), { statusCode: 400 });
  if (!Number.isSafeInteger(body.inputTokens) || body.inputTokens < 0 || !Number.isSafeInteger(body.outputTokens) || body.outputTokens < 0) throw Object.assign(new Error("Les tokens doivent être des entiers positifs ou nuls."), { statusCode: 400 });
  if (typeof amount !== "string" || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/.test(amount)) throw Object.assign(new Error("Coût IA invalide."), { statusCode: 400 });
  const currency = String(body.currency ?? "").toUpperCase();
  if (!["EUR", "USD", "XOF"].includes(currency)) throw Object.assign(new Error("Devise non prise en charge."), { statusCode: 400 });
  if (typeof body.requestReference !== "string" || body.requestReference.trim().length < 4 || body.requestReference.length > 200) throw Object.assign(new Error("Une référence unique de consommation est obligatoire."), { statusCode: 400 });
  return { provider: body.provider.trim(), model: body.model.trim(), agentId: body.agentId ?? null, missionId: body.missionId ?? null, inputTokens: body.inputTokens, outputTokens: body.outputTokens, costAmount: amount, currency, requestReference: body.requestReference.trim(), metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {} };
}

function validateRevenue(body) {
  const amount = typeof body.amount === "number" ? String(body.amount) : body.amount;
  if (typeof body.source !== "string" || body.source.trim().length < 1 || body.source.length > 120) throw Object.assign(new Error("Source de revenu invalide."), { statusCode: 400 });
  if (typeof body.description !== "string" || body.description.trim().length < 8 || body.description.length > 1000) throw Object.assign(new Error("Une description de 8 à 1 000 caractères est obligatoire."), { statusCode: 400 });
  if (typeof amount !== "string" || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) throw Object.assign(new Error("Montant de revenu invalide."), { statusCode: 400 });
  const currency = String(body.currency ?? "").toUpperCase();
  if (!["EUR", "USD", "XOF"].includes(currency)) throw Object.assign(new Error("Devise non prise en charge."), { statusCode: 400 });
  return { source: body.source.trim(), customer: typeof body.customer === "string" ? body.customer.trim().slice(0, 200) : null, missionId: typeof body.missionId === "string" ? body.missionId.trim().slice(0, 120) : null, description: body.description.trim(), amount, currency, metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {} };
}

registerBuiltInIntegrationAdapters();

export function createAppServer({ env = process.env, logger = console } = {}) {
  return createServer(async (request, response) => {
    try {
      const origin = request.headers.origin;
      const allowedOrigins = new Set([
        "https://chapeau-de-paille-city.vercel.app",
        "https://chapeau-de-paille-city-4wybvwrk1-offstep-5231.vercel.app",
        "https://chapeau-de-paille-city-977wmmbco-offstep-5231.vercel.app",
        "https://offstep.github.io",
        "https://chapeau-de-paille-dashboard.vercel.app"
      ]);
      if (origin && allowedOrigins.has(origin)) {
        response.setHeader("access-control-allow-origin", origin);
        response.setHeader("vary", "Origin");
        response.setHeader("access-control-allow-headers", "Authorization, Content-Type");
        response.setHeader("access-control-allow-methods", "GET, POST, PUT, OPTIONS");
      }
      if (request.method === "OPTIONS") {
        response.writeHead(204);
        return response.end();
      }
      const url = new URL(request.url, "http://localhost");

      if (request.method === "GET" && url.pathname === "/health") {
        return sendJson(response, 200, { ok: true, service: "chapeau-de-paille" });
      }

      const workerRoute = url.pathname === "/internal/autonomy/tick" ||
        url.pathname === "/internal/autonomy/claim" ||
        /^\/internal\/autonomy\/runs\/[0-9a-f-]{36}\/(heartbeat|finish)$/i.test(url.pathname) ||
        url.pathname === "/internal/work-items/claim" ||
        /^\/internal\/work-items\/[0-9a-f-]{36}\/(heartbeat|finish)$/i.test(url.pathname);
      if (workerRoute) {
        const expected = typeof env.AUTONOMY_WORKER_SECRET === "string" ? env.AUTONOMY_WORKER_SECRET : "";
        const supplied = typeof request.headers["x-autonomy-worker-secret"] === "string" ? request.headers["x-autonomy-worker-secret"] : "";
        if (!expected || expected.length < 32) {
          return sendJson(response, 503, { error: "Worker autonome non configuré." });
        }
        const expectedBytes = Buffer.from(expected);
        const suppliedBytes = Buffer.from(supplied);
        if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
          return sendJson(response, 401, { error: "Authentification du worker invalide." });
        }
        if (request.method !== "POST") return sendJson(response, 405, { error: "Méthode non autorisée." });
        if (url.pathname === "/internal/autonomy/tick") {
          const result = await enqueueDueProactiveCycles({ limit: 10 });
          return sendJson(response, 200, result);
        }
        if (url.pathname === "/internal/autonomy/claim") {
          const body = await readJsonBody(request);
          const result = await claimNextProactiveCycle({ workerId: body.workerId, leaseSeconds: body.leaseSeconds });
          return sendJson(response, 200, result);
        }
        if (url.pathname === "/internal/work-items/claim") {
          const body = await readJsonBody(request);
          const result = await claimNextAssignedWorkItem({ agentId: body.agentId, workerId: body.workerId, leaseSeconds: body.leaseSeconds });
          return sendJson(response, 200, result);
        }
        const delegationMatch = url.pathname.match(/^\/internal\/work-items\/([0-9a-f-]{36})\/delegate$/i);
        if (delegationMatch) {
          const body = await readJsonBody(request);
          const result = await delegateAssignedWorkItems({ workItemId: delegationMatch[1], agentId: body.agentId, workerId: body.workerId, delegations: body.delegations });
          return sendJson(response, result.delegated ? 200 : 409, result);
        }
        const workItemMatch = url.pathname.match(/^\/internal\/work-items\/([0-9a-f-]{36})\/(heartbeat|finish)$/i);
        if (workItemMatch?.[2] === "heartbeat") {
          const body = await readJsonBody(request);
          const result = await heartbeatAssignedWorkItem({ workItemId: workItemMatch[1], agentId: body.agentId, workerId: body.workerId, leaseSeconds: body.leaseSeconds });
          return sendJson(response, 200, result);
        }
        if (workItemMatch?.[2] === "finish") {
          const body = await readJsonBody(request);
          const result = await finishAssignedWorkItem({ workItemId: workItemMatch[1], agentId: body.agentId, workerId: body.workerId, result: body.result, error: body.error });
          return sendJson(response, result.finished ? 200 : 409, result);
        }
        const match = url.pathname.match(/^\/internal\/autonomy\/runs\/([0-9a-f-]{36})\/(heartbeat|finish)$/i);
        if (match?.[2] === "heartbeat") {
          const body = await readJsonBody(request);
          const result = await heartbeatProactiveCycle({ runId: match[1], workerId: body.workerId, leaseSeconds: body.leaseSeconds });
          return sendJson(response, 200, result);
        }
        if (match?.[2] === "finish") {
          const body = await readJsonBody(request);
          const result = await finishProactiveCycle({ runId: match[1], workerId: body.workerId, result: body.result, error: body.error });
          return sendJson(response, result.finished ? 200 : 409, result);
        }
      }

      let actor;
      try {
        actor = await authenticateBearer(request.headers.authorization, env);
      } catch (error) {
        return sendJson(response, 503, { error: "Authentification serveur non configurée." });
      }

      if (!actor) return sendJson(response, 401, { error: "Authentification requise." });

      if (request.method === "GET" && url.pathname === "/api/autonomy/status") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        return sendJson(response, 200, await getAutonomyStatus());
      }
      if (request.method === "POST" && url.pathname === "/api/autonomy/control") {
        requirePermission(actor, ACTION.STOP_OPERATION);
        const body = await readJsonBody(request);
        if (body.globally_paused !== undefined && typeof body.globally_paused !== "boolean") {
          throw Object.assign(new Error("globally_paused doit être booléen."), { statusCode: 400 });
        }
        if (body.emergency_stopped !== undefined && typeof body.emergency_stopped !== "boolean") {
          throw Object.assign(new Error("emergency_stopped doit être booléen."), { statusCode: 400 });
        }
        const control = await setAutonomyControl({
          globallyPaused: body.globally_paused,
          emergencyStopped: body.emergency_stopped,
          actorId: actor.actorId
        });
        return sendJson(response, 200, { control });
      }


      const commandCenterResponse = await handleCommandCenterRequest({ method: request.method, pathname: url.pathname, actor, readBody: () => readJsonBody(request) });
      if (commandCenterResponse) return sendJson(response, commandCenterResponse.status, commandCenterResponse.payload);

      if (request.method === "GET" && url.pathname === "/api/me") {
        return sendJson(response, 200, { user: { id: actor.actorId, email: actor.email ?? null, role: actor.role, status: actor.status ?? "active" } });
      }

      if (request.method === "GET" && url.pathname === "/api/users") {
        requirePermission(actor, ACTION.MANAGE_USERS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const users = await sql.unsafe('SELECT u.id, u.name, u.email, u."emailVerified" AS email_verified, r.role, COALESCE(r.status, \'unassigned\') AS status FROM neon_auth."user" u LEFT JOIN app_user_roles r ON r.auth_user_id=u.id ORDER BY u."createdAt" DESC');
        return sendJson(response, 200, { users });
      }

      const roleAssignmentPath = url.pathname.split("/");
      const roleAssignmentId = roleAssignmentPath.length === 5 && roleAssignmentPath[1] === "api" && roleAssignmentPath[2] === "users" && /^[0-9a-f-]{36}$/i.test(roleAssignmentPath[3]) && roleAssignmentPath[4] === "role" ? roleAssignmentPath[3] : null;
      if (request.method === "PUT" && roleAssignmentId) {
        requirePermission(actor, ACTION.MANAGE_USERS);
        if (roleAssignmentId === actor.actorId) throw Object.assign(new Error("Le Président ne peut pas modifier son propre rôle ici."), { statusCode: 403 });
        const body = await readJsonBody(request);
        if (!Object.values(ROLE).includes(body.role) || body.role === ROLE.PRESIDENT || body.role === ROLE.ADMIN) throw Object.assign(new Error("Rôle invalide ou réservé à une attribution technique contrôlée."), { statusCode: 400 });
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const target = await sql.unsafe('SELECT id, email FROM neon_auth."user" WHERE id=$1 LIMIT 1', [roleAssignmentId]);
        if (!target[0]) throw Object.assign(new Error("Compte Neon Auth introuvable."), { statusCode: 404 });
        const rows = await sql.unsafe("INSERT INTO app_user_roles (auth_user_id,email,role,status,assigned_by) VALUES ($1,$2,$3,'active',$4) ON CONFLICT (auth_user_id) DO UPDATE SET email=EXCLUDED.email, role=EXCLUDED.role, status='active', assigned_by=EXCLUDED.assigned_by, updated_at=now() RETURNING auth_user_id,email,role,status", [target[0].id,target[0].email,body.role,actor.actorId]);
        return sendJson(response, 200, { user: rows[0] });
      }

      if (request.method === "GET" && url.pathname === "/api/organisation/roles") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const [roles, units] = await Promise.all([
          sql.unsafe("SELECT role, status, COUNT(*)::int AS member_count FROM app_user_roles GROUP BY role, status ORDER BY role"),
          sql.unsafe("SELECT id, name, unit_type, parent_id, status, metadata, created_at, updated_at FROM organizational_units ORDER BY unit_type, name")
        ]);
        return sendJson(response, 200, { roles, units });
      }

      if (request.method === "GET" && url.pathname === "/api/agents") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const agents = await sql.unsafe("SELECT a.id, a.name, a.role, a.unit_id, a.status, a.capabilities, a.permissions, a.created_at, a.updated_at, u.name AS unit_name FROM agents a LEFT JOIN organizational_units u ON u.id=a.unit_id ORDER BY a.created_at DESC");
        return sendJson(response, 200, { agents });
      }

      if (request.method === "GET" && url.pathname === "/api/missions") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const missions = await sql.unsafe("SELECT m.id, m.title, m.objective, m.instructions, m.status, m.priority, m.unit_id, m.lead_agent_id, m.opportunity_id, m.decision_id, m.budget_limit, m.due_at, m.result, m.created_at, m.updated_at, u.name AS unit_name, a.name AS lead_agent_name FROM missions m LEFT JOIN organizational_units u ON u.id=m.unit_id LEFT JOIN agents a ON a.id=m.lead_agent_id ORDER BY CASE m.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END, m.created_at DESC");
        return sendJson(response, 200, { missions });
      }

      if (request.method === "GET" && url.pathname === "/api/events") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const events = await sql.unsafe("SELECT id, actor_type, actor_id, action, entity_type, entity_id, before_state, after_state, metadata, occurred_at FROM audit_events ORDER BY occurred_at DESC LIMIT 200");
        return sendJson(response, 200, { events });
      }

      if (request.method === "GET" && url.pathname === "/api/reports") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const reports = await sql.unsafe("SELECT id, report_type, title, period_start, period_end, executive_summary, metrics, risks, recommendations, author_agent_id, created_at FROM reports ORDER BY created_at DESC LIMIT 100");
        return sendJson(response, 200, { reports });
      }

      if (request.method === "GET" && url.pathname === "/api/skills") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const skills = await sql.unsafe("SELECT id, name, description, category, proficiency_level, status, metadata, created_at, updated_at FROM skills ORDER BY category, name");
        return sendJson(response, 200, { skills });
      }

      const skillPath = url.pathname.split("/");
      const skillId = skillPath.length === 4 && skillPath[1] === "api" && skillPath[2] === "skills" && /^[0-9a-f-]{36}$/i.test(skillPath[3]) ? skillPath[3] : null;
      if (request.method === "PUT" && skillId) {
        requirePermission(actor, ACTION.MANAGE_CATALOG);
        const body = await readJsonBody(request);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (name.length < 2 || name.length > 120) throw Object.assign(new Error("Le nom de la compétence doit contenir entre 2 et 120 caractères."), { statusCode: 400 });
        const description = typeof body.description === "string" ? body.description.trim().slice(0, 2000) : "";
        const category = typeof body.category === "string" ? body.category.trim().slice(0, 80) : "general";
        const proficiency = ["beginner","intermediate","advanced","expert"].includes(body.proficiency_level) ? body.proficiency_level : "intermediate";
        const status = ["draft","active","archived"].includes(body.status) ? body.status : "active";
        const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {};
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const saved = await sql.begin(async tx => {
          const rows = await tx.unsafe("INSERT INTO skills (id,name,description,category,proficiency_level,status,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, category=EXCLUDED.category, proficiency_level=EXCLUDED.proficiency_level, status=EXCLUDED.status, metadata=EXCLUDED.metadata, updated_at=now() RETURNING *", [skillId,name,description,category,proficiency,status,JSON.stringify(metadata)]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'skill.saved','skill',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,rows[0].id,JSON.stringify({name,status,category})]);
          return rows[0];
        });
        return sendJson(response, 200, { skill: saved });
      }

      if (request.method === "POST" && url.pathname === "/api/companies") {
        requirePermission(actor, ACTION.MANAGE_CATALOG);
        const body = await readJsonBody(request);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (name.length < 2 || name.length > 180) throw Object.assign(new Error("Le nom de l'entreprise doit contenir entre 2 et 180 caractères."), { statusCode: 400 });
        const status = ["prospect","active","paused","closed"].includes(body.status) ? body.status : "prospect";
        const industry = typeof body.industry === "string" ? body.industry.trim().slice(0,120) : null;
        const website = typeof body.website === "string" ? body.website.trim().slice(0,500) : null;
        const contactName = typeof body.contact_name === "string" ? body.contact_name.trim().slice(0,180) : null;
        const contactEmail = typeof body.contact_email === "string" ? body.contact_email.trim().slice(0,254) : null;
        const notes = typeof body.notes === "string" ? body.notes.trim().slice(0,5000) : "";
        const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {};
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const saved = await sql.begin(async tx => {
          const rows = await tx.unsafe("INSERT INTO companies (name,industry,website,status,contact_name,contact_email,notes,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING *", [name,industry,website,status,contactName,contactEmail,notes,JSON.stringify(metadata)]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'company.created','company',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,rows[0].id,JSON.stringify({name,status})]);
          return rows[0];
        });
        return sendJson(response, 201, { company: saved });
      }

      const companyPath = url.pathname.split("/");
      const companyId = companyPath.length === 4 && companyPath[1] === "api" && companyPath[2] === "companies" && /^[0-9a-f-]{36}$/i.test(companyPath[3]) ? companyPath[3] : null;
      if (request.method === "PUT" && companyId) {
        requirePermission(actor, ACTION.MANAGE_CATALOG);
        const body = await readJsonBody(request);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (name.length < 2 || name.length > 180) throw Object.assign(new Error("Le nom de l'entreprise doit contenir entre 2 et 180 caractères."), { statusCode: 400 });
        const status = ["prospect","active","paused","closed"].includes(body.status) ? body.status : "prospect";
        const industry = typeof body.industry === "string" ? body.industry.trim().slice(0,120) : null;
        const website = typeof body.website === "string" ? body.website.trim().slice(0,500) : null;
        const contactName = typeof body.contact_name === "string" ? body.contact_name.trim().slice(0,180) : null;
        const contactEmail = typeof body.contact_email === "string" ? body.contact_email.trim().slice(0,254) : null;
        const notes = typeof body.notes === "string" ? body.notes.trim().slice(0,5000) : "";
        const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {};
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const saved = await sql.begin(async tx => {
          const rows = await tx.unsafe("UPDATE companies SET name=$2,industry=$3,website=$4,status=$5,contact_name=$6,contact_email=$7,notes=$8,metadata=$9::jsonb,updated_at=now() WHERE id=$1 RETURNING *", [companyId,name,industry,website,status,contactName,contactEmail,notes,JSON.stringify(metadata)]);
          if (!rows[0]) throw Object.assign(new Error("Entreprise introuvable."), { statusCode: 404 });
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'company.updated','company',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,companyId,JSON.stringify({name,status})]);
          return rows[0];
        });
        return sendJson(response, 200, { company: saved });
      }

      if (request.method === "GET" && url.pathname === "/api/companies") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const companies = await sql.unsafe("SELECT id, name, industry, website, status, contact_name, contact_email, notes, metadata, created_at, updated_at FROM companies ORDER BY name");
        return sendJson(response, 200, { companies });
      }

      if (request.method === "POST" && url.pathname === "/api/integrations/catalog") {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
        const name = typeof body.name === "string" ? body.name.trim().slice(0,160) : "";
        const category = typeof body.category === "string" ? body.category.trim().slice(0,80) : "other";
        const authType = ["api_key","oauth","mcp","manual"].includes(body.auth_type) ? body.auth_type : null;
        const description = typeof body.description === "string" ? body.description.trim().slice(0,1000) : "";
        if (!/^[a-z0-9][a-z0-9._-]{1,100}$/.test(id)) throw Object.assign(new Error("Identifiant invalide : utilisez 2 à 101 caractères alphanumériques, points, tirets ou underscores."), { statusCode: 400 });
        if (name.length < 2 || !authType) throw Object.assign(new Error("Nom et type d'authentification valides obligatoires."), { statusCode: 400 });
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const created = await tx.unsafe("INSERT INTO integration_providers (id,name,category,auth_type,description,status) VALUES ($1,$2,$3,$4,$5,'available') ON CONFLICT (id) DO NOTHING RETURNING id,name,category,auth_type,description,status", [id,name,category,authType,description]);
          if (!created[0]) throw Object.assign(new Error("Cet identifiant fournisseur existe déjà."), { statusCode: 409 });
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.provider.created','integration_provider',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,id,JSON.stringify({name,category,auth_type:authType})]);
          return created[0];
        });
        return sendJson(response, 201, { integration: rows });
      }

      if (request.method === "GET" && url.pathname === "/api/integrations/catalog") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const integrations = await sql.unsafe("SELECT id, name, category, auth_type, status, description, metadata FROM integration_providers ORDER BY category, name");
        return sendJson(response, 200, { integrations });
      }

      if (request.method === "GET" && url.pathname === "/api/connections") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const connections = await sql.unsafe("SELECT c.id, c.provider_id, p.name AS provider_name, c.display_name, c.auth_type, c.status, c.scopes, c.metadata, c.last_tested_at, c.created_at, c.updated_at FROM integration_connections c JOIN integration_providers p ON p.id=c.provider_id ORDER BY c.created_at DESC");
        return sendJson(response, 200, { connections });
      }

      if (request.method === "GET" && url.pathname === "/api/tools") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const tools = await sql.unsafe("SELECT t.id, t.provider_id, p.name AS provider_name, t.tool_key, t.name, t.description, t.enabled, t.input_schema, t.created_at, t.updated_at FROM integration_tools t JOIN integration_providers p ON p.id=t.provider_id ORDER BY p.name, t.name");
        return sendJson(response, 200, { tools });
      }

      if (request.method === "GET" && url.pathname === "/api/permissions") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const permissions = await sql.unsafe("SELECT id, agent_id, provider_id, allowed, scopes, metadata, created_at, updated_at FROM integration_permissions ORDER BY created_at DESC");
        return sendJson(response, 200, { permissions });
      }

      if (request.method === "GET" && url.pathname === "/api/tool-grants") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const grants = await sql.unsafe("SELECT g.id, g.agent_id, g.tool_id, t.tool_key, t.name AS tool_name, g.granted, g.metadata, g.created_at, g.updated_at FROM integration_grants g JOIN integration_tools t ON t.id=g.tool_id ORDER BY g.created_at DESC");
        return sendJson(response, 200, { grants });
      }

      // Integration administration: API keys are accepted only by the dedicated encrypted-vault route.
      const toolPath = url.pathname.split("/");
      const toolId = toolPath.length === 4 && toolPath[1] === "api" && toolPath[2] === "tools" && /^[0-9a-f-]{36}$/i.test(toolPath[3]) ? toolPath[3] : null;
      if (request.method === "PUT" && toolId) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        if (typeof body.enabled !== "boolean") throw Object.assign(new Error("Le champ enabled doit être booléen."), { statusCode: 400 });
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const result = await tx.unsafe("UPDATE integration_tools SET enabled=$2,updated_at=now() WHERE id=$1 RETURNING id,provider_id,tool_key,enabled", [toolId,body.enabled]);
          if (!result[0]) throw Object.assign(new Error("Outil introuvable."), { statusCode: 404 });
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.tool.updated','integration_tool',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,toolId,JSON.stringify({enabled:body.enabled})]);
          return result[0];
        });
        return sendJson(response, 200, { tool: rows[0] });
      }

      const permissionPath = url.pathname.split("/");
      const permissionAgent = permissionPath.length === 5 && permissionPath[1] === "api" && permissionPath[2] === "permissions" && /^[0-9a-f-]{36}$/i.test(permissionPath[3]) ? permissionPath[3] : null;
      const permissionProvider = permissionAgent ? permissionPath[4] : null;
      if (request.method === "PUT" && permissionAgent && permissionProvider) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        if (typeof body.allowed !== "boolean") throw Object.assign(new Error("Le champ allowed doit être booléen."), { statusCode: 400 });
        const scopes = Array.isArray(body.scopes) ? body.scopes.filter(x => typeof x === "string").slice(0,100) : [];
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const result = await tx.unsafe("INSERT INTO integration_permissions (agent_id,provider_id,allowed,scopes) VALUES ($1,$2,$3,$4) ON CONFLICT (agent_id,provider_id) DO UPDATE SET allowed=EXCLUDED.allowed,scopes=EXCLUDED.scopes,updated_at=now() RETURNING id,agent_id,provider_id,allowed,scopes", [permissionAgent,permissionProvider,body.allowed,scopes]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.permission.updated','integration_permission',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,result[0].id,JSON.stringify({agent_id:permissionAgent,provider_id:permissionProvider,allowed:body.allowed,scopes})]);
          return result[0];
        });
        return sendJson(response, 200, { permission: rows[0] });
      }

      const grantPath = url.pathname.split("/");
      const grantAgent = grantPath.length === 5 && grantPath[1] === "api" && grantPath[2] === "tool-grants" && /^[0-9a-f-]{36}$/i.test(grantPath[3]) ? grantPath[3] : null;
      const grantTool = grantAgent ? grantPath[4] : null;
      if (request.method === "PUT" && grantAgent && grantTool) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        if (typeof body.granted !== "boolean") throw Object.assign(new Error("Le champ granted doit être booléen."), { statusCode: 400 });
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const result = await tx.unsafe("INSERT INTO integration_grants (agent_id,tool_id,granted) VALUES ($1,$2,$3) ON CONFLICT (agent_id,tool_id) DO UPDATE SET granted=EXCLUDED.granted,updated_at=now() RETURNING id,agent_id,tool_id,granted", [grantAgent,grantTool,body.granted]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.grant.updated','integration_grant',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,result[0].id,JSON.stringify({agent_id:grantAgent,tool_id:grantTool,granted:body.granted})]);
          return result[0];
        });
        return sendJson(response, 200, { grant: rows[0] });
      }

      const connectionPath = url.pathname.split("/");
      const connectionId = connectionPath.length >= 4 && connectionPath[1] === "api" && connectionPath[2] === "connections" && /^[0-9a-f-]{36}$/i.test(connectionPath[3]) ? connectionPath[3] : null;
      if (connectionId && request.method === "PUT" && connectionPath.length === 4) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        const displayName = typeof body.display_name === "string" ? body.display_name.trim().slice(0,180) : "";
        if (displayName.length < 2) throw Object.assign(new Error("Un nom d'affichage valide est obligatoire."), { statusCode: 400 });
        const scopes = Array.isArray(body.scopes) ? body.scopes.filter(x => typeof x === "string").slice(0,100) : [];
        const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {};
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.unsafe("UPDATE integration_connections SET display_name=$2,scopes=$3,metadata=$4::jsonb,updated_at=now() WHERE id=$1 RETURNING id,provider_id,display_name,status,scopes,metadata", [connectionId,displayName,scopes,JSON.stringify(metadata)]);
        if (!rows[0]) throw Object.assign(new Error("Connexion introuvable."), { statusCode: 404 });
        return sendJson(response, 200, { connection: rows[0] });
      }
      if (connectionId && request.method === "POST" && connectionPath.length === 5 && ["disconnect","revoke"].includes(connectionPath[4])) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const nextStatus = connectionPath[4] === "revoke" ? "revoked" : "disconnected";
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const result = await tx.unsafe("UPDATE integration_connections SET status=$2,secret_ref=NULL,updated_at=now() WHERE id=$1 RETURNING id,provider_id,status", [connectionId,nextStatus]);
          if (!result[0]) throw Object.assign(new Error("Connexion introuvable."), { statusCode: 404 });
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,$3,'integration_connection',$4,$5::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,"integration.connection."+nextStatus,connectionId,JSON.stringify({status:nextStatus})]);
          return result[0];
        });
        return sendJson(response, 200, { connection: rows[0], message: nextStatus === "revoked" ? "Accès révoqué." : "Connexion désactivée." });
      }
      if (connectionId && request.method === "POST" && connectionPath.length === 5 && ["test","refresh"].includes(connectionPath[4])) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.unsafe("SELECT c.id,c.status,c.provider_id,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c LEFT JOIN integration_secret_vault v ON v.id=c.secret_ref WHERE c.id=$1 LIMIT 1", [connectionId]);
        if (!rows[0]) throw Object.assign(new Error("Connexion introuvable."), { statusCode: 404 });
        const { getIntegrationAdapter } = await import("./integrations/adapter-registry.mjs");
        const adapter = getIntegrationAdapter(rows[0].provider_id);
        if (!adapter) return sendJson(response, 501, { error: "Aucun adaptateur compatible n'est enregistré pour ce fournisseur. La connexion reste en attente et aucun faux test n'est effectué.", connection_id: connectionId, adapter_required: true });
        if (connectionPath[4] === "refresh" && typeof adapter.refresh !== "function") {
          return sendJson(response, 501, { error: "Cet adaptateur ne prend pas en charge l'actualisation.", connection_id: connectionId, adapter_required: true });
        }
        if (!rows[0].secret_ref || !rows[0].ciphertext) throw Object.assign(new Error("Aucun secret chiffré n'est associé à cette connexion."), { statusCode: 409 });
        const { decryptSecret } = await import("./integrations/secret-vault.mjs");
        const secret = decryptSecret(rows[0], env);
        const connection = { id: rows[0].id, providerId: rows[0].provider_id, status: rows[0].status };
        const outcome = connectionPath[4] === "refresh"
          ? await adapter.refresh({ connection, secret, env })
          : await adapter.test({ connection, secret, env });
        if (!outcome || typeof outcome.ok !== "boolean") throw Object.assign(new Error("Réponse invalide de l'adaptateur fournisseur."), { statusCode: 502 });
        const status = outcome.ok ? "connected" : "error";
        await sql.unsafe("UPDATE integration_connections SET status=$2,last_tested_at=now(),updated_at=now() WHERE id=$1", [connectionId,status]);
        return sendJson(response, 200, { connection_id: connectionId, status, message: typeof outcome.message === "string" ? outcome.message.slice(0,500) : (outcome.ok ? "Connexion vérifiée." : "Échec de vérification.") });
      }

      const apiKeyConnect = url.pathname.match(/^\/api\/integrations\/([^/]+)\/api-key$/);
      if (request.method === "POST" && apiKeyConnect) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const providerId = decodeURIComponent(apiKeyConnect[1]);
        const body = await readJsonBody(request);
        const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
        const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0,180) : "";
        if (apiKey.length < 8 || apiKey.length > 8192) throw Object.assign(new Error("La clé API doit contenir entre 8 et 8 192 caractères."), { statusCode: 400 });
        if (displayName.length < 2) throw Object.assign(new Error("Un nom d'affichage valide est obligatoire."), { statusCode: 400 });
        const { encryptSecret } = await import("./integrations/secret-vault.mjs");
        const encrypted = encryptSecret({ apiKey }, env);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const result = await sql.begin(async tx => {
          const providers = await tx.unsafe("SELECT id,name,auth_type,status FROM integration_providers WHERE id=$1 LIMIT 1", [providerId]);
          if (!providers[0]) throw Object.assign(new Error("Fournisseur introuvable dans le catalogue."), { statusCode: 404 });
          if (providers[0].auth_type !== "api_key") throw Object.assign(new Error("Ce fournisseur n'accepte pas une connexion par clé API."), { statusCode: 400 });
          if (providers[0].status === "disabled") throw Object.assign(new Error("Ce fournisseur est désactivé."), { statusCode: 409 });
          const vaultRows = await tx.unsafe("INSERT INTO integration_secret_vault (ciphertext,iv,auth_tag,key_version,created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id", [encrypted.ciphertext,encrypted.iv,encrypted.authTag,encrypted.keyVersion,actor.actorId]);
          const secretRef = vaultRows[0].id;
          const connections = await tx.unsafe("INSERT INTO integration_connections (provider_id,display_name,auth_type,status,secret_ref,metadata) VALUES ($1,$2,'api_key','pending',$3,$4::jsonb) RETURNING id,provider_id,display_name,auth_type,status,created_at", [providerId,displayName,secretRef,JSON.stringify({ credentialStored: true, verification: "pending_adapter" })]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.connection.credential_stored','integration_connection',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,connections[0].id,JSON.stringify({provider_id:providerId,auth_type:"api_key",status:"pending"})]);
          return connections[0];
        });
        return sendJson(response, 201, { connection: result, message: "Clé chiffrée et enregistrée. Lancez le test de connexion avant d’accorder cet outil à un agent." });
      }

      const integrationAction = url.pathname.match(/^\/api\/integrations\/([^/]+)\/(oauth\/start|api-key|mcp|custom|test)$/);
      if (integrationAction && request.method === "POST") {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        return sendJson(response, 501, { error: "Le coffre-fort de secrets et l'adaptateur de ce fournisseur ne sont pas encore configurés. Aucun identifiant ni secret n'a été enregistré.", adapter_required: true });
      }

      const executeToolPath = url.pathname.match(/^\/api\/agents\/([0-9a-f-]{36})\/tools\/([0-9a-f-]{36})\/execute$/i);
      if (request.method === "POST" && executeToolPath) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const agentId = executeToolPath[1];
        const toolId = executeToolPath[2];
        const body = await readJsonBody(request);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.unsafe(
          "SELECT a.id AS agent_id,a.status AS agent_status,t.id AS tool_id,t.provider_id,t.tool_key,t.enabled,ip.allowed AS provider_allowed,ip.scopes AS provider_scopes,g.granted,c.id AS connection_id,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM agents a JOIN integration_permissions ip ON ip.agent_id=a.id AND ip.allowed=true JOIN integration_tools t ON t.id=$2 AND t.provider_id=ip.provider_id JOIN integration_grants g ON g.agent_id=a.id AND g.tool_id=t.id AND g.granted=true JOIN integration_connections c ON c.provider_id=t.provider_id AND c.status='connected' LEFT JOIN integration_secret_vault v ON v.id=c.secret_ref WHERE a.id=$1 AND a.status='active' AND t.enabled=true ORDER BY c.updated_at DESC LIMIT 1",
          [agentId,toolId]
        );
        if (!rows[0]) throw Object.assign(new Error("Agent inactif, outil désactivé ou autorisation/connexion manquante."), { statusCode: 403 });
        const row = rows[0];
        if (Array.isArray(row.provider_scopes) && row.provider_scopes.length && !row.provider_scopes.includes(row.tool_key) && !row.provider_scopes.includes("*")) {
          throw Object.assign(new Error("La portée accordée à cet agent ne couvre pas cet outil."), { statusCode: 403 });
        }
        if (!row.secret_ref || !row.ciphertext) throw Object.assign(new Error("Aucun secret actif n'est associé à la connexion."), { statusCode: 409 });
        const { validateIntegrationToolInput } = await import("./integrations/tool-runtime.mjs");
        const input = validateIntegrationToolInput(row.provider_id,row.tool_key,body.input);
        const { getIntegrationAdapter } = await import("./integrations/adapter-registry.mjs");
        const adapter = getIntegrationAdapter(row.provider_id);
        if (typeof adapter?.execute !== "function") throw Object.assign(new Error("Aucun exécuteur n'est enregistré pour ce fournisseur."), { statusCode: 501 });
        const { decryptSecret } = await import("./integrations/secret-vault.mjs");
        const secret = decryptSecret(row,env);
        const outcome = await adapter.execute({ toolKey:row.tool_key,input,secret,connection:{id:row.connection_id,providerId:row.provider_id},agent:{id:row.agent_id} });
        if (outcome?.ok === true && row.tool_key === "generate_text" && body.skillContext && typeof body.skillContext === "object" && !Array.isArray(body.skillContext)) {
          const tokenUsage = normalizeProviderTokenUsage(row.provider_id, outcome.usage);
          const skillUsage = validateSkillUsage({
            agentId: row.agent_id,
            missionId: body.skillContext.missionId,
            skillId: body.skillContext.skillId,
            skillVersion: body.skillContext.skillVersion,
            phase: body.skillContext.phase ?? "execution",
            provider: row.provider_id,
            model: body.input?.model,
            ...tokenUsage,
            requestReference: `skill-provider-${randomUUID()}`,
            metadata: { source: "integration_tool", toolId: row.tool_id, tokenUsageReported: tokenUsage.tokenCountSource === "provider" }
          });
          await recordSkillUsage({ usage: skillUsage });
        }
        await sql.unsafe(
          "INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state,metadata) VALUES ($1,$2,'integration.tool.executed','integration_tool',$3,$4::jsonb,$5::jsonb)",
          [actor.role === "president" ? "president" : "agent",actor.actorId,row.tool_id,JSON.stringify({agent_id:row.agent_id,provider_id:row.provider_id,tool_key:row.tool_key,ok:outcome.ok===true}),JSON.stringify({connection_id:row.connection_id})]
        );
        if (!outcome || outcome.ok !== true) return sendJson(response, 502, { error: typeof outcome?.message === "string" ? outcome.message : "Échec de l'appel fournisseur." });
        return sendJson(response, 200, { provider:row.provider_id,tool:row.tool_key,agent_id:row.agent_id,result:outcome.output ?? null,usage:outcome.usage ?? null });
      }

      if (request.method === "POST" && url.pathname === "/api/skill-usage") {
        requirePermission(actor, ACTION.RECORD_AI_USAGE);
        const usage = validateSkillUsage(await readJsonBody(request));
        const event = await recordSkillUsage({ usage });
        return sendJson(response, 201, { usage: event });
      }

      if (request.method === "GET" && url.pathname === "/api/skill-usage/overview") {
        requirePermission(actor, ACTION.VIEW_WALLET);
        const overview = await getSkillUsageOverview();
        return sendJson(response, 200, { skillUsage: overview });
      }

      if (request.method === "GET" && url.pathname === "/api/finance/overview") {
        requirePermission(actor, ACTION.VIEW_WALLET);
        const overview = await getFinanceOverview();
        return sendJson(response, 200, { finance: overview });
      }

      if (request.method === "POST" && url.pathname === "/api/ai-usage") {
        requirePermission(actor, ACTION.RECORD_AI_USAGE);
        const usage = validateAiUsage(await readJsonBody(request));
        const event = await recordAiUsage({ actorId: actor.actorId, usage });
        return sendJson(response, 201, { usage: event });
      }

      if (request.method === "POST" && url.pathname === "/api/revenues") {
        requirePermission(actor, ACTION.RECORD_REVENUE);
        if (!actor.actorId) throw Object.assign(new Error("Identité de l'auteur obligatoire."), { statusCode: 403 });
        const revenue = validateRevenue(await readJsonBody(request));
        const entry = await createRevenueEntry({ actorId: actor.actorId, revenue });
        return sendJson(response, 201, { revenue: entry });
      }

      const revenuePath = url.pathname.split("/");
      const revenueConfirmId = revenuePath.length === 5 && revenuePath[1] === "api" && revenuePath[2] === "revenues" && /^[0-9a-f-]+$/i.test(revenuePath[3]) && revenuePath[4] === "confirm" ? revenuePath[3] : null;
      if (request.method === "POST" && revenueConfirmId) {
        requirePermission(actor, ACTION.CONFIRM_REVENUE);
        if (!actor.actorId) throw Object.assign(new Error("Identité du Président non configurée."), { statusCode: 403 });
        const body = await readJsonBody(request);
        if (typeof body.externalReference !== "string" || body.externalReference.trim().length < 4 || body.externalReference.length > 200) throw Object.assign(new Error("La référence du paiement réellement reçu est obligatoire."), { statusCode: 400 });
        const entry = await confirmRevenueEntry({ entryId: revenueConfirmId, presidentId: actor.actorId, externalReference: body.externalReference.trim() });
        return sendJson(response, 200, { revenue: entry });
      }

      if (request.method === "GET" && url.pathname === "/api/wallet") {
        requirePermission(actor, ACTION.VIEW_WALLET);
        const overview = await getWalletOverview();
        return sendJson(response, 200, { wallet: overview });
      }

      if (request.method === "POST" && url.pathname === "/api/wallet/requests") {
        requirePermission(actor, ACTION.SUBMIT_WALLET_REQUEST);
        const body = await readJsonBody(request);
        let validatedRequest;
        try {
          validatedRequest = validateWalletRequest(body);
        } catch (error) {
          error.statusCode = 400;
          throw error;
        }
        const fundingRequest = await createWalletRequest({
          actorId: actor.actorId,
          request: validatedRequest
        });
        return sendJson(response, 201, { request: fundingRequest });
      }

      const walletReviewMatch = url.pathname.match(/^\/api\/wallet\/requests\/([0-9a-f-]+)\/(approve|reject)$/i);
      if (request.method === "POST" && walletReviewMatch) {
        requirePermission(actor, ACTION.REVIEW_WALLET_REQUEST);
        const body = await readJsonBody(request);
        const fundingRequest = await reviewWalletRequest({
          requestId: walletReviewMatch[1],
          presidentId: actor.actorId,
          outcome: walletReviewMatch[2] === "approve" ? "approved" : "rejected",
          note: body.note
        });
        return sendJson(response, 200, { request: fundingRequest });
      }

      const walletExecuteMatch = url.pathname.match(/^\/api\/wallet\/requests\/([0-9a-f-]+)\/execute$/i);
      if (request.method === "POST" && walletExecuteMatch) {
        requirePermission(actor, ACTION.EXECUTE_WALLET_REQUEST);
        const body = await readJsonBody(request);
        const result = await executeWalletRequest({
          requestId: walletExecuteMatch[1],
          presidentId: actor.actorId,
          externalReference: body.externalReference
        });
        return sendJson(response, 200, result);
      }

      if (request.method === "GET" && url.pathname === "/api/decisions") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const decisions = await listPendingDecisions();
        return sendJson(response, 200, { decisions });
      }

      if (request.method === "POST" && url.pathname === "/api/opportunities") {
        requirePermission(actor, ACTION.SUBMIT_DECISION_PROPOSAL);
        const body = await readJsonBody(request);
        const proposal = await submitOpportunity({
          actorRole: actor.role,
          actorId: actor.role === "president" ? null : actor.actorId,
          opportunity: body
        });
        return sendJson(response, 201, { proposal });
      }

      if (request.method === "POST" && url.pathname === "/api/briefings/daily") {
        requirePermission(actor, ACTION.GENERATE_DAILY_BRIEFING);
        const report = await buildPresidentBriefing({
          actorRole: actor.role,
          authorAgentId: actor.role === "premier_ministre" ? actor.actorId : null
        });
        return sendJson(response, 201, { report });
      }

      const decisionMatch = url.pathname.match(/^\/api\/decisions\/([0-9a-f-]+)\/(approve|reject)$/i);
      if (request.method === "POST" && decisionMatch) {
        requirePermission(actor, ACTION.DECIDE_PROPOSAL);
        const result = await resolveDecision({
          actorRole: actor.role,
          presidentId: actor.actorId,
          decisionId: decisionMatch[1],
          outcome: decisionMatch[2] === "approve" ? "approved" : "rejected",
          rationale: (await readJsonBody(request)).rationale
        });
        return sendJson(response, 200, { decision: result });
      }

      return sendJson(response, 404, { error: "Route introuvable." });
    } catch (error) {
      const status = error.statusCode ?? (error instanceof SyntaxError ? 400 : 500);
      if (status >= 500) logger.error?.("Chapeau de Paille API error:", error);
      return sendJson(response, status, {
        error: status >= 500 ? "Erreur interne du serveur." : error.message
      });
    }
  });
}

// Vercel Node.js Function entrypoint: adapt the existing Node request handler.
export default function vercelHandler(request, response) {
  return createAppServer().emit("request", request, response);
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? "0.0.0.0";
  createAppServer().listen(port, host, () => {
    console.log(`Chapeau de Paille API disponible sur ${host}:${port}`);
  });
}

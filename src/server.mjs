import { createServer } from "node:http";
import { ACTION, authorize } from "./domain/policy.mjs";
import { authenticateBearer } from "./http/auth.mjs";
import {
  buildPresidentBriefing,
  resolveDecision,
  submitOpportunity
} from "./application/prime-minister-service.mjs";
import { listPendingDecisions } from "./repositories/decision-repository.mjs";
import { validateWalletRequest } from "./domain/wallet.mjs";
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
  const result = authorize({ role: actor.role, action });
  if (!result.allowed) {
    throw Object.assign(new Error(result.reason), { statusCode: 403 });
  }
}

export function createAppServer({ env = process.env, logger = console } = {}) {
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");

      if (request.method === "GET" && url.pathname === "/health") {
        return sendJson(response, 200, { ok: true, service: "chapeau-de-paille" });
      }

      let actor;
      try {
        actor = authenticateBearer(request.headers.authorization, env);
      } catch (error) {
        return sendJson(response, 503, { error: "Authentification serveur non configurée." });
      }

      if (!actor) return sendJson(response, 401, { error: "Authentification requise." });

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

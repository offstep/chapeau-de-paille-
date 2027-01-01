import {
  getApinexPaidModelAuthorization,
  setApinexPaidModelAuthorization
} from "../application/apinex-model-authorization-service.mjs";

/**
 * Isolated HTTP route handler for later registration in server.mjs.
 * Returns null when the path/method is not owned by this module.
 */
export async function handleApinexPaidModelAuthorizationRequest({
  method,
  pathname,
  actor,
  database,
  readBody
} = {}) {
  if (pathname !== "/api/admin/apinex-paid-model-authorization") return null;

  if (method === "GET") {
    const authorization = await getApinexPaidModelAuthorization({ database, actor });
    return { status: 200, payload: authorization };
  }

  if (method === "PUT") {
    if (typeof readBody !== "function") throw new TypeError("readBody callback is required.");
    const body = await readBody();
    const authorization = await setApinexPaidModelAuthorization({
      database,
      actor,
      enabled: body?.enabled
    });
    return { status: 200, payload: authorization };
  }

  return { status: 405, payload: { error: "Méthode non autorisée." } };
}

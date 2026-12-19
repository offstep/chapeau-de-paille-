import { getConnector, isSensitiveConnectorAction } from "./catalog.mjs";
const MAX_ARGUMENT_BYTES = 32 * 1024;
const SECRET_KEY = /(password|passwd|token|secret|private.?key|api.?key|authorization|credential)/i;
const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);
function reject(reason, status = "denied") { return Object.freeze({ allowed:false, status, reason, execution:"NOT_EXECUTED", authorityGranted:false }); }
function validateJson(value, depth=0) {
  if (depth>12) throw new TypeError("Profondeur d'arguments dépassée.");
  if (value===null || typeof value==="string" || typeof value==="boolean") return;
  if (typeof value==="number" && Number.isFinite(value)) return;
  if (Array.isArray(value)) { for (const item of value) validateJson(item,depth+1); return; }
  if (typeof value!=="object" || Object.getPrototypeOf(value)!==Object.prototype) throw new TypeError("Arguments JSON simples requis.");
  for (const [key,item] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key)) throw new TypeError("Clé d'argument interdite.");
    if (SECRET_KEY.test(key)) throw new TypeError("Les secrets doivent rester dans le coffre serveur.");
    validateJson(item,depth+1);
  }
}
export function evaluateToolRequest({actor,connectorId,operation,arguments:toolArguments={},approval=null}={}) {
  if (!actor || typeof actor.id!=="string" || !actor.id.trim()) return reject("Identité d'acteur absente.");
  if (typeof connectorId!=="string" || typeof operation!=="string") return reject("Connecteur et opération obligatoires.");
  const connector=getConnector(connectorId);
  if (!connector) return reject("Connecteur inconnu : refus par défaut.");
  if (!connector.capabilities.includes(operation) && !connector.sensitiveActions.includes(operation)) return reject("Opération hors liste blanche.");
  if (!["available","configured"].includes(connector.status)) return reject("Connecteur non activé ou non configuré.");
  let serialized;
  try { validateJson(toolArguments); serialized=JSON.stringify(toolArguments); } catch(error) { return reject(error.message); }
  if (Buffer.byteLength(serialized,"utf8")>MAX_ARGUMENT_BYTES) return reject("Arguments trop volumineux.");
  const grants=Array.isArray(actor.toolGrants)?actor.toolGrants:[];
  if (!grants.some(g=>g?.connectorId===connectorId && (g.operation===operation || g.operation==="*"))) return reject("Aucune délégation explicite pour cet acteur et cette opération.");
  const sensitive=isSensitiveConnectorAction(connectorId,operation);
  if (sensitive) {
    const valid=approval?.status==="approved" && approval?.approvedByRole==="president" &&
      typeof approval?.decisionId==="string" && approval.decisionId.trim() &&
      approval?.actorId===actor.id && approval?.connectorId===connectorId && approval?.operation===operation;
    if (!valid) return reject("Approbation présidentielle explicite liée à cette action requise.","pending_presidential_approval");
  }
  return Object.freeze({allowed:true,status:"authorized_for_dispatch",connectorId,operation,actorId:actor.id,
    approvalDecisionId:sensitive?approval.decisionId:null,arguments:JSON.parse(serialized),
    execution:"NOT_EXECUTED",dispatchRequired:true,authorityGranted:false});
}
export function createToolGateway({dispatch}={}) {
  return Object.freeze({async request(input) {
    const decision=evaluateToolRequest(input);
    if (!decision.allowed) return decision;
    if (typeof dispatch!=="function") return reject("Aucun adaptateur fournisseur branché.","authorized_not_dispatched");
    const result=await dispatch({connectorId:decision.connectorId,operation:decision.operation,arguments:decision.arguments,
      actorId:decision.actorId,approvalDecisionId:decision.approvalDecisionId});
    return Object.freeze({allowed:true,status:"dispatched",execution:"DISPATCHED",authorityGranted:false,result});
  }});
}

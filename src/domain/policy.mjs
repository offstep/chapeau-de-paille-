/**
 * Noyau d'autorisation initial.
 * Les règles sont volontairement restrictives : en cas de doute, l'accès est refusé.
 */
export const ROLE = Object.freeze({
  PRESIDENT: "president",
  ADMIN: "admin",
  STATE_MAJOR: "etat_major",
  PRIME_MINISTER: "premier_ministre",
  MINISTER: "ministre",
  GOVERNOR: "gouverneur",
  MAYOR: "maire",
  NEIGHBORHOOD_CHIEF: "chef_quartier",
  AGENT: "agent"
});

export const ACTION = Object.freeze({
  VIEW_REPORTS: "view_reports",
  PROPOSE_STRATEGY: "propose_strategy",
  SUBMIT_DECISION_PROPOSAL: "submit_decision_proposal",
  DECIDE_PROPOSAL: "decide_proposal",
  GENERATE_DAILY_BRIEFING: "generate_daily_briefing",
  RUN_ROUTINE_OPERATION: "run_routine_operation",
  SUBMIT_STAFFING_REQUEST: "submit_staffing_request",
  EVALUATE_STAFFING_REQUEST: "evaluate_staffing_request",
  APPROVE_STAFFING_REQUEST: "approve_staffing_request",
  DEPLOY_AGENT: "deploy_agent",
  APPROVE_MAJOR_INVESTMENT: "approve_major_investment",
  EXECUTE_DELEGATED_EXPENSE: "execute_delegated_expense",
  CREATE_PILOT: "create_pilot",
  STOP_OPERATION: "stop_operation",
  APPOINT_STRATEGIC_ROLE: "appoint_strategic_role",
  VIEW_WALLET: "view_wallet",
  SUBMIT_WALLET_REQUEST: "submit_wallet_request",
  REVIEW_WALLET_REQUEST: "review_wallet_request",
  EXECUTE_WALLET_REQUEST: "execute_wallet_request",
  RECORD_AI_USAGE: "record_ai_usage",
  RECORD_REVENUE: "record_revenue",
  CONFIRM_REVENUE: "confirm_revenue",
  MANAGE_USERS: "manage_users",
  MANAGE_CATALOG: "manage_catalog",
  MANAGE_INTEGRATIONS: "manage_integrations",
  MANAGE_WORKSPACE: "manage_workspace"
});

const grants = Object.freeze({
  [ACTION.VIEW_REPORTS]: Object.freeze(Object.values(ROLE)),
  [ACTION.PROPOSE_STRATEGY]: Object.freeze([ROLE.PRESIDENT, ROLE.PRIME_MINISTER, ROLE.MINISTER]),
  [ACTION.SUBMIT_DECISION_PROPOSAL]: Object.freeze([ROLE.PRESIDENT, ROLE.PRIME_MINISTER, ROLE.MINISTER]),
  [ACTION.DECIDE_PROPOSAL]: Object.freeze([ROLE.PRESIDENT]),
  [ACTION.GENERATE_DAILY_BRIEFING]: Object.freeze([ROLE.PRESIDENT, ROLE.PRIME_MINISTER]),
  [ACTION.RUN_ROUTINE_OPERATION]: Object.freeze([ROLE.PRESIDENT, ROLE.PRIME_MINISTER, ROLE.MINISTER, ROLE.GOVERNOR, ROLE.MAYOR, ROLE.NEIGHBORHOOD_CHIEF]),
  [ACTION.SUBMIT_STAFFING_REQUEST]: Object.freeze([ROLE.PRESIDENT, ROLE.PRIME_MINISTER, ROLE.MINISTER, ROLE.GOVERNOR, ROLE.MAYOR, ROLE.NEIGHBORHOOD_CHIEF]),
  [ACTION.EVALUATE_STAFFING_REQUEST]: Object.freeze([ROLE.STATE_MAJOR]),
  [ACTION.APPROVE_STAFFING_REQUEST]: Object.freeze([ROLE.PRESIDENT]),
  [ACTION.DEPLOY_AGENT]: Object.freeze([ROLE.STATE_MAJOR]),
  [ACTION.APPROVE_MAJOR_INVESTMENT]: Object.freeze([ROLE.PRESIDENT]),
  [ACTION.EXECUTE_DELEGATED_EXPENSE]: Object.freeze([ROLE.PRESIDENT, ROLE.PRIME_MINISTER]),
  [ACTION.CREATE_PILOT]: Object.freeze([ROLE.PRIME_MINISTER, ROLE.PRESIDENT]),
  [ACTION.STOP_OPERATION]: Object.freeze([ROLE.PRESIDENT]),
  [ACTION.APPOINT_STRATEGIC_ROLE]: Object.freeze([ROLE.PRESIDENT]),
  [ACTION.VIEW_WALLET]: Object.freeze([ROLE.PRESIDENT, ROLE.PRIME_MINISTER, ROLE.STATE_MAJOR]),
  [ACTION.SUBMIT_WALLET_REQUEST]: Object.freeze(Object.values(ROLE)),
  [ACTION.REVIEW_WALLET_REQUEST]: Object.freeze([ROLE.PRESIDENT]),
  [ACTION.EXECUTE_WALLET_REQUEST]: Object.freeze([ROLE.PRESIDENT]),
  [ACTION.RECORD_AI_USAGE]: Object.freeze([ROLE.PRESIDENT, ROLE.PRIME_MINISTER, ROLE.STATE_MAJOR]),
  [ACTION.RECORD_REVENUE]: Object.freeze([ROLE.PRESIDENT, ROLE.PRIME_MINISTER, ROLE.MINISTER]),
  [ACTION.CONFIRM_REVENUE]: Object.freeze([ROLE.PRESIDENT]),
  [ACTION.MANAGE_USERS]: Object.freeze([ROLE.PRESIDENT, ROLE.ADMIN]),
  [ACTION.MANAGE_CATALOG]: Object.freeze([ROLE.PRESIDENT, ROLE.ADMIN]),
  [ACTION.MANAGE_INTEGRATIONS]: Object.freeze([ROLE.PRESIDENT, ROLE.ADMIN]),
  [ACTION.MANAGE_WORKSPACE]: Object.freeze([ROLE.PRESIDENT, ROLE.ADMIN, ROLE.STATE_MAJOR, ROLE.PRIME_MINISTER])
});

export function authorize({ role, action, context = {} }) {
  const allowedRoles = grants[action];
  if (!allowedRoles) return { allowed: false, reason: "Action inconnue : refus par défaut." };
  if (!allowedRoles.includes(role)) return { allowed: false, reason: "Ce rôle ne possède pas cette délégation." };

  if (action === ACTION.EXECUTE_DELEGATED_EXPENSE && role !== ROLE.PRESIDENT && context.withinDelegatedBudget !== true) {
    return { allowed: false, reason: "La dépense dépasse ou ne prouve pas l'enveloppe déléguée." };
  }
  if (action === ACTION.CREATE_PILOT && role !== ROLE.PRESIDENT && context.budgetApproved !== true) {
    return { allowed: false, reason: "Un pilote exige une enveloppe préalablement approuvée." };
  }
  if (action === ACTION.DEPLOY_AGENT && context.staffingStatus !== "approved") {
    return { allowed: false, reason: "Déploiement interdit sans validation présidentielle." };
  }
  return { allowed: true, reason: "Action autorisée dans le périmètre défini." };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateWorkItemWorkerInput({agentId,workerId} = {}) {
  if (!UUID.test(String(agentId ?? ""))) throw Object.assign(new Error("Identifiant d'agent invalide."),{statusCode:400});
  if (typeof workerId !== "string" || !/^[a-zA-Z0-9._:-]{3,120}$/.test(workerId)) {
    throw Object.assign(new Error("Identifiant de worker invalide."),{statusCode:400});
  }
  return {agentId,workerId};
}

export function normalizeLeaseSeconds(value) {
  const seconds = Number(value);
  if (!Number.isInteger(seconds)) return 120;
  return Math.max(30,Math.min(900,seconds));
}

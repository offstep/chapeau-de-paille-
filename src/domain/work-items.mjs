const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateWorkItemDispatcherInput({workerId} = {}) {
  if (typeof workerId !== "string" || !/^[a-zA-Z0-9._:-]{3,120}$/.test(workerId)) {
    throw Object.assign(new Error("Identifiant de worker invalide."),{statusCode:400});
  }
  return {workerId};
}

export function validateWorkItemWorkerInput({agentId,workerId} = {}) {
  if (!UUID.test(String(agentId ?? ""))) throw Object.assign(new Error("Identifiant d'agent invalide."),{statusCode:400});
  return {agentId,...validateWorkItemDispatcherInput({workerId})};
}

export function normalizeLeaseSeconds(value) {
  const seconds = Number(value);
  if (!Number.isInteger(seconds)) return 120;
  return Math.max(30,Math.min(900,seconds));
}


export function normalizeDirectorDelegations({delegations,directorAgentId} = {}) {
  if (!UUID.test(String(directorAgentId ?? ""))) throw Object.assign(new Error("Identifiant du directeur invalide."),{statusCode:400});
  if (!Array.isArray(delegations) || delegations.length < 1 || delegations.length > 10) {
    throw Object.assign(new Error("Le directeur doit déléguer entre 1 et 10 tâches à la fois."),{statusCode:400});
  }
  const seen = new Set();
  return delegations.map((task,index) => {
    if (!task || typeof task !== "object" || Array.isArray(task)) {
      throw Object.assign(new Error(`Tâche déléguée ${index+1} invalide.`),{statusCode:400});
    }
    const assignedAgentId = String(task.assignedAgentId ?? "");
    const normalizedAgentId = assignedAgentId.toLowerCase();
    if (!UUID.test(assignedAgentId) || normalizedAgentId === directorAgentId.toLowerCase() || seen.has(normalizedAgentId)) {
      throw Object.assign(new Error(`Agent destinataire invalide ou répété pour la tâche ${index+1}.`),{statusCode:400});
    }
    seen.add(normalizedAgentId);
    const title = typeof task.title === "string" ? task.title.trim() : "";
    const objective = typeof task.objective === "string" ? task.objective.trim() : "";
    if (title.length < 2 || title.length > 180) throw Object.assign(new Error(`Titre invalide pour la tâche ${index+1}.`),{statusCode:400});
    if (objective.length < 3 || objective.length > 3000) throw Object.assign(new Error(`Objectif invalide pour la tâche ${index+1}.`),{statusCode:400});
    const priority = ["low","normal","high","urgent"].includes(task.priority) ? task.priority : "normal";
    const requiredCapabilities = Array.isArray(task.requiredCapabilities)
      ? [...new Set(task.requiredCapabilities.filter(x=>typeof x==="string").map(x=>x.trim()).filter(x=>x.length>=2&&x.length<=80))].slice(0,20)
      : [];
    return {assignedAgentId,title,objective,priority,requiredCapabilities};
  });
}

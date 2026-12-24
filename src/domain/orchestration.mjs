const STOP_WORDS = new Set(["avec","dans","pour","plus","sans","sur","une","des","les","the","and","for","from","that","this","into","will","your","our","est","aux","par","qui","que","quoi","son","ses","leur","leurs"]);
const words = value => String(value ?? "").toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(x=>x.length>2&&!STOP_WORDS.has(x));
const unique = values => [...new Set(values)];

function capabilityList(agent) {
  const raw = agent.capabilities ?? [];
  if (Array.isArray(raw)) return raw.flatMap(value => typeof value === "string" ? [value] : value && typeof value.name === "string" ? [value.name] : []);
  return [];
}
function scoreOverlap(needles, haystack) {
  const terms = unique(words(needles));
  if (!terms.length) return 0;
  const available = new Set(words(haystack));
  return terms.filter(term=>available.has(term)).length / terms.length;
}

export function rankPoles({ mission, poles = [] }) {
  const missionText = [mission?.title, mission?.objective, mission?.instructions].filter(Boolean).join(" ");
  return poles
    .filter(pole => pole.status === "active" && pole.mandate_status !== "paused" && (String(pole.mandate ?? "").trim() || (Array.isArray(pole.objectives) && pole.objectives.length > 0)))
    .map(pole => {
      const mandate = [pole.mandate, ...(Array.isArray(pole.objectives)?pole.objectives:[])].join(" ");
      const fit = scoreOverlap(missionText, mandate);
      const capabilities = scoreOverlap(missionText, pole.capabilities ?? []);
      const capacity = Math.max(0, Math.min(1, Number(pole.capacity_score ?? 1)));
      const score = fit * 0.7 + capabilities * 0.2 + capacity * 0.1;
      return { ...pole, score: Number(score.toFixed(4)), rationale: { mandateFit: Number(fit.toFixed(4)), capabilityFit: Number(capabilities.toFixed(4)), capacityScore: capacity } };
    })
    .sort((a,b)=>b.score-a.score || String(a.name).localeCompare(String(b.name),"fr"));
}

export function rankAgents({ requiredCapabilities = [], agents = [] }) {
  const required = Array.isArray(requiredCapabilities) ? requiredCapabilities.join(" ") : String(requiredCapabilities ?? "");
  return agents
    .filter(agent => agent.status === "active" && agent.available !== false)
    .filter(agent => !words(required).length || scoreOverlap(required, capabilityList(agent)) > 0)
    .map(agent => {
      const capabilityFit = scoreOverlap(required, capabilityList(agent));
      const experience = Math.max(0, Number(agent.experience_xp ?? 0));
      const workload = Math.max(0, Number(agent.active_workload ?? 0));
      const capacity = 1 / (1 + workload);
      const score = capabilityFit * 0.65 + Math.min(experience / 1000, 1) * 0.2 + capacity * 0.15;
      return { ...agent, score: Number(score.toFixed(4)), rationale: { capabilityFit: Number(capabilityFit.toFixed(4)), experienceXp: experience, activeWorkload: workload, capacityScore: Number(capacity.toFixed(4)) } };
    })
    .sort((a,b)=>b.score-a.score || String(a.name).localeCompare(String(b.name),"fr"));
}

export function choosePole(input) {
  const ranked = rankPoles(input);
  return ranked[0] ?? null;
}

export function chooseAgents(input, limit = 3) {
  const count = Math.max(1, Math.min(10, Number.isInteger(limit) ? limit : 3));
  return rankAgents(input).slice(0,count);
}

export function createRunIdempotencyKey({ missionId, poleId }) {
  if (!missionId || !poleId) throw new TypeError("missionId et poleId sont obligatoires.");
  return `mission:${missionId}:pole:${poleId}`;
}


export function createDirectorHandoff({ mission, pole, director }) {
  if (!mission?.id || !pole?.id || !director?.id) return null;
  if (director.status !== "active" || director.unit_id !== pole.id) return null;
  return {
    assignedAgentIds: [director.id],
    rationale: {
      method: "prime_minister_to_pole_director",
      poleId: pole.id,
      poleName: pole.name,
      directorId: director.id,
      directorName: director.name,
      requiredCapabilities: Array.isArray(mission.required_capabilities) ? mission.required_capabilities : [],
      staffingStatus: "awaiting_director_decision",
      delegationPolicy: "director_selects_only_the_teammates_needed"
    }
  };
}

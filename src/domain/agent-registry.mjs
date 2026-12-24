import { readFileSync } from "node:fs";

const registryUrl = new URL("../../config/agent-registry.json", import.meta.url);
const registry = JSON.parse(readFileSync(registryUrl, "utf8"));
const profiles = new Map(registry.agents.map(profile => [profile.id, Object.freeze(profile)]));

if (registry.schemaVersion !== "1.0.0" || registry.rosterCount !== profiles.size) {
  throw new Error("Agent registry schema/count mismatch.");
}

export const AGENT_PROFILE_IDS = Object.freeze([...profiles.keys()]);
export const AGENT_REGISTRY = Object.freeze(registry);

export function getAgentProfile(profileId) {
  if (typeof profileId !== "string") return null;
  return profiles.get(profileId) ?? null;
}

export function isKnownAgentProfile(profileId) {
  return getAgentProfile(profileId) !== null;
}

export function listAgentProfiles() {
  return [...profiles.values()];
}

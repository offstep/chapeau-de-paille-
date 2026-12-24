import test from "node:test";
import assert from "node:assert/strict";
import { validateAgentToolProposal, sanitizeAgentToolResult } from "../src/ai/agent-tool-policy.mjs";

const context = { missionId: "11111111-1111-4111-8111-111111111111", agentId: "22222222-2222-4222-8222-222222222222" };

test("accepts only a bounded read-only web search proposal and always requires approval", () => {
  const result = validateAgentToolProposal({ tool: "web_search", input: { query: "official docs", maxResults: 3 }, reason: "Need a source" }, context);
  assert.equal(result.risk, "low");
  assert.equal(result.approvalRequired, true);
  assert.deepEqual(result.input, { query: "official docs", maxResults: 3 });
});

test("rejects unknown tools, extra fields, malformed inputs and oversized searches", () => {
  for (const proposal of [
    { tool: "scrape_url", input: { url: "https://example.com" }, reason: "read" },
    { tool: "web_search", input: { query: "x", missionId: context.missionId }, reason: "read" },
    { tool: "web_search", input: { query: "x".repeat(501) }, reason: "read" },
    { tool: "web_search", input: { query: "x", maxResults: 99 }, reason: "read" },
    { tool: "web_search", input: { query: "x" }, reason: "" }
  ]) assert.throws(() => validateAgentToolProposal(proposal, context));
});

test("truncates tool output and redacts credential-like fields", () => {
  const value = sanitizeAgentToolResult({ apiKey: "secret", snippet: "x".repeat(7000), nested: { password: "pw" } });
  assert.equal(value.apiKey, "[REDACTED]");
  assert.equal(value.snippet.length, 6000);
  assert.equal(value.nested.password, "[REDACTED]");
});

test("does not accept mission or agent identity from proposal input", () => {
  assert.throws(() => validateAgentToolProposal({
    tool: "web_search", input: { query: "x", agentId: "attacker" }, reason: "read"
  }, context));
});

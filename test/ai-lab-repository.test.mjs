import test from "node:test";
import assert from "node:assert/strict";
import { getAiLabOverview } from "../src/repositories/ai-lab-repository.mjs";

test("AI lab financial overview uses received revenue, posted mission expenses and actual model cost", async () => {
  const queries = [];
  const attributions = [
    { mission_id:"m-usd",provider:"openai",model:"gpt-test",attribution_type:"direct",allocation_share:"0.5",mission_allocated_share:"0.5",revenue_usd:"1000",expenses_usd:"200",revenue_eur:"0",expenses_eur:"0",revenue_xof:"0",expenses_xof:"0",ai_cost_usd:"100" },
    { mission_id:"m-influenced",provider:"anthropic",model:"claude-test",attribution_type:"influenced",allocation_share:"0",mission_allocated_share:"0",revenue_usd:"500",expenses_usd:"100",revenue_eur:"0",expenses_eur:"0",revenue_xof:"0",expenses_xof:"0",ai_cost_usd:"10" },
    { mission_id:"m-eur",provider:"xai",model:"grok-test",attribution_type:"direct",allocation_share:"1",mission_allocated_share:"1",revenue_usd:"0",expenses_usd:"0",revenue_eur:"300",expenses_eur:"30",revenue_xof:"0",expenses_xof:"0",ai_cost_usd:"0" },
    { mission_id:"m-zero-ai",provider:"openai",model:"gpt-free",attribution_type:"direct",allocation_share:"1",mission_allocated_share:"1",revenue_usd:"100",expenses_usd:"10",revenue_eur:"0",expenses_eur:"0",revenue_xof:"0",expenses_xof:"0",ai_cost_usd:"0" }
  ];
  const database = {
    async unsafe(query, params) {
      queries.push({ query, params });
      if (query.includes("WITH revenue AS")) return attributions;
      return [];
    }
  };
  const range = { from:"2026-12-01T00:00:00Z", to:"2026-12-22T00:00:00Z" };
  const result = await getAiLabOverview({ database, range });
  const usd = result.financials.find(row => row.mission_id === "m-usd");
  assert.equal(usd.attributedProfit, 300);
  assert.equal(usd.aiRoi, 3);
  const influenced = result.financials.find(row => row.mission_id === "m-influenced");
  assert.equal(influenced.attributedProfit, null);
  assert.equal(influenced.revenueAttributed, 0);
  assert.equal(influenced.reason, "influenced_only");
  const eur = result.financials.find(row => row.mission_id === "m-eur");
  assert.equal(eur.attributedProfit, null);
  assert.equal(eur.reason, "currency_conversion_required");
  const zeroAi = result.financials.find(row => row.mission_id === "m-zero-ai");
  assert.equal(zeroAi.attributedProfit, 90);
  assert.equal(zeroAi.aiRoi, null);

  const financialQuery = queries.find(item => item.query.includes("WITH revenue AS")).query;
  assert.match(financialQuery, /status='received'/);
  assert.match(financialQuery, /t\.mission_id IS NOT NULL/);
  assert.match(financialQuery, /t\.direction='debit'/);
  assert.match(financialQuery, /t\.status='posted'/);
  assert.match(financialQuery, /t\.category <> 'ai_usage'/);
  assert.match(financialQuery, /GROUP BY mission_id,provider,model/);
  assert.ok(queries.every(item => item.params[0] === range.from && item.params[1] === range.to));
});

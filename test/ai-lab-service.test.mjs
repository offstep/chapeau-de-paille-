import test from "node:test";
import assert from "node:assert/strict";
import {
  validateLabDateRange,validateEvaluation,validateDecisionProposal,validateDecisionOutcome,
  validateAttribution,calculateAttributedFinancials
} from "../src/ai/lab-service.mjs";

const president={role:"president",status:"active",actorId:"president-1"};
const agentId="11111111-1111-4111-8111-111111111111";
const missionId="22222222-2222-4222-8222-222222222222";

test("supports fixed and bounded custom date windows",()=>{
  const fixed=validateLabDateRange({period:"7"},new Date("2026-12-21T00:00:00Z"));
  assert.equal(fixed.period,"7");
  assert.throws(()=>validateLabDateRange({period:"custom",from:"2026-12-22",to:"2026-12-21"}),/postérieure/);
  assert.throws(()=>validateLabDateRange({period:"custom",from:"2025-01-01",to:"2026-12-21"}),/366 jours/);
});

test("keeps missing evaluation scores unknown and rejects false full autonomy",()=>{
  const evalRow=validateEvaluation({missionId,provider:"openai",model:"gpt-test",completionStatus:"unknown",evaluationMethod:"human_review"}, "president-1");
  assert.equal(evalRow.qualityScore,null); assert.equal(evalRow.autonomyScore,null); assert.equal(evalRow.humanInterventionCount,null);
  assert.throws(()=>validateEvaluation({missionId,provider:"openai",model:"gpt-test",completionStatus:"completed",evaluationMethod:"human_review",humanInterventionCount:1,autonomyScore:100},"president-1"),/zéro intervention humaine/);
  assert.throws(()=>validateEvaluation({missionId,provider:"openai",model:"gpt-test",completionStatus:"completed",evaluationMethod:"human_review",qualityScore:80},"president-1"),/référence de preuve/);
  assert.throws(()=>validateEvaluation({missionId,provider:"openai",model:"gpt-test",completionStatus:"completed",evaluationMethod:"human_review",autonomyScore:100},"president-1"),/zéro intervention humaine/);
});

test("agent decision proposals are bound to the authenticated agent identity",()=>{
  const proposal=validateDecisionProposal({
    provider:"xai",model:"grok-test",title:"Choix opérationnel",rationale:"Décision justifiée par les données disponibles.",decisionType:"operational",riskLevel:"high",evidence:["audit:decision-1"],proposedByAgentId:agentId
  },{role:"agent",status:"active",identityType:"service",actorId:agentId});
  assert.equal(proposal.proposedByAgentId,agentId);
  assert.throws(()=>validateDecisionProposal({
    provider:"xai",model:"grok-test",title:"Choix",rationale:"Une justification suffisamment longue.",decisionType:"operational",proposedByAgentId:missionId
  },{role:"agent",status:"active",identityType:"service",actorId:agentId}),/au nom d'un autre agent/);
});

test("high-risk decisions require evidence and presidential approval",()=>{
  assert.throws(()=>validateDecisionProposal({provider:"openai",model:"gpt-test",title:"Decision à risque",rationale:"Justification suffisamment détaillée.",decisionType:"financial",riskLevel:"critical"}, {role:"agent",status:"active",identityType:"service",actorId:agentId}),/exige au moins une preuve/);
  assert.throws(()=>validateDecisionProposal({provider:"openai",model:"gpt-test",title:"Decision à risque",rationale:"Justification suffisamment détaillée.",decisionType:"financial",riskLevel:"high",evidence:["audit:decision-1"],approvalRequired:false}, {role:"president",status:"active",actorId:"president-1"}),/approbation présidentielle/);
});

test("reserved decisions cannot be marked executed before presidential approval",()=>{
  const current={approval_required:true,approval_status:"pending",execution_status:"proposed",outcome_status:"unknown"};
  assert.throws(()=>validateDecisionOutcome(current,{executionStatus:"executed",outcomeStatus:"success"},president),/sans approbation/);
  const approved=validateDecisionOutcome(current,{approvalStatus:"approved",executionStatus:"approved"},president);
  assert.equal(approved.approvalStatus,"approved");
});

test("direct attribution requires evidence and influenced attribution carries no share",()=>{
  assert.throws(()=>validateAttribution({missionId,provider:"openai",model:"gpt-test",attributionType:"direct",allocationShare:0.5,rationale:"Justification correcte."},president),/Preuve/);
  const influenced=validateAttribution({missionId,provider:"anthropic",model:"claude-test",attributionType:"influenced",allocationShare:0,evidenceReference:"audit:decision-1",rationale:"A influencé la stratégie sans être le moteur direct."},president);
  assert.equal(influenced.allocationShare,0);
  assert.throws(()=>validateAttribution({missionId,provider:"openai",model:"gpt-test",attributionType:"influenced",allocationShare:0.2,evidenceReference:"audit:decision-1",rationale:"A influencé la stratégie sans être le moteur direct."},president),/ne peut pas porter/);
});

test("financial attribution never mixes currencies or double-counts influence",()=>{
  const usd=calculateAttributedFinancials({revenue:1000,directExpenses:200,aiCostUsd:100,allocationShare:0.5,currency:"USD"});
  assert.equal(usd.revenueAttributed,500);
  assert.equal(usd.directExpensesAttributed,100);
  assert.equal(usd.attributedProfit,300);
  assert.equal(usd.aiRoi,3);
  const eur=calculateAttributedFinancials({revenue:1000,directExpenses:200,aiCostUsd:100,allocationShare:0.5,currency:"EUR"});
  assert.equal(eur.attributedProfit,null);
  assert.equal(eur.reason,"currency_conversion_required");
  const influenced=calculateAttributedFinancials({revenue:1000,directExpenses:200,aiCostUsd:100,allocationShare:0,attributionType:"influenced"});
  assert.equal(influenced.attributedProfit,null);
  assert.equal(influenced.revenueAttributed,0);
});

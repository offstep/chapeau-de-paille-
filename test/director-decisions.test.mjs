import test from "node:test";
import assert from "node:assert/strict";
import { normalizeDirectorDecision, buildDirectorDecisionContext } from "../src/domain/director-decisions.mjs";

const agentA = "agent-a";
const agentB = "agent-b";

test("accepts a bounded director delegation to available teammates", () => {
  const decision = normalizeDirectorDecision({
    decision: { action:"delegate", summary:"Étudier le marché", rationale:"Besoin de deux angles.", delegations:[
      { assignedAgentId:agentA, title:"Analyse concurrentielle", objective:"Comparer trois concurrents.", priority:"high", requiredCapabilities:["research"] },
      { assignedAgentId:agentB, title:"Analyse clients", objective:"Identifier les besoins clients." }
    ] },
    availableAgentIds:[agentA,agentB]
  });
  assert.equal(decision.delegations.length,2);
  assert.equal(decision.delegations[1].priority,"normal");
});

test("rejects invented, duplicate, or excessive delegation targets", () => {
  const base = { action:"delegate", summary:"Déléguer", rationale:"Répartir le travail.", delegations:[
    { assignedAgentId:agentA, title:"Étude", objective:"Faire une étude." }
  ] };
  assert.throws(() => normalizeDirectorDecision({ decision:base, availableAgentIds:[] }), /agents actifs disponibles/);
  assert.throws(() => normalizeDirectorDecision({ decision:{...base,delegations:[...base.delegations,...base.delegations]}, availableAgentIds:[agentA] }), /sans doublon/);
  assert.throws(() => normalizeDirectorDecision({ decision:{...base,delegations:Array.from({length:11},(_,i)=>({...base.delegations[0],assignedAgentId:`agent-${i}`}))}, availableAgentIds:Array.from({length:11},(_,i)=>`agent-${i}`) }), /entre 1 et 10/);
});

test("requires human approval for external, financial, account, and irreversible operations", () => {
  for (const kind of ["external_publish","external_message","financial_transaction","account_change","irreversible"]) {
    assert.throws(() => normalizeDirectorDecision({ decision:{
      action:"complete", summary:"Terminé", rationale:"Action effectuée.",
      result:{done:true}, operations:[{kind,description:"Action sensible"}]
    }}), /approbation humaine/);
  }
  const approval = normalizeDirectorDecision({ decision:{
    action:"request_approval", summary:"Validation requise", rationale:"Publication externe.",
    approvalRequest:{operation:"external_publish",reason:"Publier le rapport."},
    operations:[{kind:"external_publish",description:"Publier le rapport."}]
  }});
  assert.equal(approval.action,"request_approval");
});

test("rejects unknown operations and malformed decision payloads", () => {
  assert.throws(() => normalizeDirectorDecision({ decision:{action:"execute_shell",summary:"x",rationale:"y"} }), /inconnue/);
  assert.throws(() => normalizeDirectorDecision({ decision:{action:"delegate",summary:"x",rationale:"y",delegations:[]} }), /entre 1 et 10/);
  assert.throws(() => normalizeDirectorDecision({ decision:{action:"complete",summary:"x",rationale:"y",result:"not-object"} }), /objet JSON/);
});

test("builds a bounded context with explicit director guardrails", () => {
  const context = buildDirectorDecisionContext({
    agent:{id:agentA,name:"Directeur",role:"director",capabilities:["analysis"]},
    workItem:{id:"work-1",title:"Objectif",objective:"Évaluer les résultats.",priority:"high"},
    childResults:[{id:"child-1",title:"Recherche",status:"succeeded",result:{summary:"OK"}}],
    mandate:"Développer le pôle.",
    objectives:["Identifier des opportunités."]
  });
  assert.equal(context.director.id,agentA);
  assert.equal(context.delegatedResults[0].result.summary,"OK");
  assert.ok(context.decisionRules.some(rule=>rule.includes("approbation humaine")));
  assert.throws(() => buildDirectorDecisionContext({agent:{id:agentA},workItem:{id:"work-1"}}), /incomplet/);
});

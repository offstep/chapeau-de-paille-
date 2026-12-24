import test from "node:test";
import assert from "node:assert/strict";
import { chooseAgents, choosePole, createRunIdempotencyKey, rankAgents } from "../src/domain/orchestration.mjs";

test("chooses the pole whose mandate best matches the mission", () => {
  const selected = choosePole({ mission:{title:"Lancer une campagne marketing",objective:"Acquisition et contenu"}, poles:[
    {id:"ops",name:"Opérations",status:"active",mandate:"support logistique administratif"},
    {id:"growth",name:"Croissance",status:"active",mandate:"marketing acquisition contenu publicité"},
    {id:"paused",name:"Pôle fermé",status:"paused",mandate:"marketing acquisition"}
  ]});
  assert.equal(selected.id,"growth");
  assert.ok(selected.rationale.mandateFit > 0);
});

test("does not route to a pole with an empty mandate", () => {
  assert.equal(choosePole({mission:{title:"Nouvelle mission"},poles:[{id:"empty",name:"Vide",status:"active",mandate:""}]}),null);
});

test("selects capable active agents and factors in experience and workload", () => {
  const ranked = rankAgents({requiredCapabilities:["analyse financière","prévisions"],agents:[
    {id:"junior",name:"Junior",status:"active",capabilities:["analyse financière","prévisions"],experience_xp:10,active_workload:0},
    {id:"senior",name:"Senior",status:"active",capabilities:["analyse financière","prévisions"],experience_xp:800,active_workload:0},
    {id:"busy",name:"Busy",status:"active",capabilities:["analyse financière","prévisions"],experience_xp:800,active_workload:8},
    {id:"paused",name:"Paused",status:"paused",capabilities:["analyse financière","prévisions"]}
  ]});
  assert.equal(ranked[0].id,"senior");
  assert.equal(ranked.length,3);
});

test("does not assign an agent without a matching capability", () => {
  assert.deepEqual(chooseAgents({requiredCapabilities:["cybersécurité"],agents:[
    {id:"a",name:"A",status:"active",capabilities:["design graphique"]}
  ]}),[]);
});

test("creates deterministic idempotency keys", () => {
  assert.equal(createRunIdempotencyKey({missionId:"m1",poleId:"p1"}),"mission:m1:pole:p1");
});


test("hands a mission to its active pole director without selecting teammates", async () => {
  const { createDirectorHandoff } = await import("../src/domain/orchestration.mjs");
  const mission = {id:"mission-1",required_capabilities:["research","writing"]};
  const pole = {id:"pole-1",name:"Research"};
  const director = {id:"director-1",name:"Director",status:"active",unit_id:"pole-1"};
  const handoff = createDirectorHandoff({mission,pole,director});
  assert.deepEqual(handoff.assignedAgentIds,["director-1"]);
  assert.equal(handoff.rationale.staffingStatus,"awaiting_director_decision");
  assert.equal(handoff.rationale.delegationPolicy,"director_selects_only_the_teammates_needed");
});

test("refuses a director who is inactive or belongs to another pole", async () => {
  const { createDirectorHandoff } = await import("../src/domain/orchestration.mjs");
  const mission = {id:"mission-1"};
  const pole = {id:"pole-1",name:"Research"};
  assert.equal(createDirectorHandoff({mission,pole,director:{id:"d1",status:"paused",unit_id:"pole-1"}}),null);
  assert.equal(createDirectorHandoff({mission,pole,director:{id:"d1",status:"active",unit_id:"pole-2"}}),null);
});

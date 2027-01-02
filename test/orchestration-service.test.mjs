import test from "node:test";
import assert from "node:assert/strict";
import { routeApprovedMission } from "../src/application/orchestration-service.mjs";

test("routes one real lead until the mission has a distinct approved decomposition", async () => {
  const statements = [];
  const agents = [
    { id:"agent-1", name:"Analyste", role:"analyst", status:"active", capabilities:["analyse"], experience_xp:900, active_workload:0 },
    { id:"agent-2", name:"Chercheur", role:"researcher", status:"active", capabilities:["analyse"], experience_xp:500, active_workload:0 },
    { id:"agent-3", name:"Rédacteur", role:"writer", status:"active", capabilities:["analyse"], experience_xp:100, active_workload:0 }
  ];
  const database = {
    async begin(callback) {
      return callback({
        async unsafe(query, params=[]) {
          statements.push({query,params});
          if (query.includes("FROM missions WHERE id=$1 FOR UPDATE")) return [{
            id:"11111111-1111-4111-8111-111111111111",
            title:"Étudier le marché",
            objective:"Analyser le marché et produire une synthèse",
            instructions:"",
            status:"approved",
            priority:"normal",
            unit_id:"pole-1",
            budget_limit:3,
            required_capabilities:["analyse"]
          }];
          if (query.includes("SELECT * FROM orchestration_runs WHERE idempotency_key LIKE")) return [];
          if (query.includes("FROM organizational_units u JOIN pole_mandates")) return [{
            id:"pole-1",name:"Recherche",status:"active",mandate:"analyse recherche",objectives:[],active_agents:3
          }];
          if (query.includes("FROM agents a WHERE a.unit_id=$1")) return agents;
          if (query.includes("INSERT INTO orchestration_runs")) return [{id:"run-1"}];
          return [];
        }
      });
    }
  };

  const result = await routeApprovedMission({
    missionId:"11111111-1111-4111-8111-111111111111",
    actor:{role:"president"},
    database
  });

  assert.equal(result.staffed,true);
  assert.equal(result.agents.length,1);
  assert.equal(result.agents[0].id,"agent-1");

  const runInsert = statements.find(x=>x.query.includes("INSERT INTO orchestration_runs"));
  assert.deepEqual(runInsert.params[6],["agent-1"]);

  assert.ok(statements.some(x=>x.query.includes("DELETE FROM mission_agents WHERE mission_id=$1")));
  const missionAssignments = statements.filter(x=>x.query.includes("INSERT INTO mission_agents"));
  assert.equal(missionAssignments.length,1);
  assert.equal(missionAssignments[0].params[1],"agent-1");
  assert.ok(missionAssignments[0].query.includes("'lead'"));

  const workItems = statements.filter(x=>x.query.includes("INSERT INTO orchestration_work_items"));
  assert.equal(workItems.length,1);
  assert.equal(workItems[0].params[3],"agent-1");
  assert.match(runInsert.params[5],/staffed_single_lead_no_decomposition/);
});

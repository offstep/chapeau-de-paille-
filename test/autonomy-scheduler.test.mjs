import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateNextCycleAt,
  createProactiveCycleIdempotencyKey,
  normalizeCycleBatchSize,
  normalizeLeaseSeconds,
  createProactiveDirectorAssignment
} from "../src/domain/autonomy-scheduler.mjs";

const poleId = "123e4567-e89b-42d3-a456-426614174000";

test("creates stable idempotency keys for a pole and scheduled instant", () => {
  assert.equal(
    createProactiveCycleIdempotencyKey({poleId,scheduledFor:"2026-12-23T10:00:00.000Z"}),
    `proactive:${poleId}:2026-12-23T10:00:00.000Z`
  );
});

test("rejects invalid pole ids and dates", () => {
  assert.throws(() => createProactiveCycleIdempotencyKey({poleId:"not-a-uuid",scheduledFor:new Date()}), /poleId/);
  assert.throws(() => createProactiveCycleIdempotencyKey({poleId,scheduledFor:"not-a-date"}), /scheduledFor/);
});

test("schedules the next cycle without replaying a backlog", () => {
  const next = calculateNextCycleAt({
    scheduledFor:"2026-12-23T00:00:00.000Z",
    cadenceMinutes:360,
    now:"2026-12-23T12:00:00.000Z"
  });
  assert.equal(next.toISOString(),"2026-12-23T18:00:00.000Z");
});

test("validates cadence bounds", () => {
  assert.throws(() => calculateNextCycleAt({scheduledFor:new Date(),cadenceMinutes:5}), RangeError);
  assert.throws(() => calculateNextCycleAt({scheduledFor:new Date(),cadenceMinutes:20000}), RangeError);
});

test("clamps lease and batch limits", () => {
  assert.equal(normalizeLeaseSeconds(1),30);
  assert.equal(normalizeLeaseSeconds(9999),900);
  assert.equal(normalizeLeaseSeconds("invalid"),120);
  assert.equal(normalizeCycleBatchSize(0),1);
  assert.equal(normalizeCycleBatchSize(500),50);
  assert.equal(normalizeCycleBatchSize("invalid"),10);
});


test("builds a bounded proactive work item for the designated director", () => {
  const assignment = createProactiveDirectorAssignment({
    poleId,
    poleName:"Recherche",
    directorAgentId:"123e4567-e89b-42d3-a456-426614174001",
    mandate:"Étudier les marchés et identifier les opportunités.",
    objectives:["Cartographier les besoins","Analyser les concurrents"],
    scheduledFor:"2026-12-23T10:00:00.000Z"
  });
  assert.equal(assignment.priority,"normal");
  assert.match(assignment.title,/Recherche/);
  assert.match(assignment.objective,/identifier les opportunités/);
  assert.deepEqual(assignment.requiredCapabilities,[]);
  assert.equal(assignment.assignmentRationale.role,"pole_director");
  assert.equal(assignment.assignmentRationale.scheduledFor,"2026-12-23T10:00:00.000Z");
});

test("rejects proactive assignments without a valid director or schedule", () => {
  assert.throws(() => createProactiveDirectorAssignment({poleId,poleName:"Pôle",directorAgentId:"bad",scheduledFor:new Date()}),/directorAgentId/);
  assert.throws(() => createProactiveDirectorAssignment({poleId,poleName:"Pôle",directorAgentId:poleId,scheduledFor:"invalid"}),/scheduledFor/);
});

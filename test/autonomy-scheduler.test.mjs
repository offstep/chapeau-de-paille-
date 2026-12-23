import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateNextCycleAt,
  createProactiveCycleIdempotencyKey,
  normalizeCycleBatchSize,
  normalizeLeaseSeconds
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createProactiveCycleIdempotencyKey({ poleId, scheduledFor }) {
  if (!UUID.test(String(poleId ?? ""))) throw new TypeError("poleId invalide.");
  const date = scheduledFor instanceof Date ? scheduledFor : new Date(scheduledFor);
  if (!Number.isFinite(date.getTime())) throw new TypeError("scheduledFor invalide.");
  return `proactive:${poleId}:${date.toISOString()}`;
}

export function calculateNextCycleAt({ scheduledFor, cadenceMinutes, now = new Date() }) {
  const scheduled = scheduledFor instanceof Date ? scheduledFor : new Date(scheduledFor);
  const current = now instanceof Date ? now : new Date(now);
  const cadence = Number(cadenceMinutes);
  if (!Number.isFinite(scheduled.getTime()) || !Number.isFinite(current.getTime())) throw new TypeError("Date de cycle invalide.");
  if (!Number.isInteger(cadence) || cadence < 60 || cadence > 10080) throw new RangeError("La cadence doit être comprise entre 60 et 10 080 minutes.");
  const interval = cadence * 60_000;
  return new Date(Math.max(scheduled.getTime() + interval, current.getTime() + interval));
}

export function normalizeLeaseSeconds(value) {
  const seconds = Number(value);
  if (!Number.isInteger(seconds)) return 120;
  return Math.max(30, Math.min(900, seconds));
}

export function normalizeCycleBatchSize(value) {
  const count = Number(value);
  if (!Number.isInteger(count)) return 10;
  return Math.max(1, Math.min(50, count));
}

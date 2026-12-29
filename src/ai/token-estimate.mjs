export function estimateInputTokenUpperBound(input) {
  let serialized;
  try {
    serialized = typeof input === "string" ? input : JSON.stringify(input);
  } catch {
    throw new TypeError("Inference input must be serializable.");
  }
  if (typeof serialized !== "string") throw new TypeError("Inference input must be serializable.");
  // UTF-8 bytes conservatively bound text-token count; extra room covers
  // provider message framing. Provider-reported usage remains authoritative.
  return Math.max(1, Buffer.byteLength(serialized, "utf8") + 64);
}

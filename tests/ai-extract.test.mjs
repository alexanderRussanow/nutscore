import assert from "node:assert/strict";
import test from "node:test";
import { getAIConfig, nutrientFields, validateExtraction } from "../ai-extract.mjs";

const source = {
  productName: "Milk drink", unitBasis: "per100ml", categoryCandidate: "beverage", categoryConfidence: 0.8,
  values: Object.fromEntries(nutrientFields.map(field => [field, field === "energyKj" ? 250 : null])),
  confidence: Object.fromEntries(nutrientFields.map(field => [field, field === "energyKj" ? 0.9 : 0])),
  evidence: Object.fromEntries(nutrientFields.map(field => [field, field === "energyKj" ? "Energy 250 kJ" : null])),
  warnings: []
};

test("AI extraction normalization keeps per-field evidence and bounds confidence", () => {
  const result = validateExtraction({ ...source, confidence: { ...source.confidence, energyKj: 1.4 } });
  assert.equal(result.values.energyKj, 250);
  assert.equal(result.confidence.energyKj, 1);
  assert.equal(result.evidence.energyKj, "Energy 250 kJ");
  assert.equal(result.unitBasis, "per100ml");
});

test("out-of-range model values are discarded with a warning", () => {
  const result = validateExtraction({ ...source, values: { ...source.values, energyKj: 250_000 } });
  assert.equal(result.values.energyKj, null);
  assert.ok(result.warnings.some(warning => warning.includes("outside the supported range")));
});

test("unknown unit basis is rejected instead of guessed", () => {
  assert.throws(() => validateExtraction({ ...source, unitBasis: "perPack" }), /invalid response/);
});

test("provider selection requires a server-side key and supports Google or OpenAI", () => {
  assert.equal(getAIConfig({ AI_PROVIDER: "google" }), null);
  assert.equal(getAIConfig({ AI_PROVIDER: "GOOGLE", GEMINI_API_KEY: "secret" }).provider, "google");
  assert.equal(getAIConfig({ AI_PROVIDER: "openai", OPENAI_API_KEY: "secret" }).provider, "openai");
  assert.equal(getAIConfig({ AI_PROVIDER: "other", OPENAI_API_KEY: "secret" }), null);
});

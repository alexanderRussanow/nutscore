export const nutrientFields = [
  "energyKj", "totalFatG", "saturatedFatG", "sugarsG", "carbohydratesG", "proteinG", "saltG", "fibreG"
];

const limits = { energyKj: 4000, totalFatG: 100, saturatedFatG: 100, sugarsG: 100, carbohydratesG: 100, proteinG: 100, saltG: 100, fibreG: 100 };

const numericProperties = Object.fromEntries(nutrientFields.map(field => [field, { type: ["number", "null"] }]));
const confidenceProperties = Object.fromEntries(nutrientFields.map(field => [field, { type: "number" }]));
const evidenceProperties = Object.fromEntries(nutrientFields.map(field => [field, { type: ["string", "null"] }]));

export const extractionSchema = {
  type: "object",
  properties: {
    productName: { type: ["string", "null"] },
    unitBasis: { type: "string", enum: ["per100g", "per100ml", "perPortion", "unknown"] },
    values: { type: "object", properties: numericProperties, required: nutrientFields, additionalProperties: false },
    confidence: { type: "object", properties: confidenceProperties, required: nutrientFields, additionalProperties: false },
    evidence: { type: "object", properties: evidenceProperties, required: nutrientFields, additionalProperties: false },
    categoryCandidate: { type: ["string", "null"], enum: ["general_food", "cheese", "red_meat", "fats_oils_nuts_seeds", "beverage", null] },
    categoryConfidence: { type: "number" },
    warnings: { type: "array", items: { type: "string" } }
  },
  required: ["productName", "unitBasis", "values", "confidence", "evidence", "categoryCandidate", "categoryConfidence", "warnings"],
  additionalProperties: false
};

const extractionPrompt = `Read only the nutrition declaration shown in this package photo. Return the label values as printed, without calculating, converting, estimating, or filling in missing values. Use null for a value that is absent or unreadable. Determine whether the declaration is per 100 g, per 100 ml, per portion, or unknown. Do not mix values from multiple bases. Include the short visible label text supporting each value and a confidence from 0 to 1 for each field. Suggest a category only when the package makes it clear; the user will confirm it. Do not infer fruit/vegetable/legume percentages from the product name. Warnings should state blur, glare, cropped fields, ambiguous units, or multiple panels. The output must match the JSON schema exactly.`;

export function validateExtraction(value) {
  if (!value || typeof value !== "object" || !["per100g", "per100ml", "perPortion", "unknown"].includes(value.unitBasis)) {
    throw new Error("The label reader returned an invalid response.");
  }
  const categoryValues = ["general_food", "cheese", "red_meat", "fats_oils_nuts_seeds", "beverage"];
  const result = {
    productName: typeof value.productName === "string" ? value.productName.trim().slice(0, 80) : null,
    unitBasis: value.unitBasis,
    values: {}, confidence: {}, evidence: {},
    categoryCandidate: categoryValues.includes(value.categoryCandidate) ? value.categoryCandidate : null,
    categoryConfidence: Number.isFinite(value.categoryConfidence) ? Math.min(1, Math.max(0, value.categoryConfidence)) : 0,
    warnings: Array.isArray(value.warnings) ? value.warnings.filter(item => typeof item === "string").slice(0, 8).map(item => item.slice(0, 180)) : []
  };
  for (const field of nutrientFields) {
    const number = value.values?.[field];
    if (number === null || number === undefined) result.values[field] = null;
    else if (typeof number === "number" && Number.isFinite(number) && number >= 0 && number <= limits[field]) result.values[field] = number;
    else {
      result.values[field] = null;
      result.warnings.push(`${field} was outside the supported range and was ignored.`);
    }
    const confidence = value.confidence?.[field];
    result.confidence[field] = Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0;
    result.evidence[field] = typeof value.evidence?.[field] === "string" ? value.evidence[field].slice(0, 120) : null;
  }
  return result;
}

async function postJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("AI provider request failed", response.status);
    throw new Error("The AI provider could not read this photo. Try a clearer label image.");
  }
  return payload;
}

async function extractWithGoogle(image, mimeType, config) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;
  const payload = await postJson(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: extractionPrompt }, { inline_data: { mime_type: mimeType, data: image.toString("base64") } }] }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: extractionSchema }
    }),
    signal: AbortSignal.timeout(90_000)
  });
  const text = payload.candidates?.[0]?.content?.parts?.map(part => part.text ?? "").join("");
  if (!text) throw new Error("The AI provider returned no readable result.");
  return validateExtraction(JSON.parse(text));
}

async function extractWithOpenAI(image, mimeType, config) {
  const payload = await postJson("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      input: [{ role: "user", content: [
        { type: "input_text", text: extractionPrompt },
        { type: "input_image", image_url: `data:${mimeType};base64,${image.toString("base64")}`, detail: "high" }
      ] }],
      text: { format: { type: "json_schema", name: "nutrition_label_reading", strict: true, schema: extractionSchema } }
    }),
    signal: AbortSignal.timeout(90_000)
  });
  const text = payload.output_text ?? payload.output?.flatMap(item => item.content ?? []).find(part => part.type === "output_text")?.text;
  if (!text) throw new Error("The AI provider returned no readable result.");
  return validateExtraction(JSON.parse(text));
}

export function getAIConfig(env = process.env) {
  const provider = env.AI_PROVIDER?.trim().toLowerCase();
  if (provider === "google") return env.GEMINI_API_KEY ? { provider, apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL || "gemini-3.8-flash" } : null;
  if (provider === "openai") return env.OPENAI_API_KEY ? { provider, apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL || "gpt-6.2-sol" } : null;
  return null;
}

export async function extractLabel(image, mimeType, config = getAIConfig()) {
  if (!config) throw new Error("AI label reading is not configured on the server.");
  if (config.provider === "google") return extractWithGoogle(image, mimeType, config);
  if (config.provider === "openai") return extractWithOpenAI(image, mimeType, config);
  throw new Error("Unsupported AI provider.");
}

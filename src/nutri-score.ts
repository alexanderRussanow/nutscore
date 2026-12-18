import type { Category, Grade, NutritionInput, NutritionResult } from "./types.js";

const VERSION = "nutri-score-2023-reference/0.1.0" as const;
const scoreAt = (value: number, thresholds: readonly number[]) => thresholds.filter(t => value > t).length;
const steps = (limit: number, step: number) => Array.from({ length: limit }, (_, i) => step * (i + 1));
const required: Record<Category, (keyof NutritionInput)[]> = {
  general_food: ["energyKj", "saturatedFatG", "sugarsG", "saltG"], cheese: ["energyKj", "saturatedFatG", "sugarsG", "saltG"],
  red_meat: ["energyKj", "saturatedFatG", "sugarsG", "saltG"], fats_oils_nuts_seeds: ["totalFatG", "saturatedFatG", "sugarsG", "saltG"],
  beverage: ["energyKj", "saturatedFatG", "sugarsG", "saltG"]
};
const names: Record<string, string> = { energyKj: "Energy", totalFatG: "Total fat", saturatedFatG: "Saturated fat", sugarsG: "Sugars", carbohydratesG: "Carbohydrates", proteinG: "Protein", saltG: "Salt", fibreG: "Fibre", fruitVegetableLegumePercent: "Fruit, vegetable and legume share" };
const ranges: Record<string, number> = { energyKj: 4000, totalFatG: 100, saturatedFatG: 100, sugarsG: 100, carbohydratesG: 100, proteinG: 100, saltG: 100, fibreG: 100, fruitVegetableLegumePercent: 100 };
function grade(category: Category, raw: number): Grade {
  if (category === "beverage") return raw <= 2 ? "B" : raw <= 6 ? "C" : raw <= 9 ? "D" : "E";
  if (category === "fats_oils_nuts_seeds") return raw <= -6 ? "A" : raw <= 2 ? "B" : raw <= 10 ? "C" : raw <= 18 ? "D" : "E";
  return raw <= 0 ? "A" : raw <= 2 ? "B" : raw <= 10 ? "C" : raw <= 18 ? "D" : "E";
}
const bandAnchor: Record<Grade, number> = { A: 95, B: 82, C: 67, D: 50, E: 20 };

export function calculateNutrition(input: NutritionInput): NutritionResult {
  const errors: string[] = [];
  const explanations: string[] = [];
  const categories: Category[] = ["general_food", "cheese", "red_meat", "fats_oils_nuts_seeds", "beverage"];
  if (!categories.includes(input.category)) return { status: "insufficient_data", category: input.category, explanations: [], errors: ["Unknown product category."], algorithmVersion: VERSION };
  if (input.category === "beverage" && input.isWater === true) return { status: "verified", category: input.category, rawScore: 0, grade: "A", score100: bandAnchor.A, negativePoints: {}, positivePoints: {}, explanations: ["Water receives the dedicated beverage grade A."], errors: [], algorithmVersion: VERSION };
  const record = input as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "number" && (!Number.isFinite(value) || value < 0 || value > (ranges[key] ?? Infinity))) errors.push(`${names[key] ?? key} must be a finite value within its valid range.`);
  }
  for (const field of ["containsNonNutritiveSweetener", "isWater"]) if (record[field] !== undefined && typeof record[field] !== "boolean") errors.push(`${field} must be true or false.`);
  if (input.saturatedFatG !== undefined && input.totalFatG !== undefined && input.saturatedFatG > input.totalFatG) errors.push("Saturated fat cannot exceed total fat.");
  if (input.sugarsG !== undefined && input.carbohydratesG !== undefined && input.sugarsG > input.carbohydratesG) errors.push("Sugars cannot exceed carbohydrates.");
  const missing = required[input.category].filter(field => typeof record[field] !== "number");
  if (input.category !== "beverage" && input.fibreG === undefined) explanations.push("Fibre is not provided; fibre points are unknown, not zero.");
  if (input.fruitVegetableLegumePercent === undefined) explanations.push("Fruit, vegetable and legume share is not provided; related points are unknown, not zero.");
  if (errors.length || missing.length) return { status: "insufficient_data", category: input.category, explanations, errors: [...errors, ...missing.map(k => `${names[String(k)] ?? String(k)} is required for this category.`)], algorithmVersion: VERSION };

  const isDrink = input.category === "beverage";
  const n: Record<string, number> = {};
  if (input.category === "fats_oils_nuts_seeds") {
    const saturatedEnergy = input.saturatedFatG! * 37;
    n.energyFromSaturatedFat = scoreAt(saturatedEnergy, steps(10, 120));
    n.saturatedFatRatio = scoreAt(input.saturatedFatG! / input.totalFatG! * 100, [10,16,22,28,34,40,46,52,58,64]);
  } else if (isDrink) {
    n.energy = scoreAt(input.energyKj!, [30,90,150,210,240,270,300,330,360,390]);
    n.saturatedFat = scoreAt(input.saturatedFatG!, steps(10, 1));
    n.sugars = scoreAt(input.sugarsG!, [0.5,2,3.5,5,6,7,8,9,10,11]);
  } else {
    n.energy = scoreAt(input.energyKj!, steps(10, 335));
    n.saturatedFat = scoreAt(input.saturatedFatG!, steps(10, 1));
    n.sugars = scoreAt(input.sugarsG!, [3.4,6.8,10,14,17,20,24,27,31,34,37,41,44,48,51]);
  }
  if (!isDrink) { /* General and fats use the same sugar/salt scales. */ }
  if (input.category === "fats_oils_nuts_seeds" || isDrink) {
    // Both special categories retain the updated general-food salt thresholds.
    n.salt = scoreAt(input.saltG!, steps(20, 0.2));
    if (input.category === "fats_oils_nuts_seeds") n.sugars = scoreAt(input.sugarsG!, [3.4,6.8,10,14,17,20,24,27,31,34,37,41,44,48,51]);
  } else n.salt = scoreAt(input.saltG!, steps(20, 0.2));
  if (isDrink && input.containsNonNutritiveSweetener) n.nonNutritiveSweetener = 4;
  const N = Object.values(n).reduce((a,b) => a+b, 0);

  const p: Record<string, number> = {};
  if (input.fibreG !== undefined) p.fibre = scoreAt(input.fibreG, [3,4.1,5.2,6.3,7.4]);
  if (input.fruitVegetableLegumePercent !== undefined) {
    const share = input.fruitVegetableLegumePercent;
    p.fruitVegetableLegume = isDrink ? (share > 80 ? 6 : share > 60 ? 4 : share > 40 ? 2 : 0) : (share > 80 ? 5 : share > 60 ? 2 : share > 40 ? 1 : 0);
  }
  if (input.proteinG !== undefined && input.category !== "beverage") p.protein = scoreAt(input.proteinG, [2.4,4.8,7.2,9.6,12,14,17]);
  if (input.category === "red_meat" && p.protein !== undefined) p.protein = Math.min(2, p.protein);
  if (isDrink) {
    if (input.proteinG !== undefined) p.protein = scoreAt(input.proteinG, [1.2,1.5,1.8,2.1,2.4,2.7,3]);
  }
  const P = Object.values(p).reduce((a,b) => a+b, 0);
  let raw: number;
  if (isDrink) raw = N - P;
  else if (input.category === "fats_oils_nuts_seeds") raw = N >= 7 ? N - (p.fibre ?? 0) - (p.fruitVegetableLegume ?? 0) : N - P;
  else if (input.category === "cheese") raw = N - P;
  else if (N < 11 || (p.fruitVegetableLegume ?? 0) >= 5) raw = N - P;
  else raw = N - (p.fibre ?? 0) - (p.fruitVegetableLegume ?? 0);
  const resultGrade = grade(input.category, raw);
  const optionalUnknown = input.fibreG === undefined || input.fruitVegetableLegumePercent === undefined || (input.category !== "beverage" && input.proteinG === undefined);
  explanations.push(`Nutri-Score 2023 category rules: N=${N}, P=${P}, raw score=${raw}${optionalUnknown ? " (partial: unavailable optional components were not scored)" : ""}.`);
  explanations.push(`Display score ${bandAnchor[resultGrade]}/100 is the fixed anchor for grade ${resultGrade}; it is an ordinal product display, not a health-risk estimate.`);
  return { status: optionalUnknown ? "provisional" : "verified", category: input.category, rawScore: raw, grade: resultGrade, score100: bandAnchor[resultGrade], negativePoints: n, positivePoints: p, explanations, errors: [], algorithmVersion: VERSION };
}

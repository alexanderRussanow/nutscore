import assert from "node:assert/strict";
import test from "node:test";
import { calculateNutrition } from "../dist/nutri-score.js";

const fixtures = {
  plainYogurt: { category: "general_food", energyKj: 250, totalFatG: 1.5, saturatedFatG: 1, sugarsG: 4, carbohydratesG: 4, proteinG: 10, saltG: 0.1, fibreG: 0, fruitVegetableLegumePercent: 0 },
  wholegrainBread: { category: "general_food", energyKj: 1000, totalFatG: 2, saturatedFatG: 0.5, sugarsG: 4, carbohydratesG: 40, proteinG: 9, saltG: 1.2, fibreG: 7, fruitVegetableLegumePercent: 0 },
  cola: { category: "beverage", energyKj: 180, saturatedFatG: 0, sugarsG: 10.6, saltG: 0, proteinG: 0, fibreG: 0, fruitVegetableLegumePercent: 0 },
  dietCola: { category: "beverage", energyKj: 2, saturatedFatG: 0, sugarsG: 0, saltG: 0, proteinG: 0, fibreG: 0, fruitVegetableLegumePercent: 0, containsNonNutritiveSweetener: true },
  oliveOil: { category: "fats_oils_nuts_seeds", energyKj: 3700, totalFatG: 100, saturatedFatG: 14, sugarsG: 0, carbohydratesG: 0, proteinG: 0, saltG: 0, fibreG: 0, fruitVegetableLegumePercent: 100 },
  cheddar: { category: "cheese", energyKj: 1700, totalFatG: 34, saturatedFatG: 21, sugarsG: 0.5, carbohydratesG: 1.3, proteinG: 25, saltG: 1.8, fibreG: 0, fruitVegetableLegumePercent: 0 },
  beef: { category: "red_meat", energyKj: 900, totalFatG: 10, saturatedFatG: 4, sugarsG: 0, carbohydratesG: 0, proteinG: 21, saltG: 0.2, fibreG: 0, fruitVegetableLegumePercent: 0 },
  water: { category: "beverage", isWater: true }
};

test("representative EU packaged foods use their category rules", () => {
  assert.deepEqual([calculateNutrition(fixtures.plainYogurt).rawScore, calculateNutrition(fixtures.plainYogurt).grade], [-3, "A"]);
  assert.deepEqual([calculateNutrition(fixtures.wholegrainBread).rawScore, calculateNutrition(fixtures.wholegrainBread).grade], [1, "B"]);
  assert.deepEqual([calculateNutrition(fixtures.cola).rawScore, calculateNutrition(fixtures.cola).grade], [12, "E"]);
  assert.deepEqual([calculateNutrition(fixtures.oliveOil).rawScore, calculateNutrition(fixtures.oliveOil).grade], [0, "B"]);
  assert.equal(calculateNutrition(fixtures.cheddar).category, "cheese");
  assert.equal(calculateNutrition(fixtures.beef).positivePoints.protein, 2);
  assert.deepEqual([calculateNutrition(fixtures.water).grade, calculateNutrition(fixtures.water).score100], ["A", 95]);
});

test("beverage sweetener penalty is explicit", () => {
  const result = calculateNutrition(fixtures.dietCola);
  assert.equal(result.negativePoints.nonNutritiveSweetener, 4);
  assert.equal(result.grade, "C");
});

test("missing mandatory scoring fields produce insufficient data", () => {
  assert.equal(calculateNutrition({ category: "general_food", energyKj: 100, saltG: 0 }).status, "insufficient_data");
});

test("missing optional fibre is provisional and identified as partial", () => {
  const result = calculateNutrition({ category: "general_food", energyKj: 100, totalFatG: 1, saturatedFatG: 0, sugarsG: 0, carbohydratesG: 0, proteinG: 0, saltG: 0 });
  assert.equal(result.status, "provisional");
  assert.ok(result.explanations.some(text => text.includes("partial")));
});

test("missing beverage protein is also provisional", () => {
  const { proteinG, ...incomplete } = fixtures.cola;
  assert.equal(calculateNutrition(incomplete).status, "provisional");
});

test("contradictory nutrient values are rejected", () => {
  const result = calculateNutrition({ ...fixtures.plainYogurt, saturatedFatG: 2, totalFatG: 1, sugarsG: 8 });
  assert.equal(result.status, "insufficient_data");
  assert.ok(result.errors.includes("Saturated fat cannot exceed total fat."));
  assert.ok(result.errors.includes("Sugars cannot exceed carbohydrates."));
});

test("non-finite, negative, and out-of-range values are rejected", () => {
  const result = calculateNutrition({ ...fixtures.plainYogurt, energyKj: Number.NaN, saltG: -1, fruitVegetableLegumePercent: 101 });
  assert.equal(result.errors.length, 3);
});

test("beverage 2023 threshold tables include saturated fat and discrete fruit-share points", () => {
  const result = calculateNutrition({ category: "beverage", energyKj: 30, saturatedFatG: 1, sugarsG: 0.5, saltG: 0.2, proteinG: 0, fibreG: 0, fruitVegetableLegumePercent: 41 });
  assert.deepEqual(result.negativePoints, { energy: 0, saturatedFat: 0, sugars: 0, salt: 0 });
  assert.equal(result.positivePoints.fruitVegetableLegume, 2);
});

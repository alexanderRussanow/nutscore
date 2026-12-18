import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { calculateNutrition } from "../dist/nutri-score.js";

const profileFixtures = JSON.parse(readFileSync(new URL("./fixtures/eu-packaged-food-profiles.json", import.meta.url), "utf8"));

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
  assert.equal(calculateNutrition(fixtures.plainYogurt).algorithmVersion, "nutri-score-2023-reference/0.1.2");
  assert.deepEqual([calculateNutrition(fixtures.wholegrainBread).rawScore, calculateNutrition(fixtures.wholegrainBread).grade], [1, "B"]);
  assert.deepEqual([calculateNutrition(fixtures.cola).rawScore, calculateNutrition(fixtures.cola).grade], [12, "E"]);
  assert.deepEqual([calculateNutrition(fixtures.oliveOil).rawScore, calculateNutrition(fixtures.oliveOil).grade], [0, "B"]);
  assert.equal(calculateNutrition(fixtures.cheddar).category, "cheese");
  assert.equal(calculateNutrition(fixtures.beef).positivePoints.protein, 2);
  assert.deepEqual([calculateNutrition(fixtures.water).grade, calculateNutrition(fixtures.water).score100], ["A", 95]);
});

test("illustrative EU label-shaped profiles match documented expected results", () => {
  for (const fixture of profileFixtures) {
    const result = calculateNutrition({ category: fixture.category, ...fixture.input });
    assert.deepEqual(
      { rawScore: result.rawScore, grade: result.grade, status: result.status },
      fixture.expected,
      fixture.id
    );
  }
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

test("fat-category saturated-fat ratio thresholds are inclusive", () => {
  const pointsAtRatio = ratio => calculateNutrition({
    category: "fats_oils_nuts_seeds", totalFatG: 100, saturatedFatG: ratio,
    sugarsG: 0, saltG: 0, proteinG: 0, fibreG: 0, fruitVegetableLegumePercent: 0
  }).negativePoints.saturatedFatRatio;
  assert.deepEqual([pointsAtRatio(9.99), pointsAtRatio(10), pointsAtRatio(16), pointsAtRatio(64)], [0, 1, 2, 10]);
});

test("high-negative-point rules differ correctly for general foods, cheese, and fats", () => {
  const general = calculateNutrition({ ...fixtures.wholegrainBread, energyKj: 4000, saturatedFatG: 8.1, totalFatG: 10, sugarsG: 0, saltG: 0, proteinG: 0, fibreG: 0 });
  assert.equal(general.rawScore, 18);
  const cheese = calculateNutrition({ ...generalInput(4000, 10, 0), category: "cheese", proteinG: 21 });
  assert.equal(cheese.rawScore, 12); // N=19 minus all 7 cheese protein points.
  const oil = calculateNutrition({ category: "fats_oils_nuts_seeds", totalFatG: 100, saturatedFatG: 4, sugarsG: 34.1, saltG: 0, proteinG: 21, fibreG: 0, fruitVegetableLegumePercent: 0 });
  assert.equal(oil.rawScore, 11); // N>=7 excludes protein points.
});

test("2023 general-food formula excludes protein whenever N is at least 11", () => {
  const result = calculateNutrition({
    ...generalInput(4000, 1.1, 0), proteinG: 21, fibreG: 7.5, fruitVegetableLegumePercent: 81
  });
  assert.equal(result.negativePoints.energy + result.negativePoints.saturatedFat, 11);
  assert.equal(result.positivePoints.protein, 7);
  assert.equal(result.positivePoints.fibre, 5);
  assert.equal(result.positivePoints.fruitVegetableLegume, 5);
  assert.equal(result.rawScore, 1); // N - fibre - fruit/vegetable/legume; protein is excluded.
});

test("official threshold boundaries are exclusive for general food and beverage components", () => {
  const general = value => calculateNutrition({
    category: "general_food", energyKj: 335, saturatedFatG: 1, sugarsG: value,
    saltG: 0.2, proteinG: 0, fibreG: 0, fruitVegetableLegumePercent: 0
  }).negativePoints.sugars;
  const drink = (field, value) => calculateNutrition({
    category: "beverage", energyKj: field === "energyKj" ? value : 30,
    saturatedFatG: 1, sugarsG: field === "sugarsG" ? value : 0.5,
    saltG: 0.2, proteinG: 0, fibreG: 0, fruitVegetableLegumePercent: 0
  }).negativePoints[field === "energyKj" ? "energy" : "sugars"];
  assert.deepEqual([general(3.4), general(3.41), drink("energyKj", 30), drink("energyKj", 30.01), drink("sugarsG", 0.5), drink("sugarsG", 0.51)], [0, 1, 0, 1, 0, 1]);
});

test("every general-food negative-point threshold changes only above the published boundary", () => {
  const cases = [
    ["energy", [335,670,1005,1340,1675,2010,2345,2680,3015,3350], value => ({ energyKj: value })],
    ["saturatedFat", [1,2,3,4,5,6,7,8,9,10], value => ({ saturatedFatG: value })],
    ["sugars", [3.4,6.8,10,14,17,20,24,27,31,34,37,41,44,48,51], value => ({ sugarsG: value })],
    ["salt", [.2,.4,.6,.8,1,1.2,1.4,1.6,1.8,2,2.2,2.4,2.6,2.8,3,3.2,3.4,3.6,3.8,4], value => ({ saltG: value })]
  ];
  for (const [component, thresholds, makeInput] of cases) {
    const points = value => calculateNutrition({ category: "general_food", energyKj: 0, saturatedFatG: 0, sugarsG: 0, saltG: 0, ...makeInput(value) }).negativePoints[component];
    for (let index = 0; index < thresholds.length; index++) {
      assert.equal(points(thresholds[index]), index, `${component} at ${thresholds[index]}`);
      assert.equal(points(thresholds[index] + 0.0001), index + 1, `${component} just above ${thresholds[index]}`);
    }
  }
});

test("every beverage negative-point threshold changes only above the published boundary", () => {
  const cases = [
    ["energy", [30,90,150,210,240,270,300,330,360,390], "energyKj"],
    ["sugars", [.5,2,3.5,5,6,7,8,9,10,11], "sugarsG"],
    ["saturatedFat", [1,2,3,4,5,6,7,8,9,10], "saturatedFatG"],
    ["salt", [.2,.4,.6,.8,1,1.2,1.4,1.6,1.8,2,2.2,2.4,2.6,2.8,3,3.2,3.4,3.6,3.8,4], "saltG"]
  ];
  for (const [component, thresholds, field] of cases) {
    const points = value => calculateNutrition({ category: "beverage", energyKj: 0, saturatedFatG: 0, sugarsG: 0, saltG: 0, [field]: value }).negativePoints[component];
    for (let index = 0; index < thresholds.length; index++) {
      assert.equal(points(thresholds[index]), index, `${component} at ${thresholds[index]}`);
      assert.equal(points(thresholds[index] + 0.0001), index + 1, `${component} just above ${thresholds[index]}`);
    }
  }
});

function generalInput(energyKj, saturatedFatG, sugarsG) {
  return { category: "general_food", energyKj, totalFatG: Math.max(saturatedFatG, 10), saturatedFatG, sugarsG, carbohydratesG: 100, saltG: 0, proteinG: 0, fibreG: 0, fruitVegetableLegumePercent: 0 };
}

test("general-food grade transitions and display anchors are explicit", () => {
  const cases = [
    [generalInput(335, 0, 0), 0, "A", 95],
    [generalInput(336, 0, 0), 1, "B", 82],
    [generalInput(1006, 0, 0), 3, "C", 67],
    [generalInput(3351, 1.1, 0), 11, "D", 50],
    [generalInput(4000, 9.1, 0), 19, "E", 20]
  ];
  for (const [input, raw, expectedGrade, anchor] of cases) {
    const result = calculateNutrition(input);
    assert.deepEqual([result.rawScore, result.grade, result.score100], [raw, expectedGrade, anchor]);
  }
});

test("NOVA or processing is not inferred by the nutrition engine", () => {
  const result = calculateNutrition(fixtures.plainYogurt);
  assert.equal("nova" in result, false);
});

export type Category = "general_food" | "cheese" | "red_meat" | "fats_oils_nuts_seeds" | "beverage";
export type Grade = "A" | "B" | "C" | "D" | "E";
export type DataStatus = "verified" | "provisional" | "insufficient_data";

/** Values are declared per 100 g, except beverages per 100 ml. Missing is unknown, never zero. */
export interface NutritionInput {
  category: Category;
  energyKj?: number;
  totalFatG?: number;
  saturatedFatG?: number;
  sugarsG?: number;
  carbohydratesG?: number;
  proteinG?: number;
  saltG?: number;
  fibreG?: number;
  fruitVegetableLegumePercent?: number;
  containsNonNutritiveSweetener?: boolean;
  isWater?: boolean;
}

export interface NutritionResult {
  status: DataStatus;
  category: Category;
  rawScore?: number;
  grade?: Grade;
  /** Grade anchor on the product's five-band 0–100 display, not a medical measure. */
  score100?: number;
  negativePoints?: Record<string, number>;
  positivePoints?: Record<string, number>;
  explanations: string[];
  errors: string[];
  algorithmVersion: "nutri-score-2023-reference/0.1.0";
}

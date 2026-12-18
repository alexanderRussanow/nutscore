# Nutrition Scanner — Nutrition Engine

An English-first EU packaged-food nutrition scanner. The mobile-first PWA can capture or choose a label photo, ask a configured Google or OpenAI vision model for draft field values, and pass user-reviewed values to the local deterministic nutrition engine.

## Scope

- Implements the published Nutri-Score 2023 reference point method for general foods, cheese, red meat, fats/oils/nuts/seeds, and beverages.
- Returns the category, component points, raw score, grade, status, calculation explanations, and algorithm version.
- Keeps NOVA and ingredient interpretation outside the nutrition formula. They are not inferred by this engine.
- Provides a mobile-first PWA with live camera capture, image selection, and on-device preview. Photos are sent to the configured AI provider only after the user taps **Read label with AI**.
- Saves confirmed product values only after an explicit action, in this device's IndexedDB. Photos are not stored in product history.
- Records the accepted architectural decisions and implementation sequence in [`docs/adr/`](docs/adr/) and [`docs/PLAN.md`](docs/PLAN.md).
- Documents the Google/OpenAI provider adapter and AI review boundary in [`docs/AI-INTEGRATION.md`](docs/AI-INTEGRATION.md).
- Documents the official-method cross-check, known formula correction, fixture provenance, and remaining calculator parity work in [`docs/METHOD-VALIDATION.md`](docs/METHOD-VALIDATION.md).
- Uses packaged-food examples representative of EU labels (yogurt, wholegrain bread, cola, olive oil, cheese, and beef). Fixture values are illustrative, not product claims.

## Important distinction: reference grade and app score

The category grade `A–E` and raw score follow the reference algorithm. `score100` is the agreed five-band product-display scale, represented here by fixed grade anchors (`A 95`, `B 82`, `C 67`, `D 50`, `E 20`). It is a transparent, ordinal UI mapping. It is **not** a scientifically calibrated 0–100 nutrition scale, health-risk estimate, or a finer ranking within each grade. The five bands/anchors require product validation before being presented as a validated consumer health metric.

This project is independent and is not an official Nutri-Score service. It does not use or reproduce the official Nutri-Score logo. Category selection and the ingredient-based fruit/vegetable/legume share must be supplied correctly by a future product layer; this library does not classify products from photos or text.

## Methodology summary

All inputs are per 100 g, except beverages per 100 ml. Missing fields are unknown, never treated as measured zero. The engine scores unfavorable component `N`, favorable component `P`, and combines them using category-specific rules from the reference method.

- **General foods:** energy, saturated fat, sugars and salt form `N`; fibre, protein and fruit/vegetable/legume share form `P`. When `N ≥ 11`, protein is excluded.
- **Cheese:** uses the general-food component tables; cheese is exempt from the `N ≥ 11` protein exclusion.
- **Red meat:** general-food method, with protein points capped at 2.
- **Fats, oils, nuts and seeds:** energy is replaced by energy from saturated fat (`saturated fat g × 37 kJ`), saturated fat points use the saturated-fat/total-fat ratio, and protein is excluded when `N ≥ 7`.
- **Beverages:** distinct energy and sugar thresholds, saturated fat and salt components, protein/fibre/fruit-vegetable-legume positive components, and category grade rules, plus 4 unfavorable points when a non-nutritive sweetener is present. Water has the dedicated A grade.

The implementation tables and category boundaries are versioned in source and trace back to the official 2023 method documents linked below. A rules update must change the algorithm version and tests.

## Data statuses and validation

- `verified`: the scoring inputs used for this calculation are present and pass basic internal validation. This does not independently verify the label, OCR, manufacturer, or database source.
- `provisional`: the score can be partially calculated, but an optional scoring component (protein, fibre, or ingredient-derived share) is missing. The response calls this partial; the omitted component is not asserted to be zero.
- `insufficient_data`: a category-required scoring input is missing, a value is non-finite/out of range, or label fields contradict one another (for example saturated fat exceeds total fat).

All nutrient amounts must be finite and non-negative. Current broad upper bounds catch likely unit errors; they are validation guards, not legal label tolerances. More precise checks against EU rounding and tolerance guidance belong in a data-ingestion layer.

## Limitations

- This engine is not medical advice and does not determine whether a product is healthy for an individual.
- Reference-method grades compare products according to category rules; they do not represent meal quality, portion size, dietary pattern, allergies, or personal needs.
- Category assignment, qualifying ingredients, and the ingredient-derived percentage are not inferred here. Incorrect classification can change a result materially.
- A missing optional field yields a partial provisional calculation. Downstream UI must display its status and avoid presenting it as final.
- `verified` currently means internally complete and valid input only, not verified provenance. Saved manual entries record source, timestamp, and user confirmation; future OCR must also record confidence and evidence for each field.
- Saved products remain on this device only. They are not synced and can be removed by clearing this browser's storage.
- AI image reading requires a server-side provider key and network access. The photo reader proposes fields; it does not calculate the nutrition score.
- NOVA requires ingredient and processing evidence. It is deliberately absent from the Nutrition Score.
- The fixed 0–100 anchors communicate grade bands only; they do not imply fine-grained precision.

## Setup

Requires Node.js 18+.

```sh
npm install
npm run build
npm start
npm test
npm run typecheck
```

To enable photo reading locally, copy `.env.example` to `.env`, choose `AI_PROVIDER=google` or `AI_PROVIDER=openai`, and add the matching API key to that local file. Never commit `.env`. Without a provider key, camera capture, preview, manual entry, scoring, and local history still work; AI reading stays disabled.

Open `http://localhost:4173` after starting the local server. On Android Chrome, use the browser menu's **Install app** action after deploying to an HTTPS address. Camera access requires a secure context; localhost works for desktop development, but a phone needs the deployed HTTPS address. After its first load, the PWA shell and local history work offline; AI reading requires a network connection.

Use the library:

```ts
import { calculateNutrition } from "./src/nutri-score.js";

const result = calculateNutrition({
  category: "general_food",
  energyKj: 1000,
  totalFatG: 2,
  saturatedFatG: 0.5,
  sugarsG: 4,
  carbohydratesG: 40,
  proteinG: 9,
  saltG: 1.2,
  fibreG: 7,
  fruitVegetableLegumePercent: 0
});
```

## Primary references

- [Santé publique France — Nutri-Score FAQ, updated algorithm (English PDF)](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/FAQ-updatedAlgo-V11.pdf)
- [Official conditions of use and calculation tables (English, 22 December 2023 PDF)](https://www.health.belgium.be/sites/default/files/uploads/fields/fpshealth_theme_file/22122023cou_en.pdf)
- [Santé publique France — beverage algorithm update report (2023 PDF)](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/Update%20report%20beverages_31%2001%202023-VOTED.pdf)

## Next slices

1. Enable and manually run the prepared GitHub Pages workflow for a public HTTPS camera/manual-scoring preview; see [hosting notes](docs/HOSTING.md).
2. Deploy the Node server separately with provider credentials kept in host environment secrets to enable AI label reading.
3. Expand reference fixtures and independently cross-check categories and thresholds against official worked examples.
4. Add barcode lookup after the data contract and hosting path are stable.

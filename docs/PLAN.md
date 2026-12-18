# Nutrition Scanner — application plan

## Product direction

- **Audience:** Adults shopping for packaged food in the EU.
- **Default language:** English. Label recognition may support other EU languages later.
- **First device target:** Android-friendly, installable PWA.
- **Nutrition method:** Deterministic, category-specific Nutri-Score 2023 reference calculations with transparent points and data status.
- **Separate analysis:** NOVA and ingredient insights never alter the nutrition score.

## Milestones

### 1. Nutrition Engine — complete

- Implement category rules for general foods, cheese, red meat, fats/oils/nuts/seeds, beverages, and water.
- Return raw points, grade, five-band display anchor, explanations, data status, and algorithm version.
- Reject invalid values and identify incomplete optional inputs as provisional.
- Keep NOVA outside the calculation.

### 2. Reference fixtures and continuous checks — complete

- Cover yogurt, wholegrain bread, cola, olive oil, cheese, beef, sweetened drinks, and water.
- Cover threshold boundaries, category exceptions, missing data, contradictory values, and grade mapping.
- Run tests, type checking, and dependency audit in GitHub Actions for pushes and pull requests.

### 3. Manual-entry PWA shell — implemented prototype

- English, mobile-first nutrition form with category-aware required fields.
- Show grade, display-band anchor, raw score, component points, and data-quality status.
- Support install metadata and offline caching of the app shell.
- Save products only after an explicit user action, in device-local IndexedDB.
- Show saved history and support editing/deleting products while offline.

### 4. Method validation and product data contracts — in progress

- Cross-check the 2023 category tables and negative-point boundaries against Santé publique France's official English Q&A — threshold test coverage added.
- Correct the general-food protein rule for N ≥ 11 against the 2023 Q&A.
- Add illustrative EU label-shaped profiles in [`tests/fixtures/eu-packaged-food-profiles.json`](../tests/fixtures/eu-packaged-food-profiles.json). These are synthetic inputs, not verified market-label claims.
- Still needed: compare outputs against the official calculator workbook and add source-attributed real/official worked examples with market, label date, category rationale, and expected result.
- Define confidence, provenance, user confirmation, and correction fields before OCR or catalogue results enter the engine.
- Review exact category assignment and ingredient-derived fruit/vegetable/legume calculations.

### 5. Barcode catalogue integration — planned

- Add Open Food Facts lookup behind a small adapter.
- Preserve the source and retrieval timestamp for each returned value.
- Validate catalogue data through the engine's existing rules and keep missing values explicit.
- Allow the user to confirm or correct a product match and nutrition panel.
- Decide whether an optional account/cloud sync is needed; local device storage is the current default.

### 6. Camera and AI label reading — implemented locally

- Capture a photo with the live camera or image picker, preview and replace it.
- Offer Google or OpenAI via one server-side adapter; one provider is selected in server environment settings.
- Extract label fields with per-field confidence, evidence, and unit basis.
- Require user review of values and category/unit match before scoring.
- Keep image files out of local product history and provider secrets off the PWA.
- Camera works from a secure context; the live camera still needs browser permission and HTTPS on a phone.
- AI adapters are implemented, but extraction requires a provider key in the Node server environment. A production Node host is not configured.

### 7. Ingredient insights and NOVA — planned

- Treat allergen declarations, ingredient observations, and NOVA as separate outputs.
- Do not label an ingredient or additive as harmful based only on its presence.
- Track evidence and confidence for every interpretation.

### 8. Release hardening — planned

- Check accessibility, keyboard use, small-screen layout, offline behavior, and Android installation.
- Add privacy and data-retention decisions before adding accounts, analytics, or cloud sync.
- Review localization, legal wording, and any official-label/trademark constraints before public launch.

## Current prototype boundary

The app is currently a camera/manual-entry PWA connected to the engine, with optional device-local product history and Google/OpenAI server adapters. Actual AI reading requires a server key and a hosted HTTPS deployment. It has no barcode catalogue, account, cloud sync, personalized health advice, or automatic NOVA classification.

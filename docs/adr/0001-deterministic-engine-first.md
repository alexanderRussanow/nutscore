# ADR 0001: Build a deterministic nutrition engine first

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

The product will read EU packaged-food labels and eventually combine label data with barcode lookup, camera/OCR, ingredient analysis, and a mobile interface. If the scoring rules are mixed into those systems, results become difficult to reproduce or explain.

## Decision

Keep nutrition calculations in a standalone TypeScript module. Use the published Nutri-Score 2023 category-specific point rules as the calculation reference, expose component points and the raw category score, and version every behavior change. Make the agreed five-band 0–100 number a separate fixed grade anchor; describe it as an unvalidated ordinal UI scale.

Keep NOVA classification, allergens, and ingredient commentary outside the nutrition score. The engine receives a category and any ingredient-derived fruit/vegetable/legume share as explicit inputs; it does not guess either from product text.

## Consequences

- UI, barcode, and OCR layers call the same pure calculation function.
- Calculations can be tested using hand-reviewed fixtures without network services.
- The 0–100 display is useful for a prototype but must not be presented as a calibrated health measure.
- Category assignment and ingredient percentages need provenance and confidence in a later data layer.
- The reference method's attribution/logo rules and trademark use remain outside this independent implementation.

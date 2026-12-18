# Nutri-Score 2023 method validation

## Authoritative references

- Santé publique France, [Scientific and technical Q&A: Updated algorithm (Nutri-Score 2023)](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/FAQ-updatedAlgo-V11.pdf), English PDF. The relevant sections are “Calculation methods for the updated algorithm” (PDF pp. 26–32): Tables 5–10 cover negative and positive points for general foods, fats, and beverages; pp. 28–30 specify the score-combination rules; p. 32 specifies grade bands.
- Santé publique France, [Nutri-Score landing page and official calculators](https://www.santepubliquefrance.fr/en/nutrition-and-physical-activity/nutri-score). The page links the official updated-algorithm spreadsheet calculator.

## Formula cross-check

The TypeScript engine's threshold arrays and exclusive/inclusive comparisons have been checked against the tables in the official Q&A. Automated tests probe each published negative-component threshold at the exact boundary and immediately above it for general foods and beverages. Existing tests cover fat-category saturated-fat ratio boundaries, grade bands, category-specific caps, incomplete data, and validation errors.

This review found and corrected one mismatch in the 2023 formula. For general foods with N ≥ 11, 2023 subtracts fibre and fruit/vegetable/legume points and excludes protein points. A former special case that restored protein points when fruit/vegetable/legume points reached five was removed. That exception appears in the original-method discussion earlier in the FAQ but not in the updated 2023 rule. Cheese always subtracts all P points. Fats use the corresponding N ≥ 7 rule, and beverages subtract all P points.

The 2023 threshold tables use the declared per-100 g or per-100 ml values without an additional algorithm-specific rounding step. Exact nutrient values and input provenance remain the caller's responsibility.

## Fixture provenance and limits

`tests/fixtures/eu-packaged-food-profiles.json` adds six EU-style label-shaped profiles. Their nutrient values are illustrative synthetic inputs chosen to exercise category rules; they are not transcribed from named commercial products and are not represented as official worked examples. Expected scores are locked to the documented 2023 component tables and independently reviewable arithmetic in the tests.

The repository does not yet claim parity with every output of Santé publique France's spreadsheet calculator. That remains an explicit follow-up: compare a reviewed, source-attributed set of real/official calculator cases, record workbook version and case provenance, and add each verified input/output as a regression fixture before expanding barcode ingestion.

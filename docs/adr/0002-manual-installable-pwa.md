# ADR 0002: Start with a manual-entry installable PWA

- **Status:** Superseded by [ADR 0003](0003-local-storage-and-ai-boundary.md)
- **Date:** 2026-12-18

## Context

The initial product target is an English-language experience for EU packaged foods, usable on Android. Barcode and camera features depend on reliable nutrition data contracts, product classification, and understandable handling of uncertain OCR.

## Decision

Build a mobile-first PWA shell first and let users enter label values manually. Run the deterministic engine locally in the browser. Cache only the application shell for offline use; do not persist or upload entered product values. Defer barcode lookup and camera/OCR until data provenance and review flows are designed.

## Consequences

- The same interface can be installed on Android without an initial native app build.
- Users can explore the scoring logic before integrations are available.
- Manual entry is not a scanner; the UI states that camera and barcode support are future work.
- Offline mode means the cached app shell and engine are available; it does not add a product catalogue.
- No entered values survive the browser session.

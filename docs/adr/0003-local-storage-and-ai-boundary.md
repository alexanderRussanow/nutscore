# ADR 0003: Local-first product history and a provider-neutral AI boundary

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

The app must be useful when installed on a phone, including offline. The prior PWA prototype deliberately did not persist product values. AI-assisted label reading is desired, but the AI provider, hosting, cloud database, and account model have not been selected. Shipping a provider key in browser code would expose it to every app user.

## Decision

- Save a product only after an explicit user action. Store its label values, category, calculation result, source, confirmation status, and timestamp in IndexedDB on that device.
- Keep the nutrition engine local and deterministic. Local product history does not require an account or network connection.
- Do not sync product records to a cloud database yet. A cloud sync layer can be added later without changing the local store or calculation engine.
- Keep AI behind a provider-neutral label extraction contract. The model may suggest values and confidence; the user reviews and confirms them; validation and the deterministic engine remain authoritative.
- When a hosted AI provider is chosen, send images only through a same-origin backend endpoint after a clear user action. Keep provider credentials on that server, set request limits, and do not persist images by default.
- Treat OAuth2 for a future Nutscore account as a separate concern from authenticating Nutscore's server to an AI API. Do not make users connect personal AI accounts unless a selected provider explicitly supports that flow and there is a clear product reason.

## Consequences

- Saved products persist offline on the device and can be edited or deleted by the user.
- Device history is not available on another phone and may be removed when browser storage is cleared.
- There is no AI service call, AI provider key, OAuth client, login, or cloud database in the current implementation.
- Provider, backend hosting, consent wording, retention, and spend limits must be decided before enabling cloud AI or sync for other users.

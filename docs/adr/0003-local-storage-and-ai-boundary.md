# ADR 0003: Local-first product history and a provider-neutral AI boundary

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

The app must be useful when installed on a phone, including offline. The prior PWA prototype deliberately did not persist product values. Label photos are now a primary workflow. Google and OpenAI are supported options; shipping a provider key in browser code would expose it to every app user.

## Decision

- Save a product only after an explicit user action. Store its label values, category, calculation result, source, confirmation status, and timestamp in IndexedDB on that device.
- Keep the nutrition engine local and deterministic. Local product history does not require an account or network connection.
- Do not sync product records to a cloud database yet. A cloud sync layer can be added later without changing the local store or calculation engine.
- Keep Google and OpenAI behind one server-side label extraction contract. The model may suggest values and confidence; the user reviews and confirms them; unit-basis validation and the deterministic engine remain authoritative.
- Send images only after a clear user action, through the same-origin backend endpoint. Keep provider credentials on that server, set request limits, and do not persist images.
- Treat OAuth2 for a future Nutscore account as a separate concern from authenticating Nutscore's server to an AI API. Do not make users connect personal AI accounts unless a selected provider explicitly supports that flow and there is a clear product reason.

## Consequences

- Saved products persist offline on the device and can be edited or deleted by the user.
- Device history is not available on another phone and may be removed when browser storage is cleared.
- A local developer can configure either provider with a server-side environment variable. There is no default live provider key or cloud account in the repository.
- Production hosting, consent wording, provider retention settings, and spend limits must be reviewed before opening AI access to other users.

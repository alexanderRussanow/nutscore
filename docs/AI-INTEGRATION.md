# AI label-reading integration boundary

## Current state

There is no AI provider configured and no AI request in the app. Manual product records are stored in IndexedDB on the current device only.

## Intended data flow

1. The user explicitly chooses a label photo and taps **Read label**.
2. The PWA sends the image to a same-origin backend endpoint over HTTPS. The browser never receives an AI provider secret.
3. A provider adapter returns candidate nutrient values, recognized units, confidence per field, and evidence text/crops. It may also return a tentative category, but category remains user-confirmable.
4. The UI pre-fills the form and highlights uncertain fields. No score is calculated until the user confirms the values.
5. Existing validation runs, then the deterministic Nutri-Score engine calculates and explains the result.
6. Only a user-confirmed record is written to the device database. Images are discarded after extraction unless a later, explicit product decision says otherwise.

## Authentication distinction

- **Nutscore sign-in:** OAuth2/OpenID Connect with authorization-code + PKCE may be used if we later add cloud sync or user accounts. It authorizes access to Nutscore data.
- **AI API authentication:** the app's backend authenticates to the selected provider using its server-side secret or service identity. It authorizes the app to consume provider capacity. It is not the user's ChatGPT/Google login.
- Putting an AI API key or reusable OAuth client secret in a PWA is not an acceptable production design. A user-specific OAuth flow is only an option if the selected provider explicitly offers it for third-party apps.

## Provider-neutral response contract (planned)

```json
{
  "fields": {
    "energyKj": { "value": 250, "unit": "kJ/100g", "confidence": 0.98, "evidence": "Energy 250 kJ" },
    "sugarsG": { "value": 4, "unit": "g/100g", "confidence": 0.93, "evidence": "of which sugars 4 g" }
  },
  "categoryCandidate": { "value": "general_food", "confidence": 0.72 },
  "warnings": []
}
```

The exact schema must include units and distinguish `per 100 g`, `per 100 ml`, and per-portion values; reject unknown units, non-finite numbers, and unsupported fields. Each field is independently reviewable. The model output is untrusted input and never becomes a score directly.

## Decisions required before enabling a remote AI call

- Select model provider and backend host; configure a server-side secret, usage budget, and rate limit.
- Decide image consent copy, deletion timing, provider retention settings, and privacy documentation.
- Test recognition on multilingual EU nutrition tables and package the reviewed results as fixtures.
- Add request-size/type validation and abuse protection to the endpoint.

## Provider security references

- OpenAI says not to embed an API key in an application such as a mobile app and recommends keeping it in a server-side environment: [API key safety](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety).
- Gemini API access uses a project API key; Google AI Studio's app flow places the key in a server-side secret rather than browser code: [Gemini API getting started](https://ai.google.dev/gemini-api/docs/get-started), [AI Studio server-side secret handling](https://ai.google.dev/gemini-api/docs/aistudio-build-mode).

These are examples, not a provider choice. Authentication options and terms must be rechecked for the provider selected for production.

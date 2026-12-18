# Camera and AI label reading

## Current implementation

- The user can open the live rear camera or choose a photo, then preview and replace it.
- Images are resized to at most 2,000 pixels on the longest side and re-encoded as JPEG in the browser. The app does not persist the image.
- The photo is sent only after the user presses **Read label with AI**. The server supports one configured provider at a time: `AI_PROVIDER=google` or `AI_PROVIDER=openai`.
- The API key remains in the Node server's environment (`GEMINI_API_KEY` or `OPENAI_API_KEY`). It is never sent to the PWA.
- Both adapters request structured JSON with values, the per-100 g/ml/portion basis, per-field confidence and short evidence text. The server checks supported units and numeric ranges.
- Extracted values are drafts. The user can edit them, must resolve unit-basis/category mismatches, and must submit the ordinary form before the Nutri-Score engine runs.
- A confirmed history entry stores the numeric values, source, confidence/evidence metadata, and result in on-device IndexedDB. It does not store the image.
- Without a configured provider, capture, preview, manual entry, scoring, and local history still work; AI reading is disabled.

## Local provider setup

1. Copy `.env.example` to `.env` in the repository root.
2. Set `AI_PROVIDER=google` or `AI_PROVIDER=openai`.
3. Add that provider's API key in the matching variable. Keep `.env` private and never commit it.
4. Optionally set the provider model variable; defaults are in `.env.example`.
5. Run `npm start` and open the local address. Provider settings are server-side.

The provider APIs are called from the Node server. Google uses the Gemini `generateContent` image input and structured JSON schema. OpenAI uses the Responses API image input and strict JSON schema. See [Gemini image input](https://ai.google.dev/gemini-api/docs/get-started), [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output), and [OpenAI image input](https://developers.openai.com/api/docs/guides/images-vision).

## Authentication and OAuth2

- **Nutscore sign-in:** OAuth2/OpenID Connect with authorization-code + PKCE may be used if we later add accounts or cloud sync. It authorizes access to Nutscore data.
- **AI API authentication:** the Node server calls the selected model provider using its server-side key. It is not the user's ChatGPT/Google login. The provider adapter hides differences so the UI does not need to know which vendor is configured.
- Do not embed an API key or reusable OAuth client secret in a PWA. OpenAI's [API key safety guidance](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety) says not to ship a key in a mobile app. Google documents keeping Gemini credentials as server-side secrets in its [AI Studio app flow](https://ai.google.dev/gemini-api/docs/aistudio-build-mode).

## Hosting note

GitHub Pages serves static HTML, CSS, and JavaScript. It cannot run this repository's `/api/labels/extract` Node endpoint or hold the server-side model key. To use camera plus AI from a phone, deploy the Node app and its API together on an HTTPS Node host connected to this GitHub repository. Hosting only the static page would provide the camera UI and manual scoring but not AI extraction.

## Before opening to the public

- Configure the key as a host environment secret, never in the repository.
- Set a cost budget and request limits; the server currently rejects large images and applies a small in-memory per-IP rate limit suitable for a prototype, not a multi-instance production security layer.
- Review each provider's image handling and data-retention terms, then publish clear consent and privacy wording.
- Test recognition on real multilingual EU labels, glare/blur, per-portion panels, multiple tables, and category-specific products. Never treat model confidence as proof that a field is correct.
- Add stronger hosted rate limiting, authentication or abuse controls, and monitoring before public use.

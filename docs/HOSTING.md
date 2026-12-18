# Hosting the phone app

## GitHub Pages

The repository includes a GitHub Actions workflow for a static preview at `https://alexanderRussanow.github.io/nutscore/`. It can serve the camera interface and manual scoring over HTTPS. It cannot run `scripts/serve.mjs` as a Node server, so `/api/labels/extract` and server-side Google/OpenAI secrets are not available there.

The workflow builds and publishes automatically whenever code is pushed to `main`. Its Pages setup step creates or configures the Pages site with the workflow as the publishing source. GitHub Pages sites are public; this repository is already public. The deployment run appears under **Actions**. Pages serves static files and supports HTTPS: [GitHub Pages overview](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) and [HTTPS support](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https).

The app uses relative paths so it also works from the repository's `/nutscore/` project-site address. The camera, manual scoring and device-local history can be tried there. AI label reading stays unavailable until a separate Node server is deployed.

## Recommended for the complete scanner

Connect this GitHub repository to a Node-compatible web host that builds with `npm run build`, starts with `npm start`, and provides HTTPS. Add `AI_PROVIDER` and the matching provider key as host environment secrets. The existing Node server then serves the PWA and `/api/labels/extract` from the same origin, avoiding browser CORS configuration and keeping credentials out of GitHub and the phone.

The repository does not yet have a production Node host or public app URL. This is why the phone currently shows **AI not connected**. There is no provider sign-in button: a Google or ChatGPT account login on the phone does not grant API access. To enable scanning with AI:

1. Deploy this repository to a Node-compatible host that runs `npm run build` and `npm start`.
2. In that host's private environment settings, set `AI_PROVIDER` to `google` or `openai`, then add the matching `GEMINI_API_KEY` or `OPENAI_API_KEY` secret. Do not paste the key into the app or commit it to GitHub.
3. Open the host's HTTPS app URL on Android Chrome. The app checks `/api/status`; once the server sees the key, the badge shows the connected provider and **Read label with AI** is enabled after a photo is selected.
4. Install that hosted app from Chrome if desired. The GitHub Pages URL remains a static manual-scoring preview and will continue to show AI as disconnected.

The app shell and saved product history work offline after first load; live AI extraction requires internet access.

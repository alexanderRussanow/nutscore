# Hosting the phone app

## GitHub Pages

The repository includes a GitHub Actions workflow for a static preview at `https://alexanderRussanow.github.io/nutscore/`. It can serve the camera interface and manual scoring over HTTPS. It cannot run `scripts/serve.mjs` as a Node server, so `/api/labels/extract` and server-side Google/OpenAI secrets are not available there.

To enable the preview, open **Settings → Pages** in the repository and set **Build and deployment → Source** to **GitHub Actions**. Then run **Publish static preview to GitHub Pages** from the **Actions** tab. GitHub requires selecting Pages as the publishing source for a custom workflow. [GitHub's Pages setup guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) explains this setting. Pages serves static files and supports HTTPS: [GitHub Pages overview](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) and [HTTPS support](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https).

The app uses relative paths so it also works from the repository's `/nutscore/` project-site address. The camera, manual scoring and device-local history can be tried there. AI label reading stays unavailable until a separate Node server is deployed.

## Recommended for the complete scanner

Connect this GitHub repository to a Node-compatible web host that builds with `npm run build`, starts with `npm start`, and provides HTTPS. Add `AI_PROVIDER` and the matching provider key as host environment secrets. The existing Node server then serves the PWA and `/api/labels/extract` from the same origin, avoiding browser CORS configuration and keeping credentials out of GitHub and the phone.

The repository does not yet have a production host or public app URL. After the Node host is chosen and configured, open its HTTPS URL in Android Chrome and use **Install app**. The app shell and saved product history work offline after first load; live AI extraction requires internet access.

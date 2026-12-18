import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { extractLabel, getAIConfig } from "../ai-extract.mjs";

const root = process.cwd();
const MAX_BODY_BYTES = 11 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const rate = new Map();

function loadLocalEnv() {
  try {
    for (const line of readFileSync(resolve(root, ".env"), "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]] !== undefined) continue;
      const value = match[2].replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/, (_full, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted);
      process.env[match[1]] = value;
    }
  } catch { /* A local .env file is optional; deployments provide environment variables. */ }
}
loadLocalEnv();

const files = new Map([
  ["/", "index.html"], ["/index.html", "index.html"], ["/app.js", "app.js"],
  ["/product-store.js", "product-store.js"], ["/styles.css", "styles.css"],
  ["/manifest.webmanifest", "manifest.webmanifest"], ["/service-worker.js", "service-worker.js"],
  ["/icon.svg", "icon.svg"], ["/icon-192.png", "icon-192.png"], ["/icon-512.png", "icon-512.png"],
  ["/dist/nutri-score.js", "dist/nutri-score.js"], ["/dist/types.js", "dist/types.js"]
]);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".png": "image/png" };

function json(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  const declaredSize = Number(request.headers["content-length"] ?? 0);
  if (declaredSize > MAX_BODY_BYTES) throw Object.assign(new Error("Request is too large."), { status: 413 });
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > MAX_BODY_BYTES) throw Object.assign(new Error("Request is too large."), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("Request body must be valid JSON."), { status: 400 }); }
}

function allowedImage(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || match[2].length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 8) return null;
  const image = Buffer.from(match[2], "base64");
  if (image.length > MAX_IMAGE_BYTES || image.toString("base64") !== match[2]) return null;
  const signatureOk = match[1] === "image/jpeg" ? image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff
    : match[1] === "image/png" ? image.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      : image.subarray(0, 4).toString("ascii") === "RIFF" && image.subarray(8, 12).toString("ascii") === "WEBP";
  return signatureOk ? { image, mimeType: match[1] } : null;
}

function rateLimited(ip) {
  const now = Date.now();
  const current = rate.get(ip);
  if (!current || now - current.startedAt >= 60_000) {
    rate.set(ip, { startedAt: now, count: 1 });
    return false;
  }
  current.count += 1;
  return current.count > 6;
}

async function handle(request, response) {
  const pathname = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`).pathname;

  if (pathname === "/api/status" && request.method === "GET") {
    const config = getAIConfig();
    json(response, 200, { aiEnabled: Boolean(config), provider: config?.provider ?? null });
    return;
  }

  if (pathname === "/api/labels/extract") {
    if (request.method !== "POST") {
      response.writeHead(405, { "Allow": "POST", "Cache-Control": "no-store" }).end();
      return;
    }
    const origin = request.headers.origin;
    if (origin && new URL(origin).host !== request.headers.host) {
      json(response, 403, { error: "Cross-origin requests are not allowed." });
      return;
    }
    if (!request.headers["content-type"]?.startsWith("application/json")) {
      json(response, 415, { error: "Send the photo as JSON data." });
      return;
    }
    const config = getAIConfig();
    if (!config) {
      json(response, 503, { error: "AI label reading is not configured on this server yet." });
      return;
    }
    if (rateLimited(request.socket.remoteAddress ?? "unknown")) {
      json(response, 429, { error: "Too many photo reads. Please wait a minute and try again." });
      return;
    }
    try {
      const body = await readJson(request);
      const photo = allowedImage(body.imageDataUrl);
      if (!photo) {
        json(response, 400, { error: "Use a clear JPEG, PNG, or WebP photo under 8 MB." });
        return;
      }
      const extraction = await extractLabel(photo.image, photo.mimeType, config);
      json(response, 200, extraction);
    } catch (error) {
      const status = error.status ?? (error.message.includes("not configured") ? 503 : 502);
      json(response, status, { error: status === 413 || status === 400 ? error.message : "Could not read the label. Try a clearer, closer photo." });
    }
    return;
  }

  if ((request.method !== "GET" && request.method !== "HEAD") || !files.has(pathname)) {
    response.writeHead(request.method === "GET" || request.method === "HEAD" ? 404 : 405, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" }).end("Not found");
    return;
  }
  const relativePath = files.get(pathname);
  const absolutePath = resolve(root, relativePath);
  if (!absolutePath.startsWith(`${root}${sep}`)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const size = statSync(absolutePath).size;
    response.writeHead(200, {
      "Content-Type": types[extname(absolutePath)] ?? "application/octet-stream",
      "Content-Length": size,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
      "Content-Security-Policy": "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
      ...(pathname === "/service-worker.js" ? { "Service-Worker-Allowed": "/" } : {})
    });
    if (request.method === "HEAD") response.end();
    else createReadStream(absolutePath).pipe(response);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Build the app first with npm run build");
  }
}

const server = createServer((request, response) => {
  handle(request, response).catch(() => {
    if (!response.headersSent) json(response, 500, { error: "The request could not be completed." });
    else response.destroy();
  });
});

const port = Number(process.env.PORT ?? 4173);
server.listen(port, "0.0.0.0", () => console.log(`Nutscore preview available at http://localhost:${port}`));

import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";

const root = process.cwd();
const files = new Map([
  ["/", "index.html"], ["/index.html", "index.html"], ["/app.js", "app.js"],
  ["/product-store.js", "product-store.js"],
  ["/styles.css", "styles.css"], ["/manifest.webmanifest", "manifest.webmanifest"],
  ["/service-worker.js", "service-worker.js"], ["/icon.svg", "icon.svg"], ["/icon-192.png", "icon-192.png"], ["/icon-512.png", "icon-512.png"],
  ["/dist/nutri-score.js", "dist/nutri-score.js"], ["/dist/types.js", "dist/types.js"]
]);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".png": "image/png" };

const server = createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { "Allow": "GET, HEAD" }).end();
    return;
  }
  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
  const relativePath = files.get(pathname);
  if (!relativePath) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    return;
  }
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
      ...(pathname === "/service-worker.js" ? { "Service-Worker-Allowed": "/" } : {})
    });
    if (request.method === "HEAD") response.end();
    else createReadStream(absolutePath).pipe(response);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Build the app first with npm run build");
  }
});

const port = Number(process.env.PORT ?? 4173);
server.listen(port, "127.0.0.1", () => console.log(`Nutscore preview available at http://localhost:${port}`));

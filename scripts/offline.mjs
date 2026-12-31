import { cp, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
const out = new URL("../out/", import.meta.url);
const html = await readFile(new URL("index.html", out), "utf8");
const files = (await readdir(out, { recursive: true }))
  .map((file) => file.replaceAll("\\", "/"))
  .filter((path) =>
    /^(_next\/static\/.*\.(?:js|css|woff2)|fonts\/.*\.woff2|icons\/.*\.(?:png|svg)|manifest\.webmanifest)$/.test(
      path,
    ),
  )
  .sort();
if (
  !files.some((p) => p.endsWith(".js")) ||
  !files.some((p) => p.endsWith(".css")) ||
  !files.some((p) => p.endsWith(".woff2"))
)
  throw Error("Missing application assets");
const hash = createHash("sha256")
  .update(html)
  .update(await readFile(new URL(import.meta.url)));
for (const path of files)
  hash.update(path).update(await readFile(new URL(path, out)));
const assets = ["/", ...files.map((f) => "/" + f)];
// Next.js can tag its static URLs with the deployment ID. Accept only this build's tag.
const deploymentQuery =
  html.match(/(?:src|href)="\/_next\/static\/[^"?]+(\?dpl=[^"&]+)"/)?.[1] ?? "";
const release = hash.digest("hex").slice(0, 16);
const worker = `const prefix="daily-ledger-shell-";
const version=prefix+"${release}";
const assets=${JSON.stringify(assets)};
const deploymentQuery=${JSON.stringify(deploymentQuery)};
self.addEventListener("install", e=>e.waitUntil((async()=>{
  const cache=await caches.open(version);
  try {
    await cache.addAll(assets.map(url=>new Request(url,{cache:"reload",credentials:"same-origin",redirect:"error"})));
  } catch (error) {
    await caches.delete(version);
    throw error;
  }
})()));
self.addEventListener("activate", e=>e.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==version).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener("fetch",e=>{
 const req=e.request,u=new URL(req.url);
 if(req.method!=="GET" || u.origin!==location.origin || req.headers.has("RSC") || req.headers.has("Range"))return;
 const home=req.mode==="navigate" && (u.pathname==="/" || u.pathname==="/index.html");
 const versioned=u.pathname.startsWith("/_next/static/") && u.search===deploymentQuery;
 if(!home && (!assets.includes(u.pathname) || (u.search && !versioned)))return;
 e.respondWith((async()=>{
   const cache=await caches.open(version);
   const cached=await cache.match(home ? "/" : u.pathname);
   // Revalidate install metadata even while an older app shell is still running.
   if(req.mode==="navigate" || u.pathname==="/manifest.webmanifest"){
     try{return await fetch(req)}catch(e){if(cached)return cached;throw e}
   }
   return cached||fetch(req);
 })());
});`;
await writeFile(new URL("sw.js", out), worker);
const hashes = new Set();
for (const path of (await readdir(out, { recursive: true })).filter((f) =>
  f.endsWith(".html"),
)) {
  const doc = await readFile(new URL(path, out), "utf8");
  for (const m of doc.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))
    if (m[1])
      hashes.add(
        "'sha256-" + createHash("sha256").update(m[1]).digest("base64") + "'",
      );
}
// Compute the CSP from this build's HTML for both hosting formats.
const headers = {
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy":
    "camera=(), geolocation=(), microphone=(self), payment=(), usb=()",
  "Content-Security-Policy": `default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; connect-src 'self'; script-src 'self' ${[...hashes].join(" ")}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self'; frame-ancestors 'none'`,
};
const workerHeaders = { "Cache-Control": "no-cache, must-revalidate" };
const lines = (rules) =>
  Object.entries(rules)
    .map(([key, value]) => `  ${key}: ${value}`)
    .join("\n");
await writeFile(
  new URL("_headers", out),
  `/*\n${lines(headers)}\n/sw.js\n${lines(workerHeaders)}\n`,
);

// Vercel Build Output API v3 reads config.json after the static export is complete.
const output = new URL("../.vercel/output/", import.meta.url);
const staticDir = new URL("static/", output);
await rm(staticDir, { recursive: true, force: true });
await cp(out, staticDir, { recursive: true });
await rm(new URL("_headers", staticDir));
const config = {
  version: 3,
  routes: [
    { src: "^/.*$", headers, continue: true },
    { src: "^/sw\\.js$", headers: workerHeaders, continue: true },
    { src: "^/$", dest: "/index.html" },
    { handle: "filesystem" },
    { src: "^/.*$", status: 404, dest: "/404.html" },
  ],
  overrides: {
    "sw.js": { contentType: "application/javascript; charset=utf-8" },
    "manifest.webmanifest": { contentType: "application/manifest+json" },
  },
};
await writeFile(
  new URL("config.json", output),
  JSON.stringify(config, null, 2) + "\n",
);
console.log("Built offline shell", release, assets.length, "assets");

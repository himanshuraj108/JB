import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { inflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
const dist = new URL("../out/", import.meta.url);
const read = (p) => readFileSync(new URL(p, dist), "utf8");
// Deployment packaging can remove empty Next.js directories.
const listFiles = (root) =>
  readdirSync(root, { recursive: true })
    .map((p) => p.replaceAll("\\", "/"))
    .filter((p) => statSync(new URL(p, root)).isFile());
const files = listFiles(dist);
const html = read("index.html"),
  worker = read("sw.js"),
  headers = read("_headers");
const origin = "https://ledger.test";
function workerMock() {
  const events = {},
    removed = [],
    calls = [];
  let cached = new Map(),
    failed = false;
  const cache = {
    async addAll(list) {
      for (const req of list) {
        const url = new URL(req.url);
        assert.equal(url.origin, origin);
        assert.equal(url.search, "");
        assert.equal(req.method, "GET");
        assert.equal(req.redirect, "error");
        const file =
          url.pathname === "/" ? "index.html" : url.pathname.slice(1);
        assert.ok(files.includes(file), file);
        assert.ok(!file.endsWith(".json"));
        if (failed) throw new Error("offline");
        cached.set(url.pathname, file);
      }
    },
    async match(url) {
      return cached.get(url);
    },
  };
  const context = {
    URL,
    location: { origin },
    Request: class extends Request {
      constructor(path, init) {
        super(new URL(path, origin), init);
      }
    },
    self: {
      addEventListener: (n, f) => {
        events[n] = f;
      },
      clients: { claim: async () => {} },
    },
    caches: {
      open: async () => cache,
      keys: async () => ["daily-ledger-shell-previous", "unrelated-cache"],
      delete: async (k) => {
        removed.push(k);
      },
    },
    fetch: async (r) => {
      calls.push(r.url);
      throw Error("Offline");
    },
  };
  vm.runInNewContext(worker, context);
  return {
    run(name) {
      let p;
      events[name]({
        waitUntil: (r) => {
          p = r;
        },
      });
      return p;
    },
    request(path, options = {}) {
      let response;
      events.fetch({
        request: {
          url: new URL(path, origin).href,
          method: "GET",
          mode: path.startsWith("/_next") ? "cors" : "navigate",
          headers: new Headers(),
          ...options,
        },
        respondWith(r) {
          response = r;
        },
      });
      return response;
    },
    cached,
    calls,
    removed,
    fail() {
      failed = true;
    },
  };
}
test("Static export has a self-contained app, local icons and correctly sized install assets", () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  assert.match(m.name, /JebBoli/);
  assert.match(html, /JebBoli/);
  assert.equal(m.id, "/");
  assert.equal(m.display, "standalone");
  assert.deepEqual(m.related_applications, [
    { platform: "webapp", url: "/manifest.webmanifest", id: m.id },
  ]);
  assert.ok(m.icons.some((i) => i.purpose === "maskable"));
  for (const item of m.icons) {
    const data = readFileSync(new URL(item.src.slice(1), dist));
    assert.equal(
      data.readUInt32BE(16) + "x" + data.readUInt32BE(20),
      item.sizes,
    );
  }
  assert.ok(
    !files.some((p) =>
      /\.map$|(^|\/)\.env|\.pem$|\/tests\/|(^|\/)ledger\.json$/.test(p),
    ),
  );
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g))
    assert.ok(match[1].startsWith("/"), match[1]);
});
test("Chrome install metadata refers to one app with phone previews and correctly sized icons", () => {
  const manifest = JSON.parse(read("manifest.webmanifest"));
  const links = html.match(/<link [^>]*rel="manifest"[^>]*>/g);
  assert.equal(links.length, 1);
  assert.match(links[0], /href="\/manifest\.webmanifest"/);
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.prefer_related_applications, false);
  for (const size of ["192x192", "512x512"]) {
    assert.ok(
      manifest.icons.some(
        (icon) =>
          icon.type === "image/png" &&
          icon.sizes === size &&
          icon.purpose === "any",
      ),
    );
  }
  assert.match(manifest.description, /income/);
  assert.match(manifest.description, /हिसाब/);
  const phones = manifest.screenshots.filter(
    (item) => item.form_factor === "narrow",
  );
  assert.ok(phones.length > 0);
  const ratios = new Set();
  for (const shot of phones) {
    assert.ok(shot.label);
    assert.match(shot.src, /^\/previews\/[a-z-]+\.png$/);
    assert.equal(shot.type, "image/png");
    const data = readFileSync(new URL(shot.src.slice(1), dist));
    const width = data.readUInt32BE(16),
      height = data.readUInt32BE(20);
    assert.equal(shot.sizes, width + "x" + height);
    assert.ok(
      width >= 320 && height <= 3840 && height > width && height / width <= 2.3,
    );
    ratios.add(height / width);
  }
  assert.equal(ratios.size, 1);
});

test("The launch document has no app-drawn splash or logo preload", () => {
  assert.match(html, /<meta name="color-scheme" content="only light"/);
  assert.match(html, /<main[^>]*aria-busy="true"[^>]*>[^]*?role="status"/);
  assert.doesNotMatch(html, /<img\b|<link[^>]+rel="preload"[^>]+as="image"/);
});

test("Standard icons keep transparency and the Android adaptive background matches the splash", () => {
  for (const path of ["icons/ledger.svg", "icons/ledger-light.svg"]) {
    assert.ok(worker.includes("/" + path));
    assert.doesNotMatch(read(path), /<(rect|text)\b/);
  }
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.background_color, "#FFFFFF");
  for (const { src, purpose } of [
    ...manifest.icons,
    { src: "/icons/mark-180.png", purpose: "any" },
  ]) {
    assert.ok(worker.includes(src), src);
    const png = readFileSync(new URL(src.slice(1), dist));
    assert.equal(png[24], 8);
    const adaptive = purpose === "maskable";
    assert.equal(png[25], adaptive ? 2 : 6, src); // RGB or RGBA
    const blocks = [];
    for (let pos = 8; pos < png.length;) {
      const size = png.readUInt32BE(pos);
      const type = png.toString("ascii", pos + 4, pos + 8);
      if (adaptive) assert.notEqual(type, "tRNS", src);
      if (type === "IDAT") blocks.push(png.subarray(pos + 8, pos + 8 + size));
      pos += 12 + size;
    }
    // No neighbours precede pixel (0,0), so every PNG filter preserves it.
    const pixels = inflateSync(Buffer.concat(blocks));
    if (adaptive) {
      assert.equal(
        "#" + pixels.toString("hex", 1, 4).toUpperCase(),
        manifest.background_color,
        src,
      );
    } else {
      assert.equal(pixels[4], 0, src);
    }
  }
});

test("Declared security headers cover every inline script and limit framing and permissions", () => {
  const scripts = headers.match(/script-src ([^;]+)/)?.[1] ?? "";
  assert.match(scripts, /'self'/);
  assert.doesNotMatch(scripts, /unsafe-inline|unsafe-eval/);
  for (const path of files.filter((p) => p.endsWith(".html"))) {
    for (const m of read(path).matchAll(
      /<script\b[^>]*>([\s\S]*?)<\/script>/gi,
    )) {
      if (m[1])
        assert.ok(
          scripts.includes(
            "'sha256-" +
              createHash("sha256").update(m[1]).digest("base64") +
              "'",
          ),
          path,
        );
    }
  }
  for (const rule of [
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "connect-src 'self'",
    "microphone=(self)",
    "camera=()",
    "no-referrer",
    "nosniff",
  ])
    assert.ok(headers.includes(rule), rule);
});
test("Vercel serves this exact export with its script hashes and worker cache policy", () => {
  const output = new URL("../.vercel/output/", import.meta.url);
  const config = JSON.parse(
    readFileSync(new URL("config.json", output), "utf8"),
  );
  assert.equal(config.version, 3);
  const root = new URL("static/", output);
  const published = listFiles(root);
  assert.deepEqual(
    published.sort(),
    files.filter((p) => p !== "_headers").sort(),
  );
  for (const path of published) {
    const data = readFileSync(new URL(path, root));
    assert.ok(data.equals(readFileSync(new URL(path, dist))), path);
  }
  // The Vercel CLI can insert an error handler before the filesystem phase.
  const [site, sw, home] = config.routes;
  const filesystem = config.routes.findIndex(
    (rule) => rule.handle === "filesystem",
  );
  assert.ok(filesystem > 2);
  const fallback = config.routes[filesystem + 1];
  assert.equal(home.dest, "/index.html");
  assert.match("/", new RegExp(home.src));
  assert.equal(fallback.status, 404);
  assert.ok(published.includes(fallback.dest.slice(1)));
  assert.equal(site.continue, true);
  assert.equal(sw.continue, true);
  assert.match("/", new RegExp(site.src));
  assert.match("/sw.js", new RegExp(sw.src));
  assert.doesNotMatch("/swXjs", new RegExp(sw.src));
  for (const key of [
    "Content-Security-Policy",
    "Referrer-Policy",
    "Permissions-Policy",
    "X-Content-Type-Options",
  ]) {
    assert.ok(headers.includes(`  ${key}: ${site.headers[key]}\n`), key);
  }
  assert.match(sw.headers["Cache-Control"], /no-cache/);
  assert.match(config.overrides["sw.js"].contentType, /javascript/);
  assert.equal(
    config.overrides["manifest.webmanifest"].contentType,
    "application/manifest+json",
  );
});
test("Offline shell contains the emitted application scripts, styles and icons; clean fallback for launch links", async () => {
  const w = workerMock();
  await w.run("install");
  await w.run("activate");
  assert.deepEqual(w.removed, ["daily-ledger-shell-previous"]);
  for (const p of files.filter(
    (p) =>
      /\.(?:js|css|woff2|svg|png)$/.test(p) &&
      p !== "sw.js" &&
      !p.startsWith("previews/"),
  ))
    assert.ok(w.cached.has("/" + p), p);
  for (const path of ["/", "/index.html", "/?utm_source=demo"])
    assert.equal(await w.request(path), "index.html");
  assert.equal(w.cached.has("/?utm_source=demo"), false);
  const script = files.find((p) => p.endsWith(".js") && p.startsWith("_next/"));
  assert.equal(await w.request("/" + script), script);
});
test("Chrome rechecks installation metadata online and can still load a cached manifest offline", async () => {
  const w = workerMock();
  await w.run("install");
  const manifest = "/manifest.webmanifest";
  assert.equal(
    await w.request(manifest, { mode: "cors" }),
    "manifest.webmanifest",
  );
  assert.deepEqual(w.calls, [origin + manifest]);
  // Installation previews should not increase the critical offline download.
  for (const item of JSON.parse(read("manifest.webmanifest")).screenshots) {
    assert.equal(w.cached.has(item.src), false);
    assert.equal(w.request(item.src, { mode: "cors" }), undefined);
  }
});

test("Worker leaves other origins, mutations, account paths, partial content and dynamic requests alone", async () => {
  const w = workerMock();
  await w.run("install");
  for (const [url, init] of [
    ["https://example.org/"],
    ["/account"],
    ["/private.json"],
    ["/", { method: "POST" }],
    ["/", { headers: new Headers({ RSC: "1" }) }],
    ["/", { headers: new Headers({ Range: "bytes=0-1" }) }],
    ["/icons/mark-192.png?change=1", { mode: "cors" }],
  ])
    assert.equal(w.request(url, init), undefined);
  assert.equal(w.calls.length, 0);
});
test("Offline launch resolves the exact Next.js asset URLs for this deployment", async () => {
  const w = workerMock();
  await w.run("install");
  const urls = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)];
  assert.ok(urls.length > 0);
  for (const [, path] of urls) {
    const file = new URL(path, origin).pathname.slice(1);
    assert.equal(await w.request(path), file, path);
    assert.equal(
      w.request("/" + file + "?dpl=another-release&extra=1"),
      undefined,
    );
  }
});
test("A failed install cleans its own incomplete cache", async () => {
  const w = workerMock();
  w.fail();
  await assert.rejects(w.run("install"), /offline/);
  assert.equal(w.removed.length, 1);
  assert.match(w.removed[0], /^daily-ledger-shell-[0-9a-f]{16}$/);
});

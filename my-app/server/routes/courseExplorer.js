import { Router } from "express";

const EXPLORER_ORIGIN = "https://courses.illinois.edu";
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_BYTES = 32 * 1024 * 1024;
const REQUEST_SPACING_MS = 250;
const MAX_ATTEMPTS = 3;
const cache = new Map();
const inflight = new Map();
let cacheBytes = 0;
let queue = Promise.resolve();
let lastRequestAt = 0;
const router = Router();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function store(key, value) {
  const bytes = Buffer.byteLength(value.body);
  if (bytes > MAX_CACHE_BYTES) return;
  while (cacheBytes + bytes > MAX_CACHE_BYTES && cache.size) {
    const oldest = cache.keys().next().value;
    cacheBytes -= cache.get(oldest).bytes;
    cache.delete(oldest);
  }
  cache.set(key, { ...value, bytes, expires: Date.now() + CACHE_TTL_MS });
  cacheBytes += bytes;
}

async function load(targetUrl) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      await sleep(Math.max(0, REQUEST_SPACING_MS - (Date.now() - lastRequestAt)));
      lastRequestAt = Date.now();
      const upstream = await fetch(targetUrl, {
        headers: { Accept: "application/xml, text/xml, */*" },
        signal: AbortSignal.timeout(15000),
      });
      const type = upstream.headers.get("content-type") || "";
      const body = await upstream.text();
      if (upstream.status === 200 && type.includes("xml") && body.trim().startsWith("<")) {
        return { status: 200, type, body };
      }
      if (upstream.status !== 202 && upstream.status !== 429 && upstream.status < 500) {
        return { status: upstream.ok ? 502 : upstream.status, type: "application/json", body: JSON.stringify({ error: "UIUC returned an invalid course response." }) };
      }
    } catch {
      // Retry network failures and timeouts as well as temporary upstream errors.
    }
    if (attempt + 1 < MAX_ATTEMPTS) await sleep(1000 * 2 ** attempt);
  }
  return { status: 503, type: "application/json", body: JSON.stringify({ error: "UIUC course data is temporarily unavailable. Please try again shortly." }) };
}

router.get(/.*/, async (req, res) => {
  const targetUrl = new URL(`/cisapp/explorer/${req.path.replace(/^\//, "")}`, EXPLORER_ORIGIN);
  targetUrl.search = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  const key = targetUrl.href;
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return res.status(200).type(cached.type).send(cached.body);
  if (cached) { cacheBytes -= cached.bytes; cache.delete(key); }

  let pending = inflight.get(key);
  if (!pending) {
    pending = queue.then(() => load(targetUrl));
    queue = pending.catch(() => {});
    inflight.set(key, pending);
    pending.then((result) => { if (result.status === 200) store(key, result); }).finally(() => inflight.delete(key));
  }
  const result = await pending;
  return res.status(result.status).type(result.type).send(result.body);
});

export default router;

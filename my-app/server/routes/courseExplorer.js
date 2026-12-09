import { Router } from "express";
import mongoose from "mongoose";
import { XMLValidator } from "fast-xml-parser";
import { CourseCatalogCache } from "../models/CourseCatalogCache.js";

const EXPLORER_ORIGIN = "https://courses.illinois.edu";
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_BYTES = 32 * 1024 * 1024;
const REQUEST_SPACING_MS = 250;
const MAX_ATTEMPTS = 3;
const PERSISTENT_FRESH_MS = 24 * 60 * 60 * 1000;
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
      if (upstream.status === 200 && type.includes("xml") && XMLValidator.validate(body) === true) {
        return { status: 200, type, body, fetchedAt: new Date() };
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

function fetchShared(targetUrl) {
  const key = targetUrl.href;
  let pending = inflight.get(key);
  if (!pending) {
    pending = queue.then(() => load(targetUrl));
    queue = pending.catch(() => {});
    inflight.set(key, pending);
    pending.then(async (result) => {
      if (result.status !== 200) return;
      store(key, result);
      if (mongoose.connection.readyState === 1 && targetUrl.pathname.startsWith("/cisapp/explorer/catalog/")) {
        try {
          await CourseCatalogCache.updateOne({ url: key }, { $set: { body: result.body, contentType: result.type, fetchedAt: result.fetchedAt } }, { upsert: true });
        } catch (error) {
          console.error("Could not persist course catalog cache:", error.message);
        }
      }
    }).finally(() => inflight.delete(key));
  }
  return pending;
}

function sendResult(res, result) {
  if (result.fetchedAt) {
    const fetchedAt = new Date(result.fetchedAt);
    res.set("X-Course-Data-Fetched-At", fetchedAt.toISOString());
    if (Date.now() - fetchedAt.getTime() > PERSISTENT_FRESH_MS) res.set("X-Course-Data-Stale", "true");
  }
  return res.status(result.status).type(result.type).send(result.body);
}

router.get(/.*/, async (req, res) => {
  const targetUrl = new URL(`/cisapp/explorer/${req.path.replace(/^\//, "")}`, EXPLORER_ORIGIN);
  targetUrl.search = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  const key = targetUrl.href;
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return sendResult(res, cached);
  if (cached) { cacheBytes -= cached.bytes; cache.delete(key); }

  if (mongoose.connection.readyState === 1 && targetUrl.pathname.startsWith("/cisapp/explorer/catalog/")) {
    try {
      const snapshot = await CourseCatalogCache.findOne({ url: key }).lean();
      if (snapshot) {
        const result = { status: 200, type: snapshot.contentType, body: snapshot.body, fetchedAt: snapshot.fetchedAt };
        store(key, result);
        if (Date.now() - new Date(snapshot.fetchedAt).getTime() > PERSISTENT_FRESH_MS) fetchShared(targetUrl);
        return sendResult(res, result);
      }
    } catch (error) {
      console.error("Could not read course catalog cache:", error.message);
    }
  }
  return sendResult(res, await fetchShared(targetUrl));
});

export default router;

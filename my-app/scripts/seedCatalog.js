import "dotenv/config";
import mongoose from "mongoose";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { CourseCatalogCache } from "../server/models/CourseCatalogCache.js";

const year = process.argv[2] || "2026";
const term = (process.argv[3] || "fall").toLowerCase();
if (!/^\d{4}$/.test(year) || !/^(spring|summer|fall|winter)$/.test(term)) {
  throw new Error("Usage: node scripts/seedCatalog.js [year] [term]");
}
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required.");

const base = `https://courses.illinois.edu/cisapp/explorer/catalog/${year}/${term}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchXml(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { headers: { Accept: "application/xml" }, signal: AbortSignal.timeout(30000) });
      const contentType = response.headers.get("content-type") || "";
      const body = await response.text();
      if (response.status === 200 && contentType.includes("xml") && XMLValidator.validate(body) === true) return { body, contentType };
    } catch {}
    if (attempt < 2) await sleep(1000 * 2 ** attempt);
  }
  throw new Error("UIUC did not return valid XML");
}

async function save(url, data) {
  await CourseCatalogCache.updateOne({ url }, { $set: { ...data, fetchedAt: new Date() } }, { upsert: true });
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const indexUrl = `${base}.xml`;
  const index = await fetchXml(indexUrl);
  const parsed = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true }).parse(index.body);
  const entries = parsed.term?.subjects?.subject;
  const subjects = (Array.isArray(entries) ? entries : entries ? [entries] : [])
    .map((entry) => entry["@_id"]).filter((id) => typeof id === "string" && /^[A-Z0-9]{1,12}$/.test(id));
  if (!subjects.length) throw new Error("No subjects found; catalog was not updated.");
  await save(indexUrl, index);
  const failures = [];
  console.log(`Seeding ${subjects.length} departments for ${term} ${year}.`);
  for (const [i, subject] of subjects.entries()) {
    const url = `${base}/${subject}.xml?mode=cascade`;
    try {
      const data = await fetchXml(url);
      if (!data.body.includes("<cascadingCourses")) throw new Error("Missing cascade data");
      await save(url, data);
    } catch (error) {
      failures.push(subject);
      console.error(`Could not update ${subject}: ${error.message}`);
    }
    if ((i + 1) % 25 === 0 || i + 1 === subjects.length) console.log(`Processed ${i + 1}/${subjects.length}.`);
    await sleep(250);
  }
  if (failures.length) {
    console.error(`Catalog refresh incomplete: ${failures.length} department(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("Catalog refresh complete.");
  }
} catch (error) {
  console.error(`Catalog refresh failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

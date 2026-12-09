#!/usr/bin/env node
/**
 * Safe, idempotent migration for CourseCraft multi-plan support.
 *
 * Why this exists:
 * Removing `unique: true` from the Mongoose Plan schema does NOT drop existing
 * unique MongoDB indexes. Those unique ownership indexes must be removed
 * explicitly before a user can own more than one plan.
 *
 * What this script does:
 * - Connects to MONGODB_URI
 * - Inspects indexes on the `plans` collection only
 * - Drops unique indexes whose key is only `firebaseUid` or only `user`
 * - Ensures non-unique indexes exist on `firebaseUid` and `user`
 * - Never drops the collection, deletes documents, or touches the `users` collection
 *
 * Usage:
 *   node scripts/migrate-plan-indexes.js --dry-run
 *   node scripts/migrate-plan-indexes.js --inspect
 *   node scripts/migrate-plan-indexes.js --apply
 *
 * --dry-run / --inspect  Report intended changes without modifying indexes.
 * --apply                Perform the index changes.
 *
 * Requires MONGODB_URI in the environment or a local .env loaded by dotenv.
 */

import "dotenv/config";
import mongoose from "mongoose";
import {
  describePlanIndexMigration,
  ensureNonUniqueOwnershipIndexes,
  findObsoleteUniqueOwnershipIndexes,
} from "./planIndexMigration.js";

function printUsage() {
  console.log(`Usage:
  node scripts/migrate-plan-indexes.js --dry-run
  node scripts/migrate-plan-indexes.js --inspect
  node scripts/migrate-plan-indexes.js --apply
`);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run") || args.has("--inspect");
  const apply = args.has("--apply");

  if (!dryRun && !apply) {
    printUsage();
    process.exitCode = 1;
    return;
  }

  if (!process.env.MONGODB_URI) {
    throw new Error("Missing MONGODB_URI environment variable.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const collection = mongoose.connection.collection("plans");
  const indexes = await collection.indexes();

  console.log("Current plans collection indexes:");
  for (const index of indexes) {
    console.log(`  - ${index.name}: key=${JSON.stringify(index.key)} unique=${Boolean(index.unique)}`);
  }

  const obsolete = findObsoleteUniqueOwnershipIndexes(indexes);
  const plan = describePlanIndexMigration(indexes);

  console.log("\nMigration plan:");
  if (obsolete.length === 0) {
    console.log("  No obsolete unique ownership indexes found.");
  } else {
    for (const index of obsolete) {
      console.log(`  Drop unique index: ${index.name}`);
    }
  }
  for (const create of plan.toCreate) {
    console.log(`  Ensure non-unique index: ${create.name} on ${JSON.stringify(create.key)}`);
  }

  if (dryRun) {
    console.log("\nDry run only. No indexes were changed.");
    await mongoose.disconnect();
    return;
  }

  for (const index of obsolete) {
    console.log(`Dropping index ${index.name}...`);
    await collection.dropIndex(index.name);
  }

  await ensureNonUniqueOwnershipIndexes(collection);
  console.log("\nMigration applied successfully.");

  const after = await collection.indexes();
  console.log("Updated plans collection indexes:");
  for (const index of after) {
    console.log(`  - ${index.name}: key=${JSON.stringify(index.key)} unique=${Boolean(index.unique)}`);
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Migration failed:", err.message);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore disconnect errors
  }
  process.exit(1);
});

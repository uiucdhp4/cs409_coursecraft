/**
 * Pure helpers for the Plan index migration.
 * Kept separate so tests can verify behavior without a live MongoDB connection.
 */

const OWNERSHIP_FIELDS = new Set(["firebaseUid", "user"]);

export function isObsoleteUniqueOwnershipIndex(index) {
  if (!index || index.name === "_id_") return false;
  if (!index.unique) return false;

  const keys = Object.keys(index.key || {});
  if (keys.length !== 1) return false;
  return OWNERSHIP_FIELDS.has(keys[0]);
}

export function findObsoleteUniqueOwnershipIndexes(indexes) {
  return (indexes || []).filter(isObsoleteUniqueOwnershipIndex);
}

export function describePlanIndexMigration(indexes) {
  const obsolete = findObsoleteUniqueOwnershipIndexes(indexes);
  const existing = new Map(
    (indexes || []).map((index) => [JSON.stringify(index.key), index])
  );

  const desired = [
    { name: "firebaseUid_1", key: { firebaseUid: 1 } },
    { name: "user_1", key: { user: 1 } },
  ];

  const toCreate = desired.filter((item) => {
    const current = existing.get(JSON.stringify(item.key));
    // Create when missing, or when the only matching key is a unique index we will drop.
    if (!current) return true;
    if (current.unique && isObsoleteUniqueOwnershipIndex(current)) return true;
    return false;
  });

  return { obsolete, toCreate };
}

export async function ensureNonUniqueOwnershipIndexes(collection) {
  const indexes = await collection.indexes();
  const { toCreate } = describePlanIndexMigration(indexes);

  for (const item of toCreate) {
    // If a unique index with the same key still exists, drop it first.
    const conflict = indexes.find(
      (index) =>
        JSON.stringify(index.key) === JSON.stringify(item.key) && index.unique
    );
    if (conflict) {
      await collection.dropIndex(conflict.name);
    }
    await collection.createIndex(item.key, { unique: false, name: item.name });
  }
}

import { describe, expect, it } from "vitest";
import {
  describePlanIndexMigration,
  findObsoleteUniqueOwnershipIndexes,
  isObsoleteUniqueOwnershipIndex,
} from "../scripts/planIndexMigration.js";

describe("plan index migration helpers", () => {
  const sampleIndexes = [
    { name: "_id_", key: { _id: 1 } },
    { name: "firebaseUid_1", key: { firebaseUid: 1 }, unique: true },
    { name: "user_1", key: { user: 1 }, unique: true },
    { name: "email_1", key: { email: 1 }, unique: true },
  ];

  it("identifies only unique single-field ownership indexes on plans", () => {
    expect(isObsoleteUniqueOwnershipIndex(sampleIndexes[1])).toBe(true);
    expect(isObsoleteUniqueOwnershipIndex(sampleIndexes[2])).toBe(true);
    expect(isObsoleteUniqueOwnershipIndex(sampleIndexes[0])).toBe(false);
    expect(isObsoleteUniqueOwnershipIndex(sampleIndexes[3])).toBe(false);

    const obsolete = findObsoleteUniqueOwnershipIndexes(sampleIndexes);
    expect(obsolete.map((index) => index.name)).toEqual([
      "firebaseUid_1",
      "user_1",
    ]);
  });

  it("plans non-unique replacement indexes without touching unrelated indexes", () => {
    const plan = describePlanIndexMigration(sampleIndexes);
    expect(plan.obsolete).toHaveLength(2);
    expect(plan.toCreate).toEqual([
      { name: "firebaseUid_1", key: { firebaseUid: 1 } },
      { name: "user_1", key: { user: 1 } },
    ]);
  });

  it("is idempotent when non-unique ownership indexes already exist", () => {
    const alreadyMigrated = [
      { name: "_id_", key: { _id: 1 } },
      { name: "firebaseUid_1", key: { firebaseUid: 1 }, unique: false },
      { name: "user_1", key: { user: 1 }, unique: false },
    ];

    const plan = describePlanIndexMigration(alreadyMigrated);
    expect(plan.obsolete).toHaveLength(0);
    expect(plan.toCreate).toHaveLength(0);
  });
});

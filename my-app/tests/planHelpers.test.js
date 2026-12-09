import { describe, expect, it } from "vitest";
import {
  cloneSemesters,
  getEmptySemesters,
  isValidObjectId,
  isValidPlanPayload,
  sanitizePlanName,
  sanitizePlanPayload,
  serializePlan,
} from "../server/planHelpers.js";

const validSemesters = getEmptySemesters().map((semester, index) =>
  index === 0
    ? {
        ...semester,
        courses: [
          {
            id: "CS-225",
            code: "CS 225",
            title: "Data Structures",
            creditHours: "4",
          },
        ],
      }
    : semester
);

describe("planHelpers", () => {
  it("builds eight empty semesters", () => {
    const semesters = getEmptySemesters();
    expect(semesters).toHaveLength(8);
    expect(semesters.every((semester) => semester.courses.length === 0)).toBe(
      true
    );
  });

  it("validates and sanitizes plan payloads", () => {
    expect(isValidPlanPayload({ name: "A", semesters: validSemesters })).toBe(
      true
    );
    expect(isValidPlanPayload({ semesters: validSemesters.slice(0, 7) })).toBe(
      false
    );

    const sanitized = sanitizePlanPayload({
      name: "  Plan B  ",
      semesters: validSemesters,
    });
    expect(sanitized.name).toBe("Plan B");
    expect(sanitized.semesters[0].courses[0].creditHours).toBe("4");
  });

  it("clones semester course snapshots independently", () => {
    const cloned = cloneSemesters(validSemesters);
    cloned[0].courses[0].title = "Changed";
    expect(validSemesters[0].courses[0].title).toBe("Data Structures");
  });

  it("serializes plan documents with ids", () => {
    const serialized = serializePlan({
      _id: { toString: () => "507f1f77bcf86cd799439011" },
      name: "My Academic Plan",
      semesters: validSemesters,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-02",
    });

    expect(serialized.id).toBe("507f1f77bcf86cd799439011");
    expect(serialized.name).toBe("My Academic Plan");
    expect(serialized.semesters).toHaveLength(8);
  });

  it("validates object ids and plan names", () => {
    expect(isValidObjectId("507f1f77bcf86cd799439011")).toBe(true);
    expect(isValidObjectId("not-an-id")).toBe(false);
    expect(sanitizePlanName("  ")).toBe("My Academic Plan");
    expect(sanitizePlanName("Custom", "Fallback")).toBe("Custom");
  });
});

import { describe, expect, it } from "vitest";
import {
  getEmptySemesters,
  isValidPlanPayload,
  sanitizePlanPayload,
} from "../server/planHelpers.js";

describe("planHelpers", () => {
  it("builds an eight-semester empty scaffold", () => {
    const semesters = getEmptySemesters();
    expect(semesters).toHaveLength(8);
    expect(semesters[0].id).toBe("freshman-fall");
    expect(semesters[7].id).toBe("senior-spring");
  });

  it("validates and sanitizes plan payloads", () => {
    const payload = {
      name: "  My Plan  ",
      semesters: getEmptySemesters().map((semester, index) =>
        index === 1
          ? {
              ...semester,
              courses: [
                {
                  id: " MATH-241 ",
                  code: " MATH 241 ",
                  title: " Calculus III ",
                  creditHours: 4,
                },
              ],
            }
          : semester
      ),
    };

    expect(isValidPlanPayload(payload)).toBe(true);

    const sanitized = sanitizePlanPayload(payload);
    expect(sanitized.name).toBe("My Plan");
    expect(sanitized.semesters[1].courses[0]).toEqual({
      id: "MATH-241",
      code: "MATH 241",
      title: "Calculus III",
      creditHours: "4",
    });
  });
});

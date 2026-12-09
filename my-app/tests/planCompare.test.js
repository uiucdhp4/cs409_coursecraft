import { describe, expect, it } from "vitest";
import { getEmptyPlan } from "../src/data.js";
import { comparePlans, formatCreditSummary, summarizeCredits } from "../src/planStats.js";

function withCourse(plan, semesterId, course) {
  return {
    ...plan,
    semesters: plan.semesters.map((semester) =>
      semester.id === semesterId
        ? { ...semester, courses: [...semester.courses, course] }
        : semester
    ),
  };
}

describe("plan comparison helpers", () => {
  it("summarizes known and unknown credit hours", () => {
    const summary = summarizeCredits([
      { creditHours: "3" },
      { creditHours: "1 TO 4" },
      { creditHours: "" },
    ]);
    expect(summary.known).toBe(4);
    expect(summary.unknown).toBe(1);
    expect(formatCreditSummary(summary)).toContain("unknown/variable");
  });

  it("detects added, removed, and moved courses between plans", () => {
    let planA = getEmptyPlan();
    let planB = getEmptyPlan();

    planA = withCourse(planA, "freshman-fall", {
      id: "CS-124",
      code: "CS 124",
      title: "Intro I",
      creditHours: "3",
    });
    planA = withCourse(planA, "freshman-spring", {
      id: "CS-128",
      code: "CS 128",
      title: "Intro II",
      creditHours: "3",
    });

    planB = withCourse(planB, "freshman-fall", {
      id: "CS-124",
      code: "CS 124",
      title: "Intro I",
      creditHours: "3",
    });
    planB = withCourse(planB, "sophomore-fall", {
      id: "CS-128",
      code: "CS 128",
      title: "Intro II",
      creditHours: "3",
    });
    planB = withCourse(planB, "junior-fall", {
      id: "CS-225",
      code: "CS 225",
      title: "Data Structures",
      creditHours: "4",
    });

    const comparison = comparePlans(planA, planB);
    expect(comparison.onlyInA).toHaveLength(0);
    expect(comparison.onlyInB.map((item) => item.course.id)).toEqual(["CS-225"]);
    expect(comparison.moved).toHaveLength(1);
    expect(comparison.moved[0].course.id).toBe("CS-128");
    expect(comparison.totalsA.courseCount).toBe(2);
    expect(comparison.totalsB.courseCount).toBe(3);
  });
});

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/apiClient", () => ({ getPlanFeedback: vi.fn() }));
import Planner from "../src/Planner";
import PlanFeedback from "../src/PlanFeedback";

function makePlan(id, name) {
  return { id, name, semesters: [{ id: "freshman-fall", academicYear: "Freshman", term: "Fall", courses: [{ id: "CS-124", code: "CS 124", title: "Intro", creditHours: "3" }] }] };
}

describe("selected plan feedback", () => {
  it("binds feedback to the selected plan identity even when courses are identical", () => {
    const first = makePlan("plan-one", "Plan One");
    const second = makePlan("plan-two", "Plan Two");
    function feedback(plan) {
      const tree = Planner({ plan, plans: [], activePlanId: plan.id, planBusy: false });
      return React.Children.toArray(tree.props.children).find((child) => child.type === PlanFeedback);
    }
    const a = feedback(first);
    const b = feedback(second);
    expect(a.props.plan).toBe(first);
    expect(b.props.plan).toBe(second);
    expect(a.key).not.toBe(b.key);
  });

  it("labels the review and disables requests while a plan is switching", () => {
    const html = renderToStaticMarkup(React.createElement(PlanFeedback, { plan: makePlan("plan-two", "Plan Two"), planBusy: true }));
    expect(html).toContain("Get feedback on Plan Two");
    expect(html).toMatch(/<button[^>]*disabled/);
  });
});

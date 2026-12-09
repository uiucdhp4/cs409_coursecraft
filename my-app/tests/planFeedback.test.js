import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

vi.mock("../server/middleware/auth.js", () => ({
  requireAuth: (req, res, next) => {
    if (!req.headers.authorization) return res.status(401).json({ error: "Sign in required" });
    req.firebaseUser = { uid: "test-user", email: "private@example.com" };
    next();
  },
}));

import router from "../server/routes/planFeedback.js";
const app = express();
app.use(express.json());
app.use("/api/plan-feedback", router);

function plan(courses = []) {
  return { semesters: Array.from({ length: 8 }, (_, index) => ({
    academicYear: `Year ${Math.floor(index / 2) + 1}`,
    term: index % 2 ? "Spring" : "Fall",
    courses: index === 0 ? courses : [],
  })) };
}

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Gemini plan feedback", () => {
  it("requires sign-in and a nonempty plan", async () => {
    expect((await request(app).post("/api/plan-feedback").send({ plan: plan() })).status).toBe(401);
    expect((await request(app).post("/api/plan-feedback").set("Authorization", "Bearer test").send({ plan: plan() })).status).toBe(400);
  });

  it("reports missing configuration without sending a request", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const result = await request(app).post("/api/plan-feedback").set("Authorization", "Bearer test")
      .send({ plan: plan([{ code: "CS 124", title: "Introduction to CS", creditHours: "3 hours" }]) });
    expect(result.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends course choices without account information and returns Gemini feedback", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "A balanced start. Check your requirements with an advisor." }] } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await request(app).post("/api/plan-feedback").set("Authorization", "Bearer test")
      .send({ plan: plan([{ code: "CS 124", title: "Introduction to CS", creditHours: "3 hours" }]) });
    expect(result.status).toBe(200);
    expect(result.body.feedback).toContain("balanced start");
    const options = fetchMock.mock.calls[0][1];
    expect(options.headers["x-goog-api-key"]).toBe("test-key");
    expect(options.body).toContain("CS 124");
    expect(options.body).not.toContain("private@example.com");
    expect(JSON.stringify(result.body)).not.toContain("test-key");
  });

  it("retries a temporary Gemini outage once", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Check your plan with an advisor." }] } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await request(app).post("/api/plan-feedback").set("Authorization", "Bearer test")
      .send({ plan: plan([{ code: "CS 124", title: "Introduction to CS", creditHours: "3 hours" }]) });
    expect(result.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

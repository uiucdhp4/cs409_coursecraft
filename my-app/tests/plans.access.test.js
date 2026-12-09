import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const verifyIdToken = vi.fn();
const planStore = new Map();

vi.mock("../server/firebaseAdmin.js", () => ({
  getAuth: () => ({ verifyIdToken }),
  initializeFirebaseAdmin: () => ({}),
}));

vi.mock("../server/models/User.js", () => ({
  User: {
    findOne: vi.fn(async ({ firebaseUid }) => ({
      _id: `user-${firebaseUid}`,
      firebaseUid,
      email: `${firebaseUid}@example.com`,
    })),
    create: vi.fn(),
  },
}));

vi.mock("../server/models/Plan.js", () => {
  class MockPlan {
    constructor(data) {
      Object.assign(this, data);
      this._id = data._id || `plan-${data.firebaseUid}`;
      this.updatedAt = new Date();
    }

    async save() {
      planStore.set(this.firebaseUid, this);
      return this;
    }

    static async findOne({ firebaseUid }) {
      return planStore.get(firebaseUid) || null;
    }

    static async create(data) {
      if (planStore.has(data.firebaseUid)) {
        const err = new Error("duplicate");
        err.code = 11000;
        throw err;
      }
      const plan = new MockPlan(data);
      planStore.set(data.firebaseUid, plan);
      return plan;
    }

    static async findOneAndUpdate({ firebaseUid }, update, options) {
      const existing = planStore.get(firebaseUid);
      if (!existing) return null;
      Object.assign(existing, update.$set || {});
      if (options?.new) return existing;
      return existing;
    }
  }

  return { Plan: MockPlan };
});

import plansRouter from "../server/routes/plans.js";
import { getEmptySemesters } from "../server/planHelpers.js";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/plans", plansRouter);
  return app;
}

function authAs(uid) {
  verifyIdToken.mockResolvedValue({
    uid,
    email: `${uid}@example.com`,
  });
}

describe("user-specific plan access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    planStore.clear();
  });

  it("rejects unauthenticated plan requests", async () => {
    const response = await request(buildApp()).get("/api/plans/current");
    expect(response.status).toBe(401);
  });

  it("creates an empty plan for a new authenticated user", async () => {
    authAs("user-a");

    const response = await request(buildApp())
      .get("/api/plans/current")
      .set("Authorization", "Bearer token-a");

    expect(response.status).toBe(200);
    expect(response.body.semesters).toHaveLength(8);
    expect(response.body.semesters.every((s) => s.courses.length === 0)).toBe(
      true
    );
  });

  it("keeps plans isolated between two users", async () => {
    authAs("user-a");
    const payload = {
      name: "Alice Plan",
      semesters: getEmptySemesters().map((semester, index) =>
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
      ),
    };

    const saveA = await request(buildApp())
      .put("/api/plans/current")
      .set("Authorization", "Bearer token-a")
      .send(payload);

    expect(saveA.status).toBe(200);
    expect(saveA.body.semesters[0].courses[0].code).toBe("CS 225");

    authAs("user-b");
    const loadB = await request(buildApp())
      .get("/api/plans/current")
      .set("Authorization", "Bearer token-b");

    expect(loadB.status).toBe(200);
    expect(loadB.body.semesters[0].courses).toHaveLength(0);

    authAs("user-a");
    const loadA = await request(buildApp())
      .get("/api/plans/current")
      .set("Authorization", "Bearer token-a");

    expect(loadA.status).toBe(200);
    expect(loadA.body.semesters[0].courses[0].id).toBe("CS-225");
  });

  it("rejects invalid plan payloads", async () => {
    authAs("user-a");

    const response = await request(buildApp())
      .put("/api/plans/current")
      .set("Authorization", "Bearer token-a")
      .send({ name: "Broken", semesters: [] });

    expect(response.status).toBe(400);
  });
});

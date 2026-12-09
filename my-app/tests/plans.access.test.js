import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getEmptySemesters } from "../server/planHelpers.js";

const verifyIdToken = vi.fn();
const planStore = new Map();
const userStore = new Map();

function oid(label) {
  return new mongoose.Types.ObjectId(
    Buffer.from(label.padEnd(12, "0")).toString("hex").slice(0, 24)
  );
}

function makePlanDoc({ id, firebaseUid, userId, name, semesters }) {
  const _id = id || new mongoose.Types.ObjectId();
  return {
    _id,
    firebaseUid,
    user: userId,
    name,
    semesters: semesters || getEmptySemesters(),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    async save() {
      this.updatedAt = new Date();
      planStore.set(this._id.toString(), this);
      return this;
    },
    async deleteOne() {
      planStore.delete(this._id.toString());
    },
  };
}

function makeUserDoc({ uid, email, activePlanId = null }) {
  const _id = oid(`user-${uid}`);
  return {
    _id,
    firebaseUid: uid,
    email,
    activePlanId,
    async save() {
      userStore.set(uid, this);
      return this;
    },
  };
}

vi.mock("../server/firebaseAdmin.js", () => ({
  getAuth: () => ({ verifyIdToken }),
  initializeFirebaseAdmin: () => ({}),
}));

vi.mock("../server/models/User.js", () => ({
  User: {
    findOne: vi.fn(async ({ firebaseUid }) => userStore.get(firebaseUid) || null),
    create: vi.fn(async (data) => {
      const user = makeUserDoc({
        uid: data.firebaseUid,
        email: data.email,
        activePlanId: data.activePlanId || null,
      });
      userStore.set(data.firebaseUid, user);
      return user;
    }),
  },
}));

vi.mock("../server/models/Plan.js", () => ({
  Plan: {
    find: vi.fn((query) => ({
      sort: async () =>
        [...planStore.values()]
          .filter((plan) => plan.firebaseUid === query.firebaseUid)
          .sort((a, b) => a.createdAt - b.createdAt),
    })),
    findOne: vi.fn(async (query) => {
      if (query._id && query.firebaseUid) {
        const plan = planStore.get(String(query._id));
        if (!plan) return null;
        return plan.firebaseUid === query.firebaseUid ? plan : null;
      }
      if (query.firebaseUid) {
        return (
          [...planStore.values()].find(
            (plan) => plan.firebaseUid === query.firebaseUid
          ) || null
        );
      }
      return null;
    }),
    create: vi.fn(async (data) => {
      const plan = makePlanDoc({
        firebaseUid: data.firebaseUid,
        userId: data.user,
        name: data.name,
        semesters: data.semesters,
      });
      planStore.set(plan._id.toString(), plan);
      return plan;
    }),
  },
}));

import plansRouter from "../server/routes/plans.js";

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/plans", plansRouter);
  return app;
}

async function asUser(uid, email = `${uid}@illinois.edu`) {
  verifyIdToken.mockResolvedValue({ uid, email });
  if (!userStore.has(uid)) {
    userStore.set(uid, makeUserDoc({ uid, email }));
  }
  return userStore.get(uid);
}

describe("multi-plan API access and isolation", () => {
  beforeEach(() => {
    planStore.clear();
    userStore.clear();
    vi.clearAllMocks();
  });

  it("rejects unauthenticated plan requests", async () => {
    const response = await request(buildApp()).get("/api/plans");
    expect(response.status).toBe(401);
  });

  it("creates an initial plan for existing single-plan users and keeps their courses", async () => {
    await asUser("alice");
    const existing = makePlanDoc({
      firebaseUid: "alice",
      userId: userStore.get("alice")._id,
      name: "My Academic Plan",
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
    });
    planStore.set(existing._id.toString(), existing);
    userStore.get("alice").activePlanId = existing._id;

    const response = await request(buildApp())
      .get("/api/plans")
      .set("Authorization", "Bearer token");

    expect(response.status).toBe(200);
    expect(response.body.plans).toHaveLength(1);
    expect(response.body.plans[0].semesters[0].courses[0].code).toBe("CS 225");
    expect(response.body.activePlanId).toBe(existing._id.toString());
  });

  it("allows a user to create multiple independent plans", async () => {
    await asUser("alice");

    const first = await request(buildApp())
      .get("/api/plans")
      .set("Authorization", "Bearer token");
    expect(first.status).toBe(200);
    expect(first.body.plans).toHaveLength(1);

    const created = await request(buildApp())
      .post("/api/plans")
      .set("Authorization", "Bearer token")
      .send({ name: "Plan B" });

    expect(created.status).toBe(201);
    expect(created.body.name).toBe("Plan B");
    expect(created.body.semesters.every((s) => s.courses.length === 0)).toBe(
      true
    );

    const listed = await request(buildApp())
      .get("/api/plans")
      .set("Authorization", "Bearer token");
    expect(listed.body.plans).toHaveLength(2);
  });

  it("keeps courses added to plan A out of plan B", async () => {
    await asUser("alice");
    await request(buildApp())
      .get("/api/plans")
      .set("Authorization", "Bearer token");

    const planAId = [...planStore.keys()][0];
    const planB = await request(buildApp())
      .post("/api/plans")
      .set("Authorization", "Bearer token")
      .send({ name: "Plan B" });

    const semesters = getEmptySemesters().map((semester, index) =>
      index === 0
        ? {
            ...semester,
            courses: [
              {
                id: "CS-124",
                code: "CS 124",
                title: "Intro",
                creditHours: "3",
              },
            ],
          }
        : semester
    );

    const savedA = await request(buildApp())
      .put(`/api/plans/${planAId}`)
      .set("Authorization", "Bearer token")
      .send({ name: "Plan A", semesters });

    expect(savedA.status).toBe(200);
    expect(savedA.body.semesters[0].courses).toHaveLength(1);

    const loadedB = await request(buildApp())
      .get(`/api/plans/${planB.body.id}`)
      .set("Authorization", "Bearer token");

    expect(loadedB.body.semesters[0].courses).toHaveLength(0);
  });

  it("duplicates plans independently and supports rename/delete", async () => {
    await asUser("alice");
    const initial = await request(buildApp())
      .get("/api/plans")
      .set("Authorization", "Bearer token");
    const sourceId = initial.body.plans[0].id;

    const withCourse = getEmptySemesters().map((semester, index) =>
      index === 0
        ? {
            ...semester,
            courses: [
              {
                id: "MATH-221",
                code: "MATH 221",
                title: "Calculus I",
                creditHours: "5",
              },
            ],
          }
        : semester
    );

    await request(buildApp())
      .put(`/api/plans/${sourceId}`)
      .set("Authorization", "Bearer token")
      .send({ name: "Original", semesters: withCourse });

    const duplicated = await request(buildApp())
      .post(`/api/plans/${sourceId}/duplicate`)
      .set("Authorization", "Bearer token")
      .send({ name: "Copy" });

    expect(duplicated.status).toBe(201);
    expect(duplicated.body.name).toBe("Copy");
    expect(duplicated.body.semesters[0].courses[0].code).toBe("MATH 221");
    expect(duplicated.body.id).not.toBe(sourceId);

    duplicated.body.semesters[0].courses[0].title = "Changed locally";
    expect(planStore.get(sourceId).semesters[0].courses[0].title).toBe(
      "Calculus I"
    );

    const renamed = await request(buildApp())
      .put(`/api/plans/${duplicated.body.id}`)
      .set("Authorization", "Bearer token")
      .send({
        name: "Renamed Copy",
        semesters: duplicated.body.semesters,
      });
    expect(renamed.body.name).toBe("Renamed Copy");

    const deleted = await request(buildApp())
      .delete(`/api/plans/${duplicated.body.id}`)
      .set("Authorization", "Bearer token");
    expect(deleted.status).toBe(200);
    expect(deleted.body.activePlanId).toBe(sourceId);

    const blocked = await request(buildApp())
      .delete(`/api/plans/${sourceId}`)
      .set("Authorization", "Bearer token");
    expect(blocked.status).toBe(400);
  });

  it("prevents one user from reading or modifying another user's plan", async () => {
    await asUser("alice");
    const alicePlans = await request(buildApp())
      .get("/api/plans")
      .set("Authorization", "Bearer token");
    const alicePlanId = alicePlans.body.plans[0].id;

    await asUser("bob");
    verifyIdToken.mockResolvedValue({ uid: "bob", email: "bob@illinois.edu" });

    const read = await request(buildApp())
      .get(`/api/plans/${alicePlanId}`)
      .set("Authorization", "Bearer token");
    expect(read.status).toBe(404);

    const write = await request(buildApp())
      .put(`/api/plans/${alicePlanId}`)
      .set("Authorization", "Bearer token")
      .send({
        name: "Hijacked",
        semesters: getEmptySemesters(),
      });
    expect(write.status).toBe(404);

    const duplicate = await request(buildApp())
      .post(`/api/plans/${alicePlanId}/duplicate`)
      .set("Authorization", "Bearer token");
    expect(duplicate.status).toBe(404);

    const remove = await request(buildApp())
      .delete(`/api/plans/${alicePlanId}`)
      .set("Authorization", "Bearer token");
    expect(remove.status).toBe(404);
  });

  it("saves to the explicit plan id rather than an arbitrary ownership match", async () => {
    await asUser("alice");
    await request(buildApp())
      .get("/api/plans")
      .set("Authorization", "Bearer token");

    const planAId = [...planStore.keys()][0];
    const planB = await request(buildApp())
      .post("/api/plans")
      .set("Authorization", "Bearer token")
      .send({ name: "Plan B" });

    const payloadA = {
      name: "Plan A edited",
      semesters: getEmptySemesters().map((semester, index) =>
        index === 0
          ? {
              ...semester,
              courses: [
                {
                  id: "CS-409",
                  code: "CS 409",
                  title: "Web",
                  creditHours: "3",
                },
              ],
            }
          : semester
      ),
    };

    const saveA = await request(buildApp())
      .put(`/api/plans/${planAId}`)
      .set("Authorization", "Bearer token")
      .send(payloadA);

    expect(saveA.status).toBe(200);
    expect(planStore.get(planAId).name).toBe("Plan A edited");
    expect(planStore.get(planB.body.id).name).toBe("Plan B");
    expect(planStore.get(planB.body.id).semesters[0].courses).toHaveLength(0);
  });
});

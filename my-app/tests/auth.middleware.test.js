import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const verifyIdToken = vi.fn();

vi.mock("../server/firebaseAdmin.js", () => ({
  getAuth: () => ({ verifyIdToken }),
  initializeFirebaseAdmin: () => ({}),
}));

vi.mock("../server/models/User.js", () => ({
  User: {
    findOne: vi.fn(),
    create: vi.fn(),
  },
}));

import { ensureUser, requireAuth } from "../server/middleware/auth.js";
import { User } from "../server/models/User.js";

function buildApp() {
  const app = express();
  app.get("/protected", requireAuth, ensureUser, (req, res) => {
    res.json({
      uid: req.firebaseUser.uid,
      email: req.dbUser.email,
    });
  });
  return app;
}

describe("auth middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects missing Authorization headers", async () => {
    const response = await request(buildApp()).get("/protected");
    expect(response.status).toBe(401);
  });

  it("rejects invalid tokens", async () => {
    verifyIdToken.mockRejectedValueOnce(new Error("bad token"));
    const response = await request(buildApp())
      .get("/protected")
      .set("Authorization", "Bearer bad");
    expect(response.status).toBe(401);
  });

  it("attaches the authenticated user profile", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "user-1",
      email: "student@illinois.edu",
    });
    User.findOne.mockResolvedValueOnce({
      _id: "db-user-1",
      firebaseUid: "user-1",
      email: "student@illinois.edu",
      save: vi.fn(),
    });

    const response = await request(buildApp())
      .get("/protected")
      .set("Authorization", "Bearer good");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      uid: "user-1",
      email: "student@illinois.edu",
    });
  });
});

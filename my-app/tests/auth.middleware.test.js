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

describe("requireAuth middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when Authorization header is missing", async () => {
    const response = await request(buildApp()).get("/protected");
    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/authorization/i);
  });

  it("returns 401 when token is invalid", async () => {
    verifyIdToken.mockRejectedValueOnce(new Error("bad token"));

    const response = await request(buildApp())
      .get("/protected")
      .set("Authorization", "Bearer bad-token");

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/invalid or expired/i);
  });

  it("attaches verified user and creates Mongo profile when missing", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "firebase-uid-1",
      email: "student@example.com",
    });
    User.findOne.mockResolvedValueOnce(null);
    User.create.mockResolvedValueOnce({
      _id: "mongo-user-1",
      firebaseUid: "firebase-uid-1",
      email: "student@example.com",
    });

    const response = await request(buildApp())
      .get("/protected")
      .set("Authorization", "Bearer good-token");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      uid: "firebase-uid-1",
      email: "student@example.com",
    });
    expect(User.create).toHaveBeenCalledWith({
      firebaseUid: "firebase-uid-1",
      email: "student@example.com",
    });
  });
});

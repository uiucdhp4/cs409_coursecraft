import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import courseExplorerRouter from "../server/routes/courseExplorer.js";

const app = express();
app.use("/api/course-explorer", courseExplorerRouter);

afterEach(() => vi.unstubAllGlobals());

describe("Course Explorer proxy", () => {
  it("retries an empty 202 and shares and caches the successful response", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("", { status: 202 }))
      .mockResolvedValue(new Response("<subject><cascadingCourses/></subject>", {
        headers: { "Content-Type": "application/xml" },
      }));
    vi.stubGlobal("fetch", fetchMock);
    const path = "/api/course-explorer/catalog/2026/fall/TEST.xml?mode=cascade";
    const [first, second] = await Promise.all([request(app).get(path), request(app).get(path)]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((await request(app).get(path)).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns an error without caching when the upstream remains unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const path = "/api/course-explorer/catalog/2026/fall/FAIL.xml?mode=cascade";
    expect((await request(app).get(path)).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    fetchMock.mockResolvedValue(new Response("<subject/>", { headers: { "Content-Type": "application/xml" } }));
    expect((await request(app).get(path)).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  }, 10000);
});

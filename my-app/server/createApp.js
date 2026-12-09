import cors from "cors";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerRoutes } from "./routes/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.join(__dirname, "..", "dist");

function parseAllowedOrigins() {
  const raw = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function createApp() {
  const app = express();
  const allowedOrigins = parseAllowedOrigins();

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error("Not allowed by CORS"));
      },
      allowedHeaders: [
        "Authorization",
        "Content-Type",
        "X-Requested-With",
        "X-HTTP-Method-Override",
        "Accept",
      ],
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    })
  );

  app.use(express.urlencoded({ extended: true }));
  app.use(express.json({ limit: "1mb" }));

  registerRoutes(app);

  if (process.env.SERVE_FRONTEND === "true") {
    app.use(express.static(distPath));
    app.get(/.*/, (req, res, next) => {
      if (req.path.startsWith("/api/")) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.use((err, _req, res, _next) => {
    if (err?.message === "Not allowed by CORS") {
      return res.status(403).json({ error: "Origin not allowed." });
    }
    return res.status(500).json({ error: "Unexpected server error." });
  });

  return app;
}

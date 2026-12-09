import plansRouter from "./plans.js";
import courseExplorerRouter from "./courseExplorer.js";
import planFeedbackRouter from "./planFeedback.js";

export function registerRoutes(app) {
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api/plans", plansRouter);
  app.use("/api/plan-feedback", planFeedbackRouter);
  app.use("/api/course-explorer", courseExplorerRouter);
}

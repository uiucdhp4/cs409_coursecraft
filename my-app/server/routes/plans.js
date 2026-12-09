import { Router } from "express";
import { ensureUser, requireAuth } from "../middleware/auth.js";
import { Plan } from "../models/Plan.js";
import {
  cloneSemesters,
  getEmptySemesters,
  isValidObjectId,
  isValidPlanPayload,
  sanitizePlanName,
  sanitizePlanPayload,
  serializePlan,
  serializePlanSummary,
} from "../planHelpers.js";

const router = Router();

router.use(requireAuth, ensureUser);

async function listOwnedPlans(dbUser) {
  return Plan.find({ firebaseUid: dbUser.firebaseUid }).sort({ createdAt: 1 });
}

async function findOwnedPlan(planId, dbUser) {
  if (!isValidObjectId(planId)) return null;
  return Plan.findOne({
    _id: planId,
    firebaseUid: dbUser.firebaseUid,
  });
}

async function createDefaultPlan(dbUser) {
  try {
    return await Plan.create({
      firebaseUid: dbUser.firebaseUid,
      user: dbUser._id,
      name: "My Academic Plan",
      semesters: getEmptySemesters(),
    });
  } catch (err) {
    // Concurrent first-plan creation: reload whatever plans now exist.
    const existing = await listOwnedPlans(dbUser);
    if (existing.length > 0) return existing[0];
    throw err;
  }
}

async function ensureUserPlans(dbUser) {
  let plans = await listOwnedPlans(dbUser);
  if (plans.length === 0) {
    const created = await createDefaultPlan(dbUser);
    plans = created ? await listOwnedPlans(dbUser) : [];
  }

  if (plans.length === 0) {
    throw new Error("Could not initialize academic plans.");
  }

  const ownedIds = new Set(plans.map((plan) => plan._id.toString()));
  let activePlanId = dbUser.activePlanId ? dbUser.activePlanId.toString() : "";

  if (!activePlanId || !ownedIds.has(activePlanId)) {
    activePlanId = plans[0]._id.toString();
    dbUser.activePlanId = plans[0]._id;
    await dbUser.save();
  }

  return { plans, activePlanId };
}

async function setActivePlan(dbUser, planId) {
  if (!isValidObjectId(planId)) {
    return { error: "Invalid plan id.", status: 400 };
  }

  const plan = await findOwnedPlan(planId, dbUser);
  if (!plan) {
    return { error: "Plan not found.", status: 404 };
  }

  if (dbUser.activePlanId?.toString() !== planId) {
    dbUser.activePlanId = plan._id;
    await dbUser.save();
  }

  return { plan, activePlanId: planId };
}

// GET /api/plans — list plans for the authenticated user
router.get("/", async (req, res) => {
  try {
    const { plans, activePlanId } = await ensureUserPlans(req.dbUser);
    return res.json({
      plans: plans.map(serializePlan),
      summaries: plans.map(serializePlanSummary),
      activePlanId,
    });
  } catch {
    return res.status(500).json({ error: "Could not load academic plans." });
  }
});

// PUT /api/plans/active — persist the selected active plan for this user
router.put("/active", async (req, res) => {
  try {
    const planId = req.body?.planId;
    const result = await setActivePlan(req.dbUser, planId);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({
      activePlanId: result.activePlanId,
      plan: serializePlan(result.plan),
    });
  } catch {
    return res.status(500).json({ error: "Could not update active plan." });
  }
});

// POST /api/plans — create a new empty plan
router.post("/", async (req, res) => {
  try {
    const name = sanitizePlanName(req.body?.name, "Plan A");
    const plan = await Plan.create({
      firebaseUid: req.dbUser.firebaseUid,
      user: req.dbUser._id,
      name,
      semesters: getEmptySemesters(),
    });

    req.dbUser.activePlanId = plan._id;
    await req.dbUser.save();

    return res.status(201).json(serializePlan(plan));
  } catch {
    return res.status(500).json({ error: "Could not create academic plan." });
  }
});

// Compatibility: active plan helpers (prefer /:planId going forward)
router.get("/current", async (req, res) => {
  try {
    const { plans, activePlanId } = await ensureUserPlans(req.dbUser);
    const plan = plans.find((item) => item._id.toString() === activePlanId);
    if (!plan) {
      return res.status(500).json({ error: "Could not load academic plan." });
    }
    return res.json(serializePlan(plan));
  } catch {
    return res.status(500).json({ error: "Could not load academic plan." });
  }
});

router.put("/current", async (req, res) => {
  try {
    if (!isValidPlanPayload(req.body)) {
      return res.status(400).json({
        error:
          "Invalid plan payload. Expected name and exactly 8 semesters with course snapshots.",
      });
    }

    const { plans, activePlanId } = await ensureUserPlans(req.dbUser);
    const plan = plans.find((item) => item._id.toString() === activePlanId);
    if (!plan) {
      return res.status(404).json({ error: "Plan not found." });
    }

    const sanitized = sanitizePlanPayload(req.body);
    plan.name = sanitized.name;
    plan.semesters = sanitized.semesters;
    await plan.save();
    return res.json(serializePlan(plan));
  } catch {
    return res.status(500).json({ error: "Could not save academic plan." });
  }
});

router.get("/:planId", async (req, res) => {
  try {
    const plan = await findOwnedPlan(req.params.planId, req.dbUser);
    if (!plan) {
      return res.status(404).json({ error: "Plan not found." });
    }
    return res.json(serializePlan(plan));
  } catch {
    return res.status(500).json({ error: "Could not load academic plan." });
  }
});

router.put("/:planId", async (req, res) => {
  try {
    if (!isValidPlanPayload(req.body)) {
      return res.status(400).json({
        error:
          "Invalid plan payload. Expected name and exactly 8 semesters with course snapshots.",
      });
    }

    const plan = await findOwnedPlan(req.params.planId, req.dbUser);
    if (!plan) {
      return res.status(404).json({ error: "Plan not found." });
    }

    const sanitized = sanitizePlanPayload(req.body);
    plan.name = sanitized.name;
    plan.semesters = sanitized.semesters;
    await plan.save();
    return res.json(serializePlan(plan));
  } catch {
    return res.status(500).json({ error: "Could not save academic plan." });
  }
});

router.delete("/:planId", async (req, res) => {
  try {
    const plan = await findOwnedPlan(req.params.planId, req.dbUser);
    if (!plan) {
      return res.status(404).json({ error: "Plan not found." });
    }

    const plans = await listOwnedPlans(req.dbUser);
    if (plans.length <= 1) {
      return res.status(400).json({
        error: "You cannot delete your only academic plan.",
      });
    }

    const deletedId = plan._id.toString();
    await plan.deleteOne();

    let activePlanId = req.dbUser.activePlanId?.toString() || "";
    if (activePlanId === deletedId) {
      const remaining = plans.filter((item) => item._id.toString() !== deletedId);
      activePlanId = remaining[0]._id.toString();
      req.dbUser.activePlanId = remaining[0]._id;
      await req.dbUser.save();
    }

    return res.json({ ok: true, deletedPlanId: deletedId, activePlanId });
  } catch {
    return res.status(500).json({ error: "Could not delete academic plan." });
  }
});

router.post("/:planId/duplicate", async (req, res) => {
  try {
    const source = await findOwnedPlan(req.params.planId, req.dbUser);
    if (!source) {
      return res.status(404).json({ error: "Plan not found." });
    }

    const copyName = sanitizePlanName(
      req.body?.name,
      `${source.name} (Copy)`
    );

    const duplicate = await Plan.create({
      firebaseUid: req.dbUser.firebaseUid,
      user: req.dbUser._id,
      name: copyName,
      semesters: cloneSemesters(source.semesters),
    });

    req.dbUser.activePlanId = duplicate._id;
    await req.dbUser.save();

    return res.status(201).json(serializePlan(duplicate));
  } catch {
    return res.status(500).json({ error: "Could not duplicate academic plan." });
  }
});

export default router;

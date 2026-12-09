import { Router } from "express";
import { ensureUser, requireAuth } from "../middleware/auth.js";
import { Plan } from "../models/Plan.js";
import {
  getEmptySemesters,
  isValidPlanPayload,
  sanitizePlanPayload,
  serializePlan,
} from "../planHelpers.js";

const router = Router();

router.use(requireAuth, ensureUser);

async function findOrCreatePlanForUser(dbUser) {
  let plan = await Plan.findOne({ firebaseUid: dbUser.firebaseUid });

  if (!plan) {
    try {
      plan = await Plan.create({
        firebaseUid: dbUser.firebaseUid,
        user: dbUser._id,
        name: "My Academic Plan",
        semesters: getEmptySemesters(),
      });
    } catch (err) {
      if (err?.code === 11000) {
        plan = await Plan.findOne({ firebaseUid: dbUser.firebaseUid });
      } else {
        throw err;
      }
    }
  }

  return plan;
}

router.get("/current", async (req, res) => {
  try {
    const plan = await findOrCreatePlanForUser(req.dbUser);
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

    const sanitized = sanitizePlanPayload(req.body);
    let plan = await Plan.findOne({ firebaseUid: req.dbUser.firebaseUid });

    if (!plan) {
      plan = await Plan.create({
        firebaseUid: req.dbUser.firebaseUid,
        user: req.dbUser._id,
        name: sanitized.name,
        semesters: sanitized.semesters,
      });
    } else {
      plan.name = sanitized.name;
      plan.semesters = sanitized.semesters;
      await plan.save();
    }

    return res.json(serializePlan(plan));
  } catch (err) {
    if (err?.code === 11000) {
      try {
        const sanitized = sanitizePlanPayload(req.body);
        const plan = await Plan.findOneAndUpdate(
          { firebaseUid: req.dbUser.firebaseUid },
          {
            $set: {
              name: sanitized.name,
              semesters: sanitized.semesters,
              user: req.dbUser._id,
            },
          },
          { new: true }
        );
        if (plan) return res.json(serializePlan(plan));
      } catch {}
    }
    return res.status(500).json({ error: "Could not save academic plan." });
  }
});

export default router;

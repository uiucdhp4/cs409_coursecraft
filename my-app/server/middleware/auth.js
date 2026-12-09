import { getAuth } from "../firebaseAdmin.js";
import { User } from "../models/User.js";

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");

    if (scheme !== "Bearer" || !token) {
      return res.status(401).json({ error: "Missing or invalid Authorization header." });
    }

    const decoded = await getAuth().verifyIdToken(token);
    req.firebaseUser = {
      uid: decoded.uid,
      email: decoded.email || "",
    };
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired authentication token." });
  }
}

export async function ensureUser(req, res, next) {
  try {
    const { uid, email } = req.firebaseUser;
    if (!uid) {
      return res.status(401).json({ error: "Invalid authentication token." });
    }

    const normalizedEmail = (email || "").trim().toLowerCase() || `${uid}@users.local`;

    let user = await User.findOne({ firebaseUid: uid });

    if (!user) {
      try {
        user = await User.create({
          firebaseUid: uid,
          email: normalizedEmail,
        });
      } catch (err) {
        if (err?.code === 11000) {
          user = await User.findOne({ firebaseUid: uid });
        } else {
          throw err;
        }
      }
    } else if (email && user.email !== normalizedEmail) {
      user.email = normalizedEmail;
      await user.save();
    }

    if (!user) {
      return res.status(500).json({ error: "Could not create user profile." });
    }

    req.dbUser = user;
    return next();
  } catch {
    return res.status(500).json({ error: "Could not resolve user profile." });
  }
}

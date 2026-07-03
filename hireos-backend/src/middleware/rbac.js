// src/middleware/rbac.js
import prisma from "../config/db.js";

// Role hierarchy: ADMIN > HR > RECRUITER
const ROLE_WEIGHT = { ADMIN: 3, HR: 2, RECRUITER: 1 };

/**
 * Allow only users with the specified role(s).
 * Usage: router.delete("/jobs/:id", authenticate, rbac("ADMIN", "HR"), controller)
 *
 * SECURITY: this re-checks the user's role from the database on every call
 * instead of trusting req.user.role from the JWT payload. The JWT is signed
 * at login time and stays valid for JWT_EXPIRES_IN (default 1 day) — if we
 * trusted the token's role claim, someone demoted from HR/ADMIN down to
 * RECRUITER (or removed from the team entirely) would keep their old,
 * elevated access for up to a day, until their token happened to expire.
 * Re-checking here means a role change (or removal) takes effect on their
 * very next request.
 */
export function rbac(...roles) {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthenticated" });
    }

    let currentUser;
    try {
      currentUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { role: true },
      });
    } catch (err) {
      return res.status(500).json({ error: "Could not verify permissions" });
    }

    if (!currentUser) {
      // Account was deleted/removed after the token was issued.
      return res.status(401).json({ error: "Account no longer exists" });
    }

    const userWeight = ROLE_WEIGHT[currentUser.role] ?? 0;
    const allowed = roles.some((r) => ROLE_WEIGHT[r] <= userWeight);

    if (!allowed) {
      return res.status(403).json({
        error: `Forbidden. Required role: ${roles.join(" or ")}`,
      });
    }

    // Keep req.user.role in sync with the DB for the rest of this request
    // (controllers/services further down read req.user.role too).
    req.user.role = currentUser.role;
    next();
  };
}

/**
 * Convenience shortcuts
 */
export const adminOnly = rbac("ADMIN");
export const hrAndAbove = rbac("ADMIN", "HR");
export const allRoles = rbac("ADMIN", "HR", "RECRUITER");
import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);

// Example protected routes — RBAC enforced server-side (never trust frontend)
router.get("/admin", requireAuth as any, requireRole("admin") as any, (_req, res) => {
  res.json({ message: "admin only" });
});
router.get("/requests", requireAuth as any, requireRole("operator", "admin") as any, (_req, res) => {
  // In prod, validate ownership: WHERE owner_id = req.user.sub
  res.json({ requests: [] });
});

export default router;

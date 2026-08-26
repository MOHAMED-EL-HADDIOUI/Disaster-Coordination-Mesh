import { Router, type IRouter } from "express";
import { z } from "zod";
import { hashPassword, verifyPassword, issueSession, logout, requireAuth } from "../middleware/auth.js";

// In production these would be in DB with Drizzle. Demo in-memory for contract.
const users = new Map<string, { id: string; email: string; hash: string; role: "viewer" | "operator" | "admin" }>();

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
});

const router: IRouter = Router();

// POST /api/auth/register — admin-only in prod; open here for demo with rate-limit already applied
router.post("/register", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid input", details: parsed.error.flatten() });
  const { email, password } = parsed.data;
  if (users.has(email)) return res.status(409).json({ error: "already exists" });
  const hash = await hashPassword(password);
  const id = `user-${Date.now()}`;
  // First user is admin, rest viewer — in prod use invite flow
  const role = users.size === 0 ? "admin" : "viewer";
  users.set(email, { id, email, hash, role });
  return res.status(201).json({ id, email, role });
});

router.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid input" });
  const { email, password } = parsed.data;
  const user = users.get(email);
  if (!user) return res.status(401).json({ error: "invalid credentials" });
  const ok = await verifyPassword(user.hash, password);
  if (!ok) return res.status(401).json({ error: "invalid credentials" });
  // MFA hook: if user.mfaEnabled, require TOTP before issuing session
  issueSession(res, { id: user.id, role: user.role });
  return res.json({ ok: true, role: user.role });
});

router.post("/logout", logout);

router.get("/me", requireAuth as any, (req, res) => {
  const user = (req as any).user;
  return res.json({ user });
});

export default router;

import type { Request, Response, NextFunction } from "express";
import crypto from "node:crypto";

/**
 * Production-grade JWT auth without external deps (HS256 via Node crypto).
 * For full production, replace with `jsonwebtoken` + `argon2` and store refresh tokens in Redis.
 *
 * Secrets MUST come from Vault/Env — never hardcoded. JWT_SECRET >= 32 random bytes.
 */

const JWT_SECRET = process.env.JWT_SECRET;

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64urlDecode(input: string): Buffer {
  const pad = (4 - (input.length % 4)) % 4;
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(pad), "base64");
}

export type JwtPayload = {
  sub: string;
  role: "viewer" | "operator" | "admin";
  iat: number;
  exp: number;
  jti?: string;
};

function signHS256(payload: Omit<JwtPayload, "iat" | "exp"> & { expInSec: number }): string {
  if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET missing or too short (>=32 chars required)");
  }
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const body: JwtPayload = {
    ...payload,
    iat: now,
    exp: now + payload.expInSec,
    jti: crypto.randomUUID(),
  } as JwtPayload;
  // remove expInSec before encoding
  const { expInSec: _omit, ...clean } = body as any;
  void _omit;
  const encHeader = base64url(JSON.stringify(header));
  const encBody = base64url(JSON.stringify(clean));
  const data = `${encHeader}.${encBody}`;
  const sig = crypto.createHmac("sha256", JWT_SECRET).update(data).digest();
  return `${data}.${base64url(sig)}`;
}

function verifyHS256(token: string): JwtPayload {
  if (!JWT_SECRET) throw new Error("JWT_SECRET missing");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("invalid token format");
  const [h, p, s] = parts;
  const data = `${h}.${p}`;
  const expected = crypto.createHmac("sha256", JWT_SECRET).update(data).digest();
  const actual = base64urlDecode(s);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    throw new Error("invalid signature");
  }
  const header = JSON.parse(base64urlDecode(h).toString("utf8")) as { alg?: string };
  if (header.alg === "none") throw new Error("alg:none rejected");
  if (header.alg !== "HS256") throw new Error("unsupported alg");
  const payload = JSON.parse(base64urlDecode(p).toString("utf8")) as JwtPayload;
  if (payload.exp * 1000 < Date.now()) throw new Error("token expired");
  return payload;
}

// In-memory denylist for logout (replace with Redis in production)
const denylist = new Set<string>();
setInterval(() => denylist.clear(), 60 * 60 * 1000).unref?.();

export function issueSession(res: Response, user: { id: string; role: JwtPayload["role"] }) {
  const access = signHS256({ sub: user.id, role: user.role, expInSec: 15 * 60 });
  const refresh = signHS256({ sub: user.id, role: user.role, expInSec: 7 * 24 * 3600 });
  const isProd = process.env.NODE_ENV === "production";
  res.cookie("__Host-session", access, {
    httpOnly: true,
    secure: isProd,
    sameSite: "strict",
    path: "/",
    maxAge: 15 * 60 * 1000,
  });
  res.cookie("__Host-refresh", refresh, {
    httpOnly: true,
    secure: isProd,
    sameSite: "strict",
    path: "/api/auth/refresh",
    maxAge: 7 * 24 * 3600 * 1000,
  });
  return { access, refresh };
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  // Allow healthz without auth
  if (req.path === "/healthz" || req.path === "/api/healthz") return next();
  const token =
    (req.cookies as any)?.["__Host-session"] ??
    req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "unauthorized" });
  try {
    const payload = verifyHS256(token);
    if (payload.jti && denylist.has(payload.jti)) {
      return res.status(401).json({ error: "session revoked" });
    }
    (req as any).user = payload;
    next();
  } catch (err: any) {
    return res.status(401).json({ error: "invalid token", detail: err.message });
  }
}

export function requireRole(...roles: JwtPayload["role"][]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as any).user as JwtPayload | undefined;
    if (!user || !roles.includes(user.role)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    next();
  };
}

export function logout(req: Request, res: Response) {
  const token =
    (req.cookies as any)?.["__Host-session"] ??
    req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (token) {
    try {
      const payload = verifyHS256(token);
      if (payload.jti) denylist.add(payload.jti);
    } catch {}
  }
  res.clearCookie("__Host-session", { path: "/" });
  res.clearCookie("__Host-refresh", { path: "/api/auth/refresh" });
  res.json({ ok: true });
}

// Password hashing — prefer argon2id in production (external: npm:argon2)
// Fallback to scrypt (Node built-in) if argon2 not available — still strong
export async function hashPassword(password: string): Promise<string> {
  // If argon2 is installed, use it:
  // const argon2 = await import("argon2"); return argon2.hash(password, { type: argon2.argon2id });
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key as Buffer)));
  });
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  if (hash.startsWith("$argon2")) {
    const argon2 = await import("argon2" as any);
    return (argon2 as any).verify(hash, password);
  }
  const [algo, salt, key] = hash.split("$");
  if (algo !== "scrypt" || !salt || !key) return false;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, k) => (err ? reject(err) : resolve(k as Buffer)));
  });
  return crypto.timingSafeEqual(Buffer.from(key, "hex"), derived);
}

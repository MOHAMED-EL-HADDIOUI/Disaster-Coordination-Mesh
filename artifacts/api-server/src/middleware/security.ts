import type { Request, Response, NextFunction } from "express";

/**
 * Security headers middleware — replaces `helmet` without extra deps.
 * Covers: CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy.
 */
export function securityHeaders(req: Request, res: Response, next: NextFunction) {
  // Content-Security-Policy — tighten in production; no unsafe-inline for scripts
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'", // Tailwind needs inline; replace with nonce when possible
    "img-src 'self' data: https:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  res.setHeader("Content-Security-Policy", csp);
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(self), payment=()",
  );
  // HSTS only on HTTPS in production
  if (process.env.NODE_ENV === "production" && req.secure) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload",
    );
  }
  // Remove fingerprinting
  res.removeHeader("X-Powered-By");
  next();
}

/**
 * CORS allowlist — replaces `cors({origin:"*"})`.
 * Set CORS_ORIGINS as comma-separated list, e.g. https://app.example.com,https://admin.example.com
 */
export function corsAllowlist(req: Request, res: Response, next: NextFunction) {
  const raw = process.env.CORS_ORIGINS ?? "";
  const allow = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  // In dev, allow localhost; in prod require explicit allowlist
  const origin = req.headers.origin;
  if (!origin) return next(); // same-origin / non-browser

  const isAllowed =
    allow.includes(origin) ||
    (process.env.NODE_ENV !== "production" &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));

  if (isAllowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,DELETE,OPTIONS",
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-CSRF-Token",
    );
  }

  if (req.method === "OPTIONS") {
    if (!isAllowed) return res.status(403).json({ error: "CORS blocked" });
    return res.sendStatus(204);
  }

  // Block non-allowlisted cross-origin requests
  if (allow.length > 0 && !isAllowed) {
    return res.status(403).json({ error: "origin not allowed" });
  }

  next();
}

/**
 * Simple in-memory rate limiter — 100 req / 15min per IP.
 * Replace with Redis for multi-instance.
 */
const hits = new Map<string, { count: number; resetAt: number }>();
export function rateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const windowMs = 15 * 60 * 1000;
  const max = 100;
  const key = req.ip ?? req.socket.remoteAddress ?? "unknown";
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return next();
  }
  entry.count += 1;
  if (entry.count > max) {
    res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
    return res.status(429).json({ error: "rate limit exceeded" });
  }
  next();
}
// Periodic cleanup
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k);
}, 60_000).unref?.();

/**
 * CSRF protection — double-submit cookie + header check for state-changing methods.
 * Issues a csrf token via GET /api/csrf-token; mutating routes must send X-CSRF-Token.
 * Uses SameSite=Strict cookies as defense-in-depth.
 */
import crypto from "node:crypto";

export function issueCsrfToken(_req: Request, res: Response) {
  const token = crypto.randomBytes(32).toString("hex");
  // httpOnly false so JS can read and echo as header (double-submit); secure in prod
  res.cookie("_csrf", token, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
  });
  res.json({ token });
}

export function csrfProtection(req: Request, res: Response, next: NextFunction) {
  const safe = new Set(["GET", "HEAD", "OPTIONS"]);
  if (safe.has(req.method)) return next();
  const cookieToken = (req as any).cookies?._csrf ?? req.cookies?._csrf;
  const headerToken = req.headers["x-csrf-token"] as string | undefined;
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return res.status(403).json({ error: "invalid csrf token" });
  }
  next();
}

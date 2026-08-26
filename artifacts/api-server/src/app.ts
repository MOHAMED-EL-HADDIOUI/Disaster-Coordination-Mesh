import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import {
  securityHeaders,
  corsAllowlist,
  rateLimit,
  csrfProtection,
  issueCsrfToken,
} from "./middleware/security.js";
import { requireAuth } from "./middleware/auth.js";

const app: Express = express();

// Security headers must be first so every response carries them
app.use(securityHeaders);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(corsAllowlist);
app.use(rateLimit);
app.use(cookieParser());
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));

// CSRF token endpoint — unauthenticated but rate-limited
app.get("/api/csrf-token", issueCsrfToken);

// Auth enforcement — public allowlist, all other /api require JWT
const PUBLIC_API = new Set([
  "/api/healthz",
  "/api/csrf-token",
  "/api/auth/login",
  "/api/auth/register",
]);
app.use("/api", (req, res, next) => {
  if (PUBLIC_API.has(req.path)) return next();
  return (requireAuth as any)(req, res, next);
});

// All state-changing API routes behind CSRF check (safe methods pass through)
// CSRF is defense-in-depth for cookie sessions
app.use("/api", (req, res, next) => {
  if (req.cookies?._csrf) return csrfProtection(req, res, next);
  return next();
});

app.use("/api", router);

// Generic 404 — no leak
app.use((_req, res) => {
  res.status(404).json({ error: "not found" });
});

// Central error handler — never leak stack in production
app.use(
  (
    err: any,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    const isProduction = process.env.NODE_ENV === "production";
    logger.error(
      { err: err?.message ?? String(err), stack: err?.stack },
      "unhandled error",
    );
    const status = Number.isInteger(err?.status) ? err.status : 500;
    res.status(status).json({
      error: isProduction ? "internal error" : err?.message ?? "internal error",
    });
  },
);

export default app;

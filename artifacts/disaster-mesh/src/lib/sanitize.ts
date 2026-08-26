import { z } from "zod";

/**
 * Lightweight sanitizer — strips tags and dangerous chars without heavy DOMPurify.
 * For browser, DOMPurify can replace this; this implementation is zero-dep and safe for tests.
 */
export function sanitizeText(input: string, maxLen = 4000): string {
  if (typeof input !== "string") return "";
  // Strip HTML tags, control chars, and trim
  let s = input.replace(/<[^>]*>/g, "");
  // Remove javascript: / data: / vbscript: schemes
  s = s.replace(/(javascript|data|vbscript):/gi, "");
  // Collapse whitespace
  s = s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  s = s.trim();
  if (s.length > maxLen) s = s.slice(0, maxLen);
  return s;
}

export function sanitizeColor(input: string): string | null {
  const s = String(input).trim();
  // Allow only safe CSS color formats: hex, rgb/hsl, var()
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)) return s;
  if (/^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/.test(s)) return s;
  if (/^hsl\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*\)$/.test(s)) return s;
  if (/^var\(--[a-zA-Z0-9_-]+\)$/.test(s)) return s;
  return null;
}

export function sanitizeKey(input: string): string {
  return String(input).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

export const createRequestSchema = z.object({
  title: z.string().trim().min(1).max(120),
  location: z.string().trim().min(1).max(200),
  detail: z.string().trim().max(2000).default(""),
  priority: z.enum(["CRITICAL", "HIGH", "STANDARD"]),
  category: z.enum([
    "GENERAL",
    "MEDICAL",
    "SUPPLY",
    "EVACUATION",
    "WELFARE",
    "SHELTER",
  ]),
});

export const messageSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  priority: z.enum(["CRITICAL", "HIGH", "STANDARD"]),
  destination: z.string().nullable().optional(),
});

export const simulationPatchSchema = z
  .object({
    nodeCount: z.number().int().min(1).max(100).optional(),
    packetLoss: z.number().min(0).max(100).optional(),
    latencyMs: z.number().min(0).max(10000).optional(),
    ttlSeconds: z.number().int().min(60).max(86400).optional(),
    partitioned: z.boolean().optional(),
    running: z.boolean().optional(),
  })
  .strict();

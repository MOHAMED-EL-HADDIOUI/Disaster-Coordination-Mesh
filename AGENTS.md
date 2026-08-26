# AGENTS.md

## Stack & Workspace
- `pnpm` only — `package.json#preinstall` rejects `npm`/`yarn`, deletes `package-lock.json`/`yarn.lock`. Node 24, TypeScript 5.9 (`tsconfig.base.json` strict).
- `pnpm-workspace.yaml`: packages `artifacts/*`, `lib/*`, `lib/integrations/*`, `scripts`; `autoInstallPeers: false`. All version pins in `catalog:` — `package.json` files use `catalog:` refs. `react`/`react-dom` pinned **exactly** `19.1.0` (expo). `minimumReleaseAge: 1440` (1-day npm quarantine) — do not lower; use `minimumReleaseAgeExclude` only for trusted orgs (`@replit/*` already excluded) and remove after window passes.
- Formatting: `prettier` only — no lint script. No `pnpm dev` at root; run per-package. Platform binaries pruned via `overrides` (esbuild/rollup/lightningcss/tailwindcss-oxide/ngrok) — keep when adding deps.

## Commands — trust these, not guesses
```bash
pnpm install --frozen-lockfile          # CI uses this; respects minimumReleaseAge
pnpm run typecheck                      # typecheck:libs (tsc --build) + all artifacts/scripts — run before tests
pnpm run build                          # typecheck + pnpm -r --if-present run build

# Primary app — @workspace/disaster-mesh (Vite + React, wouter, Tailwind 4)
pnpm --filter @workspace/disaster-mesh run dev        # vite --host 0.0.0.0, PORT env default 4173, BASE_PATH default /
pnpm --filter @workspace/disaster-mesh run build      # vite build → artifacts/disaster-mesh/dist/public
pnpm --filter @workspace/disaster-mesh run typecheck  # tsc -p tsconfig.json --noEmit
pnpm --filter @workspace/disaster-mesh run test       # node --experimental-strip-types --test <3 files>

# Single test file (no vitest/jest)
node --experimental-strip-types --test artifacts/disaster-mesh/src/mesh/routing.test.ts

# Scaffolds — not needed for MVP, but present
pnpm --filter @workspace/api-spec run codegen  # orval from lib/api-spec/openapi.yaml → React hooks + Zod
pnpm --filter @workspace/db run push           # drizzle-kit push (needs DATABASE_URL)
```
CI: `.github/workflows/ci.yml` runs `typecheck` → `test` (disaster-mesh only) → `build` (PORT=8080, BASE_PATH=/). Reproduce locally in that order.

## Testing Quirks
- Runner is Node's built-in `node:test` over type-stripped TS (`--experimental-strip-types`). **Keep explicit `.ts` extensions** on imports between test-reachable modules — `allowImportingTsExtensions: true` + `moduleResolution: bundler` requires it or tests fail to resolve.
- `artifacts/disaster-mesh/src/mesh/routing.test.ts`, `src/state/actions.test.ts`, `src/storage/schema.test.ts` — enumerated in `package.json#test`; adding a new test file requires updating that script.
- Tests are part of typecheck (no `*.test.ts` exclusion; `artifacts/disaster-mesh/tsconfig.json` includes `src/**/*`).
- `state/actions.test.ts` injects deterministic RNG: `createActions(update, { rng: () => number, messageCap, attemptCap })` — use this to make packet-loss/relay branches deterministic.

## App: artifacts/disaster-mesh
- `src/App.tsx` is state container only: IndexedDB hydration via `storage/localDb.ts`, debounced persistence (350 ms), 30 s `sweepExpired` interval + `visibilitychange` sweep, route wiring with `wouter` (base from `import.meta.env.BASE_URL`).
- `vite.config.ts`: `PORT`/`BASE_PATH` from env, host `0.0.0.0`, `strictPort: true`. Aliases: `@` → `src`, `@assets` → `attached_assets`. Replit plugins (`cartographer`, `dev-banner`, `runtime-error-modal`) only when `REPL_ID` set.
- Pages `src/pages/` — one file per route; shared chrome (`Shell`, `Header`, `Badge`, `Dot`, `RequestRow`, `ConflictBanner`) in `components/console.tsx` reads live `MeshState` (don't hardcode values). Single clock: `hooks/use-sim-clock.ts`.

## Architecture & Invariants (do not break)
- Offline-first, browser-only MVP — no server, no real radio/SMS/Bluetooth hardware. Flow: `UI → state/actions.ts:createActions → mesh/routing.ts → transport/adapters.ts → storage/localDb.ts (+ schema.ts) → Domain Events → UI`. See `artifacts/disaster-mesh/docs/architecture.md`.
- **Delivery states non-interchangeable:** `CREATED → QUEUED → SENT → RELAYED → DELIVERED → ACKNOWLEDGED` (+ `FAILED`/`EXPIRED`/`REJECTED`/`UNKNOWN`). `ACKNOWLEDGED` only from explicit ack record.
- **Dedupe never blanks payload:** payload-carrying record wins for same `messageId` — in `mesh/routing.ts:dedupeMessages` and `storage/localDb.ts:recordDedupe`.
- `DeliveryAttempt` always completed: `startedAt` then `result: 'relayed'|'failed'` + `RELAY_FAILED` audit on failure. No partial records.
- Growth caps: `MESSAGE_CAP`/`ATTEMPT_CAP = 500`, audit rolling 200. Over cap, prune oldest terminal deliveries (`ACKNOWLEDGED`/`EXPIRED`/`FAILED`/`REJECTED`) only — never active envelopes.
- `storage/schema.ts` is loose-by-field (unknown keys tolerated) but required fields validated — old snapshots fail gracefully, don't crash UI. `storage/localDb.ts` must keep UI usable if IndexedDB fails.
- `transport/adapters.ts:TransportAdapter` is the hardware extension point — map hardware acks to `DeliveryAttempt`/`ACKNOWLEDGED` only on verifiable ack. Simulated adapters are UI/testing modes.
- `sync/conflicts.ts` preserves competing request versions deterministically — never silently overwrite.

## Conventions
- TypeScript project references: root `tsconfig.json` refs `lib/db`, `lib/api-client-react`, `lib/api-zod`; `artifacts/disaster-mesh/tsconfig.json` refs `lib/api-client-react`. Use `pnpm run typecheck:libs` via root `typecheck` — don't run bare `tsc`.
- Keep `relayBody` / audit / cap logic inside `state/actions.ts` factory — all domain mutations go through `createActions`.
- `CLAUDE.md` is the richer architecture reference; `replit.md` notes product gotchas (coordination aid, simulated transport). No `opencode.json` — this file is the instruction source.

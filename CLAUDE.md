# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

pnpm workspaces (packages: `artifacts/*`, `lib/*`, `scripts`), Node 24, TypeScript 5.9. npm/yarn are rejected by the root `preinstall` guard.

```bash
pnpm run typecheck                 # typecheck libs + all artifacts/scripts
pnpm run build                     # typecheck + build every package

# The primary app (Vite + React, artifacts/disaster-mesh):
pnpm --filter @workspace/disaster-mesh run dev        # dev server (host 0.0.0.0)
pnpm --filter @workspace/disaster-mesh run build
pnpm --filter @workspace/disaster-mesh run typecheck

# Tests — Node's built-in test runner over type-stripped TS (no vitest/jest).
# Imports between *test-reachable* modules use explicit .ts extensions so
# `--experimental-strip-types` can resolve them; keep that convention.
pnpm --filter @workspace/disaster-mesh run test       # routing + actions + schema suites
# single test file:  node --experimental-strip-types --test artifacts/disaster-mesh/src/mesh/routing.test.ts
# CI gate: .github/workflows/ci.yml runs typecheck → tests → disaster-mesh build on push/PR.
```

Other scaffolds exist but the current release doesn't need them: `@workspace/api-server` (Express, needs `DATABASE_URL`), `@workspace/db` (Drizzle — `pnpm --filter @workspace/db run push` for schema changes), `@workspace/api-spec` (`run codegen` regenerates React hooks + Zod schemas from `lib/api-spec/openapi.yaml`).

## Architecture

Disaster Coordination Mesh is an **offline-first, local-first** field console for coordinating requests, responders, and message handoffs without internet. The current MVP is browser-only — no server, no real radio/SMS/Bluetooth hardware. Full details in `artifacts/disaster-mesh/docs/architecture.md`.

Data flow: `UI → createActions (state/actions.ts, all domain mutations) → mesh/routing.ts → transport/adapters.ts → storage/localDb.ts (+ schema.ts validation) → Domain Events → UI`

Module layout under `artifacts/disaster-mesh/src/`:

- `core/` — all domain types (`MeshMessage`, `HelpRequest`, `Responder`, `Peer`, `MeshState`, …) + synthetic seed data
- `state/actions.ts` — `createActions(update, opts)`: a single factory returning the `Actions` object. All domain mutations (create/assign/relay/ack/sweep/toggle/setTransportMode/etc) live here and operate immutably on `MeshState` via the injected `update` callback. This is shared `relayBody` logic plus audit-trail insertion and record-growth caps. Pass `opts.rng` to inject a deterministic RNG for tests, `opts.onReset` to hook reset, `opts.messageCap`/`attemptCap` to shrink caps in tests.
- `mesh/routing.ts` — envelope creation, priority queue ordering, dedup, TTL/hop expiry, eligible-peer selection, relay history (tested in `routing.test.ts`)
- `state/actions.test.ts` — tests the full `Actions` surface (status transitions, request lifecycle, remote-merge/conflict, relay success/partitioned/drop paths, TTL sweep, ack). Uses `rng: () => number` injection to make the packet-loss branch deterministic.
- `transport/adapters.ts` — `TransportAdapter` interface + simulated Local/Bluetooth/Wi-Fi Direct/LoRa/SMS adapters
- `sync/conflicts.ts` — deterministic conflict records for competing request versions (preserved, never silently overwritten)
- `storage/schema.ts` — Zod schema for the persisted `MeshState` snapshot. Loose-by-field (unknown extra keys tolerated) but validated required fields, so an `localDb` record from an older shape fails validation gracefully instead of crashing the UI.
- `storage/localDb.ts` — IndexedDB snapshot persistence; UI must stay usable if storage fails. On load, `recordDedupe` collapses records sharing a `messageId` to whichever copy carries a payload (defends against blank duplicates stamped mid-mutation).
- `storage/schema.test.ts` — validates the persistence contract: seed parses, unknown keys tolerated, broken shapes rejected, fresh envelopes round-trip, payload-vs-blank dedupe.
- `security/identity.ts` — identity boundary, intentionally `DEMO ONLY` placeholder
- `App.tsx` — router + state container only: hydration from IndexedDB, debounced persistence, the 30-second TTL sweep, and route wiring. Route pages live in `pages/` (one file per route); shared chrome (`Shell`, `Header`, `Badge`, `Dot`, `RequestRow`, `ConflictBanner`) lives in `components/console.tsx` and reads live `MeshState` — do not hard-code incident/node values into chrome. `src/hooks/use-sim-clock.ts` is the one ticking clock for TTL counters.

### Invariants to preserve

- **Delivery states are explicit and non-interchangeable:** `CREATED → QUEUED → SENT → RELAYED → DELIVERED → ACKNOWLEDGED` (plus `FAILED`/`EXPIRED`/`REJECTED`/`UNKNOWN`). `ACKNOWLEDGED` may only be produced by an explicit acknowledgment record — never by a local copy, relay, or simulated adapter response.
- **Dedupe never blanks a payload:** when two records share a `messageId`, the payload-carrying copy wins — both in `dedupeMessages` and at `localDb` load time. Do not revert to plain last-write-wins.
- A `DeliveryAttempt` record is never left partially built: the relay path stamps `startedAt` up front, then finishes with an explicit `result` (`relayed` or `failed`). Relay failures record `result: 'failed'` plus a `RELAY_FAILED` audit event.
- Real hardware adapters should implement `TransportAdapter` without touching the domain layer, mapping hardware acks to `DeliveryAttempt`/`ACKNOWLEDGED` only on verifiable acknowledgment.
- Simulated transports are UI/testing modes — treat them as such.
- Record-growth caps (`MESSAGE_CAP`/`ATTEMPT_CAP` = 500, audit is a rolling window of 200) keep snapshot persistence bounded. When over capacity, only terminal deliveries (`ACKNOWLEDGED`/`EXPIRED`/`FAILED`/`REJECTED`) are pruned, oldest first — active envelopes are never silently dropped.
- Test files are part of the typecheck (no `*.test.ts` exclusion in tsconfig); the strict workspace config applies to them too.

## Workspace rules

- `pnpm-workspace.yaml` sets `minimumReleaseAge: 1440` (1-day npm quarantine against supply-chain attacks). **Do not lower/remove it**; use `minimumReleaseAgeExclude` only for trusted orgs and remove entries after the window passes.
- Major versions live in the `catalog:` block of `pnpm-workspace.yaml`; package.jsons reference them via `catalog:`. `react`/`react-dom` are pinned to exactly `19.1.0` (expo requirement).
- No lint script and no `pnpm dev` at root — run it per-package. `prettier` is the only formatter (no lint config).

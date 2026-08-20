# Disaster Coordination Mesh

An offline-first hyperlocal disaster response console for coordinating requests, responders, and message handoffs when internet connectivity is unavailable.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/disaster-mesh/src/App.tsx` — local-first coordination UI and browser-persisted interaction model
- `artifacts/disaster-mesh/src/index.css` — visual tokens and responsive styling
- `artifacts/disaster-mesh/src/pages/` — shared scaffold pages and error fallback
- `artifacts/api-server` — shared API service scaffold; not required by the current local-only MVP

## Architecture decisions

- The first release is local-first and does not depend on a server or external integration.
- Delivery states are intentionally explicit: local, queued, relayed, and acknowledged are not treated as interchangeable.
- Browser persistence keeps the console usable during an outage and makes the prototype easy to exercise without real radio/SMS hardware.

## Product

- Overview of urgent requests, responder proximity, message queue, and node health
- Request creation, filtering, assignment, and status progression
- Responder roster with availability toggles
- Local message composition with simulated relay and handoff actions
- Device identity, transport mode, sync, and safety settings

## User preferences

No additional preferences recorded.

## Gotchas

- This is a coordination aid, not a replacement for official emergency services or a guarantee of delivery.
- Treat simulated transport as a UI/testing mode until a real SMS, Bluetooth, Wi-Fi Direct, or LoRa adapter is implemented and validated.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details

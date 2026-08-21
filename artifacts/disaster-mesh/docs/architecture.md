# Disaster Coordination Mesh architecture

## Product boundary

This release is a local-first coordination simulator and software foundation. It is useful with zero internet connectivity, but its simulated transports do not transmit real SMS, radio, Bluetooth, Wi-Fi Direct, or LoRa packets.

## Data flow

```text
UI → Domain → Message Engine → Queue → Routing → Transport Adapter
Transport → Receiver → Verification → Deduplication → Storage → Domain Events → UI
```

## Modules

- `src/core/` — incident, request, responder, message, peer, audit, and device types plus synthetic flooding data.
- `src/storage/` — IndexedDB snapshot persistence. The UI remains available if storage is unavailable, and System reports the expected storage contract.
- `src/mesh/` — durable envelope creation, priority queue ordering, deduplication, TTL/hop expiry, eligible-peer selection, and relay history.
- `src/transport/` — `TransportAdapter` contract and explicit simulated Local, Bluetooth, Wi-Fi Direct, LoRa, and SMS adapters.
- `src/sync/` — deterministic conflict record creation for competing request versions. Conflicts are preserved rather than silently overwritten.
- `src/security/` — identity boundary. The current signature marker is deliberately `DEMO ONLY`; no custom cryptography is implemented.
- `src/state/` — `actions.ts` holds every domain mutation behind `createActions(update, opts)` (injectable `rng` keeps tests deterministic; record-growth caps prune only terminal deliveries when over capacity). `actions.test.ts` covers the full Actions surface including the caps.
- `src/storage/` is validated by `schema.test.ts` (seed parses, extras tolerated, broken shapes rejected, envelope round-trip, payload-vs-blank dedupe).
- `src/components/console.tsx` — shared page chrome (`Shell`, `Header`, `Stat`, `Badge`, `Dot`, `RequestRow`, `ConflictBanner`). Top-bar and sidebar values come from live `MeshState`, never hard-coded.
- `src/pages/` — one file per route (`overview`, `requests-page`, `people`, `messages`, `mesh`, `simulation`, `system`); `App.tsx` is now only router, hydration, persistence, and sweep timers.

## Message semantics

An envelope moves through `CREATED → QUEUED → SENT → RELAYED → DELIVERED → ACKNOWLEDGED`. It can also become `FAILED`, `EXPIRED`, `REJECTED`, or `UNKNOWN`.

`ACKNOWLEDGED` is only created by an explicit acknowledgment record. A local copy, relay, or simulated adapter response is never represented as recipient proof.

## Running

`vite.config.ts` requires `PORT` and `BASE_PATH` env vars on every platform (CI and the deploy target set them). Locally:

```bash
# Git Bash / WSL — MSYS_NO_PATHCONV=1 stops Git Bash from mangling BASE_PATH=/
PORT=4173 BASE_PATH=/ MSYS_NO_PATHCONV=1 pnpm --filter @workspace/disaster-mesh run dev

# PowerShell
$env:PORT='4173'; $env:BASE_PATH='/'; MSYS_NO_PATHCONV=1 pnpm --filter @workspace/disaster-mesh run dev

pnpm --filter @workspace/disaster-mesh run typecheck
PORT=4173 BASE_PATH=/ MSYS_NO_PATHCONV=1 pnpm --filter @workspace/disaster-mesh run build
pnpm --filter @workspace/disaster-mesh run test
```

Windows: `pnpm-workspace.yaml` overrides pin every win32 platform binary to `"-"` (linux-x64-only deploy target), so those native packages never install on Windows by default. The root `package.json` therefore lists the four win32 binaries (esbuild, rollup, lightningcss, tailwind oxide) as `devDependencies`, pinned to the exact versions the lockfile resolves for those transitive deps. Because each package is gated by its `os: win32` field, pnpm installs it only on Windows and silently skips it on the linux CI/Replit target — dev and build work on Windows without touching the overrides.

## Known limitations

- IndexedDB persistence is snapshot-based rather than a full multi-table event store.
- The simulator controls are deterministic UI controls; a real packet scheduler, clock skew model, and failure injection harness remain future work.
- Signatures, key management, encryption, and replay protection are not production-ready.
- No hardware or external service adapter is connected.

## Hardware adapter next step

Implement one reviewed adapter behind `TransportAdapter` without changing the domain layer. Map hardware acknowledgments to `DeliveryAttempt` and `ACKNOWLEDGED` only when the physical transport returns a verifiable acknowledgment. Keep the adapter's actual state and capability label visible in the Mesh and System screens.
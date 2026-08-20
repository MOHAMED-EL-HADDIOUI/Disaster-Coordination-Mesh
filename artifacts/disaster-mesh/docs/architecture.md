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
- `src/ui/` — currently expressed in `App.tsx`; future work can split the operational surfaces into page and component files without changing the domain contracts.

## Message semantics

An envelope moves through `CREATED → QUEUED → SENT → RELAYED → DELIVERED → ACKNOWLEDGED`. It can also become `FAILED`, `EXPIRED`, `REJECTED`, or `UNKNOWN`.

`ACKNOWLEDGED` is only created by an explicit acknowledgment record. A local copy, relay, or simulated adapter response is never represented as recipient proof.

## Running

```bash
pnpm --filter @workspace/disaster-mesh run dev
pnpm --filter @workspace/disaster-mesh run typecheck
pnpm --filter @workspace/disaster-mesh run build
pnpm --filter @workspace/disaster-mesh run test
```

## Known limitations

- IndexedDB persistence is snapshot-based rather than a full multi-table event store.
- The simulator controls are deterministic UI controls; a real packet scheduler, clock skew model, and failure injection harness remain future work.
- Signatures, key management, encryption, and replay protection are not production-ready.
- No hardware or external service adapter is connected.

## Hardware adapter next step

Implement one reviewed adapter behind `TransportAdapter` without changing the domain layer. Map hardware acknowledgments to `DeliveryAttempt` and `ACKNOWLEDGED` only when the physical transport returns a verifiable acknowledgment. Keep the adapter's actual state and capability label visible in the Mesh and System screens.
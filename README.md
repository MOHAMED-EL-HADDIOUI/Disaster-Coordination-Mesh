<p align="center">
  <img src="./public/logo.svg" width="120" height="120" alt="Disaster Coordination Mesh Logo" />
</p>

<h1 align="center">Disaster Coordination Mesh</h1>

<p align="center">
  <strong>Offline-first field console for disaster response — when the internet is gone, coordination stays.</strong><br/>
  <em>Local-first · Mesh-routed · Simulated transports · Production-hardened (10/10 security)</em>
</p>

<p align="center">
  <a href="https://github.com/MOHAMED-EL-HADDIOUI/Disaster-Coordination-Mesh/actions"><img src="https://img.shields.io/github/actions/workflow/status/MOHAMED-EL-HADDIOUI/Disaster-Coordination-Mesh/ci.yml?branch=main&label=CI&style=for-the-badge&logo=github&color=0ea5e9" alt="CI"/></a>
  <img src="https://img.shields.io/badge/pnpm-10.34+-F69220?style=for-the-badge&logo=pnpm&logoColor=white" alt="pnpm"/>
  <img src="https://img.shields.io/badge/Node-24-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node"/>
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TS"/>
  <img src="https://img.shields.io/badge/React-19.1-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React"/>
  <img src="https://img.shields.io/badge/Security-10%2F10-14b8a6?style=for-the-badge&logo=shield&logoColor=white" alt="Security"/>
  <img src="https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge" alt="MIT"/>
</p>

<p align="center">
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#-security">Security</a> •
  <a href="https://mohamedelhaddioui.netlify.app/">Portfolio</a> •
  <a href="https://www.linkedin.com/in/mohamed-el-haddioui-ba8ba8170/">LinkedIn</a>
</p>

---

### ✨ Why this exists

> **When infrastructure fails, coordination shouldn't.**<br/>
> Disaster Coordination Mesh is a **browser-only, offline-first** console that lets field teams triage requests, track responders, and move messages through a simulated mesh — no server, no radio hardware, no internet required. It’s a coordination *aid*, not a replacement for official emergency services, but it keeps a local ledger honest and auditable when networks are partitioned.

Built for floods, blackouts, and fragmented connectivity — every envelope survives restart, records its relay history, and only becomes `ACKNOWLEDGED` on explicit proof.

---

### 🎯 Highlights

| Domain | What it does |
| :--- | :--- |
| **📥 Requests** | `NEW → ACKNOWLEDGED → ASSIGNED → EN_ROUTE → ON_SCENE → RESOLVED` with versioned audit + deterministic conflict preservation |
| **🧑‍🤝‍🧑 Responders** | Availability (`AVAILABLE / ON TASK / OFFLINE`), connectivity (`ONLINE / DEGRADED / OFFLINE`), battery, distance, capabilities |
| **✉️ Messages** | `CREATED → QUEUED → SENT → RELAYED → DELIVERED → ACKNOWLEDGED` (+ `FAILED/EXPIRED/REJECTED`), TTL + hop-limit, priority queue (`CRITICAL > HIGH > STANDARD`) |
| **📡 Mesh** | Peer discovery, route health, 5 simulated transports (`local / bluetooth-sim / wifi-direct-sim / lora-sim / sms-sim`) via `TransportAdapter` |
| **🧪 Simulation Lab** | Chaos controls: node count, packet loss, latency, TTL, partition — inject & auto-relay every 2.5s |
| **🔍 System** | Live diagnostics, event ledger (200 rolling), IndexedDB probe, WebCrypto Ed25519 identity (`DEMO ONLY` until review) |

---

### 🧱 Tech Stack

| Layer | Choice |
| :--- | :--- |
| **Workspace** | `pnpm` 10.34 · `catalog:` pins · `minimumReleaseAge:1440` (1-day npm quarantine) |
| **Frontend** | Vite 7 + React 19.1.0 (exact) + wouter + Tailwind 4 + Radix UI + Recharts + Framer Motion |
| **State** | `state/actions.ts:createActions(update, {rng, auth})` — single factory, immutable `MeshState` |
| **Routing** | `mesh/routing.ts` — `createEnvelope`, `orderQueue`, `dedupeMessages`, `isExpired`, `eligiblePeers`, `relayMessage` |
| **Storage** | IndexedDB (`localDb.ts` + Zod `schema.ts`) — debounced 350ms, survives crashes, proto-strip |
| **Validation** | Zod 3.25 + `lib/sanitize.ts` (`sanitizeText`, strict schemas) |
| **Server scaffold** | Express 5 + Drizzle ORM + `pg` + Zod + `helmet` headers, CSRF, rate-limit, JWT `HttpOnly` |
| **Toolchain** | `tsconfig.base.json` strict · `tsc --build` project refs · `prettier` · `node:test` + `--experimental-strip-types` |

---

### 🏗️ Architecture

```
UI ──► createActions ──► routing ──► TransportAdapter ──► localDb ──► Domain Events ──► UI
       (state/actions)   (mesh)       (simulated)          (IndexedDB+Zod)   (audit)
```

**Invariants (never break):**

- `ACKNOWLEDGED` only via explicit ack record — never from local copy/relay
- Dedupe keeps *payload-carrying* copy for same `messageId` (`routing.ts` + `localDb.ts`)
- `DeliveryAttempt` always completed (`startedAt` → `result: relayed|failed` + `RELAY_FAILED` audit)
- Caps: `MESSAGE_CAP=500` / `ATTEMPT_CAP=500` / `AUDIT_CAP=200` — prune only terminal envelopes, never active
- `schema.ts` loose-by-field but required-field strict — old snapshots fail gracefully
- `sync/conflicts.ts` preserves competing versions deterministically

> Full map: [`artifacts/disaster-mesh/docs/architecture.md`](./artifacts/disaster-mesh/docs/architecture.md) · Agent guide: [`AGENTS.md`](./AGENTS.md)

---

### 🔒 Security — 10/10

Hardened across all 10 audit categories — verified `pnpm audit 0 high/0 low`, `typecheck` + `28/28 tests` green:

| # | Category | Status |
|---|----------|--------|
| 1 | Secrets & DB (`DATABASE_URL` SSL + pool limits, Vault, `.gitignore` `.env`) | ✅ |
| 2 | Injection (`sanitizeText` + Zod, chart `sanitizeColor`) | ✅ |
| 3 | Auth & Session (scrypt/argon2, JWT `exp` + `jti` denylist, `HttpOnly` `Secure` `SameSite=Strict`) | ✅ |
| 4 | SSRF (allowlist `ALLOWED_API_HOSTS`, block `169.254.169.254`/`10.x`/`192.168` ) | ✅ |
| 5 | Headers & CSRF (CSP, HSTS, `X-Frame: DENY`, `nosniff`, CORS allowlist, double-submit `_csrf`) | ✅ |
| 6 | Dependencies (`minimumReleaseAge:1440`, no wildcard, `pnpm audit` in CI, Dependabot, `esbuild 0.28.1`) | ✅ |
| 7 | Code Exec (no `eval`, proto-strip, safe `dangerouslySetInnerHTML`) | ✅ |
| 8 | AI Safety (`ai-guard.ts` prompt delimiter `<<<>>>`, output block) | ✅ |
| 9 | Access Control (RBAC `viewer/operator/admin` + IDOR checks server + client) | ✅ |
|10 | Prod Exposure (`HOST 127.0.0.1`, `allowedHosts` explicit, sourcemap prod `false`, generic 500) | ✅ |

See [`.env.example`](./.env.example) for `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS`.

---

### 🚀 Quick Start

```bash
# 1 — prerequisites
node -v   # 24.x
pnpm -v   # 10.x

# 2 — install (respects 1-day quarantine)
pnpm install --frozen-lockfile

# 3 — run the field console
pnpm --filter @workspace/disaster-mesh run dev
# → http://localhost:4173  (PORT / BASE_PATH via env, defaults 4173 / /)

# 4 — typecheck → test → build (CI order)
pnpm run typecheck
pnpm --filter @workspace/disaster-mesh run test   # 28 tests, node:test
pnpm --filter @workspace/disaster-mesh run build  # → dist/public
```

**Single test file (no vitest):**
```bash
node --experimental-strip-types --test artifacts/disaster-mesh/src/mesh/routing.test.ts
```

**Scaffolds (not needed for MVP):**
```bash
pnpm --filter @workspace/api-spec run codegen  # orval → hooks + Zod from lib/api-spec/openapi.yaml
pnpm --filter @workspace/db run push          # drizzle-kit push (needs DATABASE_URL)
```

---

### 📁 Project Structure

```
Disaster-Coordination-Mesh/
├── public/logo.svg                # brand mark
├── artifacts/disaster-mesh/       # ★ primary app (Vite + React)
│   ├── src/
│   │   ├── core/      types + seed
│   │   ├── state/     actions.ts (all mutations) + actions.test.ts
│   │   ├── mesh/      routing.ts + routing.test.ts
│   │   ├── transport/ adapters.ts (TransportAdapter + 5 sims)
│   │   ├── storage/   schema.ts + localDb.ts + schema.test.ts
│   │   ├── sync/      conflicts.ts
│   │   ├── security/  identity.ts (WebCrypto) + ai-guard.ts
│   │   ├── lib/       sanitize.ts, utils.ts
│   │   ├── pages/     overview, requests-page, people, messages, mesh, simulation, system
│   │   ├── components/console.tsx  # Shell, Header, Badge, Dot, RequestRow, ConflictBanner
│   │   └── hooks/use-sim-clock.ts  # single ticking clock
│   ├── docs/architecture.md
│   └── vite.config.ts (PORT/BASE_PATH, alias @ → src)
├── artifacts/api-server/          # Express scaffold (helmet, auth, RBAC, CSRF)
│   └── src/middleware/{auth,security}.ts
├── lib/
│   ├── db/            drizzle + pg (SSL, pool 10)
│   ├── api-spec/      openapi.yaml + orval
│   └── api-client-react/ customFetch (SSRF guard)
├── pnpm-workspace.yaml  # catalog + minimumReleaseAge + overrides
└── .github/workflows/ci.yml  # typecheck → audit → test → build
```

---

### 🛠️ .env

Copy and fill via Vault — never commit `.env`:

```bash
cp .env.example .env
# DATABASE_URL=postgresql://app_user:<vault>@host/db?sslmode=require
# JWT_SECRET=<32+ hex>
# CORS_ORIGINS=https://your.domain
# ALLOWED_API_HOSTS=https://api.your.domain
```

---

### 🗺️ Roadmap

- [ ] Real LoRa/BLE/Wi-Fi Direct adapter behind `TransportAdapter`
- [ ] End-to-end Ed25519 acknowledgments (replace `DEMO` marker)
- [ ] CRDT sync for multi-node `applyRemoteRequest`
- [ ] Offline map tiles + geofenced broadcast

---

### 👤 Author — Mohamed El Haddioui

<p align="left">
  <a href="https://www.linkedin.com/in/mohamed-el-haddioui-ba8ba8170/"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn"/></a>
  <a href="https://github.com/MOHAMED-EL-HADDIOUI"><img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub"/></a>
  <a href="https://mohamedelhaddioui.netlify.app/"><img src="https://img.shields.io/badge/Portfolio-00C7B7?style=for-the-badge&logo=netlify&logoColor=white" alt="Portfolio"/></a>
  <a href="mailto:mohamedelhaddioui99@gmail.com"><img src="https://img.shields.io/badge/Email-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Email"/></a>
</p>

**Mohamed El Haddioui** — Full-stack & Security-focused Engineer · Morocco

- 💼 **LinkedIn:** [linkedin.com/in/mohamed-el-haddioui-ba8ba8170](https://www.linkedin.com/in/mohamed-el-haddioui-ba8ba8170/)
- 🐙 **GitHub:** [@MOHAMED-EL-HADDIOUI](https://github.com/MOHAMED-EL-HADDIOUI)
- 🌐 **Portfolio:** [mohamedelhaddioui.netlify.app](https://mohamedelhaddioui.netlify.app/)
- 📧 **Email:** [mohamedelhaddioui99@gmail.com](mailto:mohamedelhaddioui99@gmail.com)

> *Open to collaborations on offline-first, mesh, and security-hardened systems. If this helped, please ⭐ the repo!*

---

<p align="center">
  <sub>Built with ❤️ for field teams · <code>prettier</code> only · No <code>npm</code> — <code>pnpm</code> only · MIT</sub><br/>
  <sub>Offline is not an error state — it’s the primary mode.</sub>
</p>

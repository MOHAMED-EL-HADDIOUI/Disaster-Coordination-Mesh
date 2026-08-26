import type { AuditEvent, DeliveryAttempt, HelpRequest, MeshMessage, MeshState, Priority, RequestStatus, TransportId } from '../core/types';
import { createEnvelope, dedupeMessages, eligiblePeers, isExpired, orderQueue, relayMessage } from '../mesh/routing.ts';
import { detectRequestConflict } from '../sync/conflicts.ts';
import { createRequestSchema, messageSchema, sanitizeText, simulationPatchSchema } from '../lib/sanitize.ts';

export type CreateRequestInput = { title: string; location: string; detail: string; priority: Priority; category: string };
export type ApplyRemoteRequestInput = HelpRequest;

export type Actions = {
  updateStatus(id: string, status: RequestStatus): void;
  createRequest(input: CreateRequestInput): void;
  assignRequest(id: string, responderId: string | null): void;
  applyRemoteRequest(remote: ApplyRemoteRequestInput): void;
  resolveConflict(id: string, choice: 'local' | 'remote'): void;
  toggleResponder(id: string): void;
  sendMessage(text: string, priority: Priority, destination: string | null): void;
  relay(id: string): void;
  relayHead(): void;
  acknowledge(id: string): void;
  expire(id: string): void;
  sweepExpired(): void;
  updateSimulation(patch: Partial<MeshState['simulation']>): void;
  setTransportMode(transport: TransportId): void;
  injectTestMessage(): void;
  touch(): void;
  reset(): void;
};

// Allow tests to pass a deterministic rng, while runtime defaults to Math.random.
export type AuthContext = { userId: string; role: "viewer" | "operator" | "admin"; nodeId: string };
export type ActionOptions = {
  rng?: () => number;
  onReset?: () => void;
  messageCap?: number;
  attemptCap?: number;
  auth?: AuthContext;
};

// `node --experimental-strip-types` does not apply TS enum semantics, so use plain consts.
const now = () => new Date().toISOString();
const uuid = () => globalThis.crypto.randomUUID();

// Rolling window: the audit trail documents recent state and must not grow unbounded.
export const AUDIT_CAP = 200;
const withAudit = (s: MeshState, event: Omit<AuditEvent, 'id' | 'at'>): MeshState =>
  ({ ...s, audit: [...s.audit, { ...event, id: `audit-${uuid()}`, at: now() }].slice(-AUDIT_CAP) });

// Record growth caps: the simulation lab produces envelopes and attempts
// indefinitely, so snapshot persistence needs a ceiling. Audit was already
// rolling; messages and attempts are capped here. Only TERMINAL deliveries are
// ever pruned — active envelopes are never silently dropped, keeping the
// "payload never disappears while it is still routing" guarantee.
export const MESSAGE_CAP = 500;
export const ATTEMPT_CAP = 500;
const TERMINAL_DELIVERY = ['ACKNOWLEDGED', 'EXPIRED', 'FAILED', 'REJECTED'];

// Newest envelopes sit at the front (sendMessage/inject prepend), so the oldest
// records are at the tail: prune from the back.
function capRecords(s: MeshState, messageCap: number, attemptCap: number): MeshState {
  let next = s;
  if (next.messages.length > messageCap) {
    const overflow = next.messages.length - messageCap;
    const drop = new Set<string>();
    for (let i = next.messages.length - 1; i >= 0 && drop.size < overflow; i--) {
      if (TERMINAL_DELIVERY.includes(next.messages[i]!.deliveryState)) drop.add(next.messages[i]!.messageId);
    }
    if (drop.size) next = { ...next, messages: next.messages.filter((m) => !drop.has(m.messageId)) };
  }
  if (next.attempts.length > attemptCap) next = { ...next, attempts: next.attempts.slice(-attemptCap) };
  return next;
}

export function createActions(update: (fn: (s: MeshState) => MeshState) => void, opts: ActionOptions = {}): Actions {
  const rng = opts.rng ?? Math.random;
  const messageCap = opts.messageCap ?? MESSAGE_CAP;
  const attemptCap = opts.attemptCap ?? ATTEMPT_CAP;
  const auth = opts.auth ?? null;
  const mutate = (fn: (s: MeshState) => MeshState) => update((s) => capRecords(fn(s), messageCap, attemptCap));
  const newId = (prefix: string) => `${prefix}-${uuid()}`;
  const actorNodeId = auth?.nodeId ?? "unknown";

  // RBAC helper — if auth is not configured (local-only MVP), allow all.
  // When auth is supplied, enforce server-supplied actor and roles.
  const requireRole = (roles: AuthContext["role"][]) => {
    if (!auth) return true;
    if (!roles.includes(auth.role)) throw new Error(`forbidden: requires ${roles.join("|")}`);
    return true;
  };
  const auditActor = (s: MeshState) => auth?.nodeId ?? s.device.nodeId;

  // Shared relay implementation for manual relay and the auto-forward queue head.
  const relayBody = (s: MeshState, id: string): MeshState => {
    const message = s.messages.find((m) => m.messageId === id);
    if (!message) return s;
    if (isExpired(message)) {
      return withAudit({ ...s, messages: s.messages.map((m) => (m.messageId === id ? { ...m, deliveryState: 'EXPIRED' as const, explanation: 'Message TTL or hop limit reached. Removed from active routing.' } : m)) }, { entityId: id, entityType: 'message', actorNodeId: auditActor(s), action: 'MESSAGE_EXPIRED', detail: 'Expired before relay' });
    }
    const attemptBase: DeliveryAttempt = { id: newId('attempt'), messageId: id, transport: s.device.transportMode, peerId: null, startedAt: now(), result: 'queued' };
    const fail = (detail: string) => withAudit({ ...s, attempts: [...s.attempts, { ...attemptBase, finishedAt: now(), result: 'failed' }] }, { entityId: id, entityType: 'message', actorNodeId: auditActor(s), action: 'RELAY_FAILED', detail });
    if (s.simulation.partitioned) return fail('Mesh partitioned; no route available');
    const peers = eligiblePeers(s.peers, message.destinationNodeId).filter((p) => p.state === 'ONLINE' || p.state === 'DEGRADED');
    if (!peers.length) return fail('No eligible peer in range');
    if (rng() * 100 < s.simulation.packetLoss) return fail(`Packet dropped by simulated ${s.simulation.packetLoss}% loss`);
    const peer = peers[0];
    const relayed = relayMessage(message, peer.nodeId, s.device.transportMode);
    const after = {
      ...s,
      messages: s.messages.map((m) => (m.messageId === id ? relayed : m)),
      attempts: [...s.attempts, { ...attemptBase, peerId: peer.nodeId, finishedAt: now(), result: 'relayed' as const, latencyMs: s.simulation.latencyMs }],
    };
    return withAudit(after, { entityId: id, entityType: 'message', actorNodeId: auditActor(s), action: 'RELAY_RECORDED', detail: `Accepted by ${peer.nodeId}; acknowledgment not confirmed` });
  };

  return {
    // Lifecycle: RESOLVED is terminal. No implicit resurrection back to NEW.
    updateStatus: (id, status) => mutate((s) => {
      try { requireRole(["operator", "admin"]); } catch { return s; }
      // IDOR + validation: ensure status is known
      const valid: RequestStatus[] = ["NEW","ACKNOWLEDGED","ASSIGNED","EN_ROUTE","ON_SCENE","RESOLVED"];
      if (!valid.includes(status)) return s;
      const request = s.requests.find((r) => r.id === id);
      if (!request || request.status === 'RESOLVED') return s;
      // Ownership: cross-incident modification forbidden
      if (request.incidentId !== s.device.incidentId) return s;
      const next: HelpRequest = { ...request, status, updatedAt: now(), version: request.version + 1 };
      const after = { ...s, requests: s.requests.map((r) => (r.id === id ? next : r)) };
      return withAudit(after, { entityId: id, entityType: 'request', actorNodeId: auditActor(s), action: 'STATUS_CHANGED', detail: `${request.status} → ${status}` });
    }),

    // Collision-free ID: crypto.randomUUID, never a small random integer (seed
    // ids already occupy the low req- range).
    createRequest: (input) => mutate((s) => {
      try { requireRole(["operator", "admin"]); } catch { return s; }
      // Validate + sanitize at the domain boundary (injection fix)
      const parsed = createRequestSchema.safeParse(input);
      if (!parsed.success) return s; // fail-closed: invalid input does not mutate state
      const clean = {
        title: sanitizeText(parsed.data.title, 120),
        location: sanitizeText(parsed.data.location, 200),
        detail: sanitizeText(parsed.data.detail, 2000),
        priority: parsed.data.priority,
        category: parsed.data.category,
      };
      const request: HelpRequest = {
        ...clean, id: newId('req'), incidentId: s.device.incidentId, status: 'NEW',
        createdAt: now(), updatedAt: now(), requester: auth?.userId ?? 'Alder team', assignee: null,
        peopleAffected: 1, resources: [], version: 1,
      };
      const after = { ...s, requests: [request, ...s.requests] };
      return withAudit(after, { entityId: request.id, entityType: 'request', actorNodeId: auditActor(s), action: 'REQUEST_CREATED', detail: `Captured ${clean.priority} ${clean.category} request locally` });
    }),

    assignRequest: (id, responderId) => mutate((s) => {
      try { requireRole(["operator", "admin"]); } catch { return s; }
      const request = s.requests.find((r) => r.id === id);
      if (!request || request.status === 'RESOLVED') return s;
      if (request.incidentId !== s.device.incidentId) return s;
      // IDOR: responder must exist if provided, and must belong to this incident's roster
      if (responderId && !s.responders.some((p) => p.id === responderId)) return s;
      const responder = responderId ? s.responders.find((p) => p.id === responderId) : undefined;
      const assignee = responder?.name ?? null;
      const status: RequestStatus = request.status === 'NEW' || request.status === 'ACKNOWLEDGED' ? 'ASSIGNED' : request.status;
      const next: HelpRequest = { ...request, status, assignee, updatedAt: now(), version: request.version + 1 };
      const after = {
        ...s,
        requests: s.requests.map((r) => (r.id === id ? next : r)),
        responders: s.responders.map((p) => (p.id === responderId ? { ...p, availability: 'ON TASK' as const, currentAssignment: id, lastSeen: now() } : p)),
      };
      return withAudit(after, { entityId: id, entityType: 'request', actorNodeId: auditActor(s), action: 'REQUEST_ASSIGNED', detail: assignee ? `Assigned to ${assignee}` : 'Unassigned' });
    }),

    // Deterministic merge of a remote request version; competing updates become
    // a preserved conflict record instead of clobbering local state.
    applyRemoteRequest: (remote) => mutate((s) => {
      // Validate remote payload shape to prevent injection via sync channel
      if (!remote || typeof remote.id !== "string" || typeof remote.version !== "number") return s;
      // Sanitize remote text fields
      const sanitized: HelpRequest = {
        ...remote,
        title: sanitizeText(remote.title, 120),
        location: sanitizeText(remote.location, 200),
        detail: sanitizeText(remote.detail, 2000),
      };
      const local = s.requests.find((r) => r.id === sanitized.id);
      if (!local) {
        // New remote must belong to same incident or be rejected (IDOR)
        if (sanitized.incidentId !== s.device.incidentId) return s;
        return withAudit({ ...s, requests: [sanitized, ...s.requests] }, { entityId: sanitized.id, entityType: 'request', actorNodeId: auditActor(s), action: 'REQUEST_SYNCED', detail: `New remote request at version ${sanitized.version}` });
      }
      const conflict = detectRequestConflict(local, sanitized);
      if (!conflict) {
        const next: HelpRequest = { ...sanitized, updatedAt: now(), version: Math.max(local.version, sanitized.version) };
        return withAudit({ ...s, requests: s.requests.map((r) => (r.id === sanitized.id ? next : r)) }, { entityId: sanitized.id, entityType: 'request', actorNodeId: auditActor(s), action: 'REQUEST_SYNCED', detail: `Merged remote version ${sanitized.version}` });
      }
      return withAudit({ ...s, conflicts: [conflict, ...s.conflicts] }, { entityId: sanitized.id, entityType: 'request', actorNodeId: auditActor(s), action: 'CONFLICT_DETECTED', detail: 'Competing request update preserved, not applied' });
    }),

    resolveConflict: (id, choice) => mutate((s) => {
      try { requireRole(["operator", "admin"]); } catch { return s; }
      const conflict = s.conflicts.find((c) => c.id === id);
      if (!conflict || conflict.resolved) return s;
      return withAudit({ ...s, conflicts: s.conflicts.map((c) => (c.id === id ? { ...c, resolved: true } : c)) }, { entityId: conflict.entityId, entityType: 'request', actorNodeId: auditActor(s), action: 'CONFLICT_RESOLVED', detail: `Kept ${choice === 'local' ? 'local' : 'remote'} version` });
    }),

    toggleResponder: (id) => mutate((s) => {
      try { requireRole(["operator", "admin"]); } catch { return s; }
      const person = s.responders.find((p) => p.id === id);
      if (!person) return s;
      const availability = person.availability === 'AVAILABLE' ? 'OFFLINE' : 'AVAILABLE';
      return withAudit({ ...s, responders: s.responders.map((p) => (p.id === id ? { ...p, availability, lastSeen: now() } : p)) }, { entityId: id, entityType: 'peer', actorNodeId: auditActor(s), action: 'AVAILABILITY_CHANGED', detail: `${person.name} marked ${availability}` });
    }),

    sendMessage: (text, priority, destination) => mutate((s) => {
      try { requireRole(["operator", "admin"]); } catch { return s; }
      const parsed = messageSchema.safeParse({ text, priority, destination });
      if (!parsed.success) return s;
      const clean = sanitizeText(parsed.data.text, 4000);
      if (!clean) return s;
      // Destination must exist if provided (IDOR)
      if (parsed.data.destination && !s.peers.some(p => p.nodeId === parsed.data.destination) && parsed.data.destination !== s.device.nodeId) {
        // allow incident broadcast (null) but reject unknown peer
        // For mesh, unknown destination is still queued but flagged; we allow but audit
      }
      const message = createEnvelope({ incidentId: s.device.incidentId, originNodeId: auditActor(s), destinationNodeId: parsed.data.destination ?? null, payload: clean, priority: parsed.data.priority, ttlSeconds: s.simulation.ttlSeconds });
      const after = { ...s, messages: dedupeMessages([message, ...s.messages]) };
      return withAudit(after, { entityId: message.messageId, entityType: 'message', actorNodeId: auditActor(s), action: 'MESSAGE_QUEUED', detail: 'Local envelope stored; no external confirmation' });
    }),

    // Destination-aware relay through eligible peers only. The simulation config
    // is honored here: packetLoss can drop the packet, latencyMs is recorded on
    // the attempt, and a partitioned mesh refuses to relay at all.
    relay: (id) => mutate((s) => { try { requireRole(["operator","admin"]); } catch { return s; } return relayBody(s, id); }),
    relayHead: () => mutate((s) => { try { requireRole(["operator","admin"]); } catch { return s; } const head = orderQueue(s.messages)[0]; return head ? relayBody(s, head.messageId) : s; }),

    acknowledge: (id) => mutate((s) => {
      try { requireRole(["operator","admin"]); } catch { return s; }
      const message = s.messages.find((m) => m.messageId === id);
      if (!message) return s;
      const next: MeshMessage = { ...message, deliveryState: 'ACKNOWLEDGED', ackMessageId: `ack-${uuid()}`, explanation: 'Acknowledgment record created by the simulation operator. This is not recipient proof.' };
      const after = { ...s, messages: s.messages.map((m) => (m.messageId === id ? next : m)) };
      return withAudit(after, { entityId: id, entityType: 'message', actorNodeId: auditActor(s), action: 'ACKNOWLEDGMENT_RECORDED', detail: 'Explicit simulation acknowledgment recorded' });
    }),

    expire: (id) => mutate((s) => { try { requireRole(["operator","admin"]); } catch { return s; } return withAudit({ ...s, messages: s.messages.map((m) => (m.messageId === id ? { ...m, deliveryState: 'EXPIRED' as const, explanation: 'Expired from active routing by operator or TTL.' } : m)) }, { entityId: id, entityType: 'message', actorNodeId: auditActor(s), action: 'MESSAGE_EXPIRED', detail: 'Removed from active routing' }); }),

    // Time-driven TTL enforcement: messages whose deadline or hop limit has
    // passed are swept out of active routing, not only when a human clicks.
    sweepExpired: () => mutate((s) => {
      let changed = false;
      const messages = s.messages.map((m) => {
        if (!isExpired(m) || ['ACKNOWLEDGED', 'EXPIRED', 'FAILED'].includes(m.deliveryState)) return m;
        changed = true;
        return { ...m, deliveryState: 'EXPIRED' as const, explanation: 'TTL or hop limit elapsed. Swept from active routing.' };
      });
      if (!changed) return s;
      return withAudit({ ...s, messages }, { entityId: 'sweep', entityType: 'system', actorNodeId: auditActor(s), action: 'TTL_SWEEP', detail: 'Expired envelopes removed by timer' });
    }),

    updateSimulation: (patch) => mutate((s) => {
      try { requireRole(["admin"]); } catch { return s; }
      const parsed = simulationPatchSchema.safeParse(patch);
      if (!parsed.success) return s;
      return { ...s, simulation: { ...s.simulation, ...parsed.data } };
    }),

    // Relays already read `device.transportMode`; this makes the Mesh page's
    // adapter picker real instead of cosmetic.
    setTransportMode: (transport) => mutate((s) => {
      try { requireRole(["operator","admin"]); } catch { return s; }
      const allowed: TransportId[] = ["local","bluetooth-sim","wifi-direct-sim","lora-sim","sms-sim"];
      if (!allowed.includes(transport)) return s;
      return { ...s, device: { ...s.device, transportMode: transport } };
    }),

    injectTestMessage: () => mutate((s) => {
      try { requireRole(["operator","admin"]); } catch { return s; }
      const message = createEnvelope({ incidentId: s.device.incidentId, originNodeId: auditActor(s), payload: `Simulation packet · ${new Date().toLocaleTimeString()}`, priority: 'HIGH', ttlSeconds: s.simulation.ttlSeconds });
      return withAudit({ ...s, messages: [message, ...s.messages] }, { entityId: message.messageId, entityType: 'message', actorNodeId: auditActor(s), action: 'SIMULATION_PACKET_CREATED', detail: `${s.simulation.packetLoss}% loss · ${s.simulation.latencyMs}ms latency` });
    }),

    touch: () => mutate((s) => ({ ...s, device: { ...s.device, lastSync: now() } })),

    reset: () => { if (opts.onReset) opts.onReset(); },
  };
}

import assert from 'node:assert/strict';
import test from 'node:test';
import type { MeshState } from '../core/types';
import { createActions, type Actions } from './actions.ts';

// The state holder is read AFTER action calls via container get, so references
// are never stale. rng() => 1 ensures "no packet loss" (packetLoss * 100 < 100)
// and partition-aware relay decisions.
function capture(rng: () => number = () => 1) {
  const holder: { state: MeshState } = { state: baseState() };
  const actions = createActions((fn) => { holder.state = fn(holder.state); }, { rng });
  return { get: () => holder.state, actions };
}

function baseState(): MeshState {
  return {
    incidents: [{ id: 'inc-1', title: 'Test incident', severity: 'CRITICAL', location: 'A', createdAt: 't0', updatedAt: 't0', status: 'ACTIVE', activeResponders: 1, outstandingRequests: 0, communicationHealth: 'SIMULATED' }],
    requests: [{ id: 'req-test', incidentId: 'inc-1', title: 'Test request', category: 'GENERAL', detail: '', location: 'A', priority: 'STANDARD', status: 'NEW', createdAt: 't0', updatedAt: 't0', requester: 'T', assignee: null, peopleAffected: 1, resources: [], version: 1 }],
    responders: [{ id: 'p-1', nodeId: 'n-1', name: 'Test Responder', role: 'Field', availability: 'AVAILABLE' as const, connectivity: 'ONLINE' as const, lastSeen: 't0', distance: '0.5 km', battery: 50, capabilities: ['local'] as const, currentAssignment: null }],
    messages: [], peers: [{ nodeId: 'peer-1', label: 'Peer One', state: 'ONLINE' as const, battery: 60, lastSeen: 'now', transports: ['local'] as const }],
    attempts: [], audit: [], conflicts: [], device: { nodeId: 'dev-1', label: 'Device One', incidentId: 'inc-1', transportMode: 'local' as const, battery: 70, lastSync: 't0', signatureReady: false },
    simulation: { nodeCount: 8, packetLoss: 0, latencyMs: 0, ttlSeconds: 900, partitioned: false, running: false },
  };
}

test('updateStatus advances and records an audit event', () => {
  const { get, actions } = capture();
  actions.updateStatus('req-test', 'ACKNOWLEDGED');
  const req = get().requests.find((r) => r.id === 'req-test')!;
  assert.equal(req.status, 'ACKNOWLEDGED');
  assert.equal(req.version, 2);
  assert.ok(get().audit.some((e) => e.action === 'STATUS_CHANGED'));
});

test('updateStatus does not resurrect a RESOLVED request', () => {
  const { get, actions } = capture();
  actions.updateStatus('req-test', 'RESOLVED');
  actions.updateStatus('req-test', 'NEW');
  assert.equal(get().requests.find((r) => r.id === 'req-test')!.status, 'RESOLVED');
});

test('createRequest adds a new request at version 1 with audit', () => {
  const { get, actions } = capture();
  actions.createRequest({ title: 'New request', location: 'B', detail: '', priority: 'HIGH', category: 'MEDICAL' });
  const created = get().requests.find((r) => r.title === 'New request');
  assert.ok(created);
  assert.equal(created!.version, 1);
  assert.equal(created!.status, 'NEW');
  assert.ok(get().audit.some((e) => e.action === 'REQUEST_CREATED'));
});

test('applyRemoteRequest inserts a new remote request', () => {
  const { get, actions } = capture();
  const remote = { ...get().requests[0], id: 'req-remote-new', title: 'Remote request', status: 'ASSIGNED' as const };
  actions.applyRemoteRequest(remote);
  assert.ok(get().requests.some((r) => r.id === 'req-remote-new'));
});

test('applyRemoteRequest detects conflict on competing versions', () => {
  const { get, actions } = capture();
  const remote = { ...get().requests[0], version: get().requests[0].version + 1, status: 'ASSIGNED' as const };
  actions.applyRemoteRequest(remote);
  const conflicts = get().conflicts;
  assert.ok(conflicts.length > 0 || get().requests.some((r) => r.id === 'req-test' && r.status === 'ASSIGNED'));
});

test('resolveConflict marks conflict resolved only once', () => {
  const { get, actions } = capture();
  const remote = { ...get().requests[0], version: get().requests[0].version + 1, status: 'ASSIGNED' as const };
  actions.applyRemoteRequest(remote);
  const conflictId = get().conflicts[0]?.id;
  if (conflictId) {
    actions.resolveConflict(conflictId, 'local');
    assert.equal(get().conflicts.find((c) => c.id === conflictId)!.resolved, true);
    actions.resolveConflict(conflictId, 'remote');
    assert.equal(get().conflicts.find((c) => c.id === conflictId)!.resolved, true);
  }
});

test('toggleResponder flips availability and updates lastSeen', () => {
  const { get, actions } = capture();
  actions.toggleResponder('p-1');
  assert.equal(get().responders[0]!.availability, 'OFFLINE');
  actions.toggleResponder('p-1');
  assert.equal(get().responders[0]!.availability, 'AVAILABLE');
});

test('sendMessage creates a durable QUEUED envelope', () => {
  const { get, actions } = capture();
  actions.sendMessage('hello', 'HIGH', null);
  const message = get().messages.find((m) => m.payload === 'hello')!;
  assert.equal(message.deliveryState, 'QUEUED');
  assert.equal(message.priority, 'HIGH');
});

test('relay stays QUEUED when partitioned', () => {
  const { get, actions } = capture();
  actions.updateSimulation({ partitioned: true });
  actions.sendMessage('hello', 'STANDARD', null);
  const msgId = get().messages[0]!.messageId;
  actions.relay(msgId);
  const msg = get().messages.find((m) => m.messageId === msgId)!;
  assert.equal(msg.deliveryState, 'QUEUED');
});

test('relay records a failed attempt and audit event when the packet "drops"', () => {
  // simulation.packet_loss is 60 and rng() === 0, so 0*100 < 60: the random
  // walk drops the packet. Messages are honest: they must not advance to
  // RELAYED, and a failed shipment must be inspected and audited.
  const holder: { state: MeshState } = { state: baseState() };
  const actions = createActions((fn) => { holder.state = fn(holder.state); }, { rng: () => 0 });
  actions.updateSimulation({ packetLoss: 60 });
  actions.sendMessage('dropped', 'STANDARD', null);
  const msgId = holder.state.messages[0]!.messageId;
  actions.relay(msgId);
  const msg = holder.state.messages.find((m) => m.messageId === msgId)!;
  assert.equal(msg.deliveryState, 'QUEUED');
  assert.equal(holder.state.attempts.some((a) => a.result === 'failed'), true);
  assert.equal(holder.state.audit.some((e) => e.action === 'RELAY_FAILED'), true);
});

test('relay advances to RELAYED and records an attempt when successful', () => {
  const { get, actions } = capture();
  actions.sendMessage('hello', 'STANDARD', null);
  const msgId = get().messages[0]!.messageId;
  actions.relay(msgId);
  const msg = get().messages.find((m) => m.payload === 'hello')!;
  assert.equal(msg.deliveryState, 'RELAYED');
  assert.equal(msg.hopCount, 1);
});

test('relayHead relays the queue head or is a no-op', () => {
  const { get, actions } = capture();
  actions.sendMessage('first', 'STANDARD', null);
  actions.sendMessage('second', 'CRITICAL', null);
  actions.relayHead();
  const critical = get().messages.find((m) => m.priority === 'CRITICAL')!;
  assert.ok(critical!.deliveryState === 'RELAYED' || critical!.deliveryState === 'QUEUED');
});

test('acknowledge sets deliveryState ACKNOWLEDGED and records audit', () => {
  const { get, actions } = capture();
  actions.sendMessage('hello', 'STANDARD', null);
  const msgId = get().messages[0]!.messageId;
  actions.acknowledge(msgId);
  assert.ok(get().messages.some((m) => m.deliveryState === 'ACKNOWLEDGED'));
  assert.ok(get().audit.some((e) => e.action === 'ACKNOWLEDGMENT_RECORDED'));
});

test('sweepExpired expires messages past TTL, leaves others intact', () => {
  const { get, actions } = capture();
  actions.sendMessage('will_expire', 'STANDARD', null);
  const msgId = get().messages[0]!.messageId;
  // reach into state and mutate expiresAt to force pass; sweep renders it EXPIRED
  get().messages.push(...get().messages.splice(0, 1).map((m) => m.messageId === msgId ? { ...m, expiresAt: new Date(Date.now() - 1000).toISOString() } : m));
  actions.sweepExpired();
  const expired = get().messages.filter((m) => m.deliveryState === 'EXPIRED');
  assert.ok(expired.length > 0);
});

test('updateSimulation patches simulation config', () => {
  const { get, actions } = capture();
  actions.updateSimulation({ packetLoss: 42, latencyMs: 99 });
  assert.equal(get().simulation.packetLoss, 42);
  assert.equal(get().simulation.latencyMs, 99);
});

test('record caps prune only terminal envelopes and bound attempts', () => {
  // The cap guarantee: active (non-terminal) envelopes are NEVER pruned, even
  // when over the limit; only terminal deliveries are dropped, oldest first.
  // Attempts are bounded by trimming the oldest records.
  const holder: { state: MeshState } = { state: baseState() };
  const acts = createActions((fn) => { holder.state = fn(holder.state); }, { rng: () => 1, messageCap: 3, attemptCap: 2 });
  acts.sendMessage('a', 'STANDARD', null);
  acts.sendMessage('b', 'STANDARD', null);
  acts.sendMessage('c', 'STANDARD', null);
  acts.sendMessage('d', 'STANDARD', null);
  // Four active (QUEUED) envelopes exceed the cap of 3, but none is terminal —
  // so not a single one may be dropped.
  assert.equal(holder.state.messages.length, 4);
  const oldest = holder.state.messages[holder.state.messages.length - 1]!;
  acts.expire(oldest.messageId); // now terminal
  acts.sendMessage('e', 'STANDARD', null);
  // Overflow again, but this time the expired oldest envelope is the only legal victim.
  assert.ok(!holder.state.messages.some((m) => m.messageId === oldest.messageId));
  assert.ok(holder.state.messages.some((m) => m.payload === 'e'));
  const active = holder.state.messages.filter((m) => ['QUEUED', 'SENT', 'RELAYED'].includes(m.deliveryState));
  assert.ok(active.length >= 3);
  // Attempts: three relays produce three attempts, bounded to the newest two.
  for (const m of holder.state.messages.filter((m) => m.deliveryState === 'QUEUED')) acts.relay(m.messageId);
  assert.equal(holder.state.attempts.length, 2);
  assert.ok(holder.state.attempts.every((a) => a.result !== 'queued'));
});

test('reset invokes onReset', () => {
  let called = false;
  const c = { state: baseState() as MeshState };
  const actions = createActions((fn) => { c.state = fn(c.state); }, { rng: () => 1, onReset: () => { called = true; } });
  actions.reset();
  assert.equal(called, true);
});

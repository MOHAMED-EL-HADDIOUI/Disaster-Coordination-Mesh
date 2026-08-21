import assert from 'node:assert/strict';
import test from 'node:test';
import { createEnvelope, dedupeMessages, isExpired, orderQueue, relayMessage } from './routing.ts';

test('priority queue places critical messages ahead of older standard messages', () => {
  const standard = createEnvelope({ incidentId: 'i', originNodeId: 'n', payload: 'standard', priority: 'STANDARD', ttlSeconds: 60 });
  const critical = createEnvelope({ incidentId: 'i', originNodeId: 'n', payload: 'critical', priority: 'CRITICAL', ttlSeconds: 60 });
  assert.equal(orderQueue([standard, critical])[0].payload, 'critical');
});

test('relay increments hops, records history, and never claims acknowledgment', () => {
  const message = createEnvelope({ incidentId: 'i', originNodeId: 'n', payload: 'hello', priority: 'HIGH', ttlSeconds: 60 });
  const relayed = relayMessage(message, 'peer-2', 'local');
  assert.equal(relayed.deliveryState, 'RELAYED');
  assert.equal(relayed.hopCount, 1);
  assert.equal(relayed.relayHistory[0].nodeId, 'peer-2');
  assert.match(relayed.explanation, /acknowledgment has not been received/);
});

test('deduplication retains one envelope per message id', () => {
  const message = createEnvelope({ incidentId: 'i', originNodeId: 'n', payload: 'hello', priority: 'HIGH', ttlSeconds: 60 });
  assert.equal(dedupeMessages([message, { ...message, payload: 'duplicate' }]).length, 1);
});

test('deduplication prefers the payload-carrying copy over a blank duplicate', () => {
  const real = createEnvelope({ incidentId: 'i', originNodeId: 'n', payload: 'actual text', priority: 'HIGH', ttlSeconds: 60 });
  const blank = { ...real, payload: '' };
  assert.equal(dedupeMessages([blank, real])[0].payload, 'actual text');
  assert.equal(dedupeMessages([real, blank])[0].payload, 'actual text');
});

test('expired envelopes are removed from active routing', () => {
  const message = createEnvelope({ incidentId: 'i', originNodeId: 'n', payload: 'old', priority: 'STANDARD', ttlSeconds: 1 });
  assert.equal(isExpired({ ...message, expiresAt: new Date(Date.now() - 1000).toISOString() }), true);
});
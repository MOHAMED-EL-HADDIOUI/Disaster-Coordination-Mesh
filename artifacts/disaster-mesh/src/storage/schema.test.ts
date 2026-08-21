import assert from 'node:assert/strict';
import test from 'node:test';
import type { MeshMessage } from '../core/types';
import { seedState } from '../core/seed.ts';
import { createEnvelope } from '../mesh/routing.ts';
import { meshStateSchema } from './schema.ts';
import { recordDedupe } from './localDb.ts';

// The seed is the shape every fresh session starts from, so it must always
// survive validation: a fresh-reload user must never see a fallback flicker
// caused by our own seed data.
test('seedState parses against the persistence schema', () => {
  const parsed = meshStateSchema.safeParse(seedState);
  assert.equal(parsed.success, true);
});

// Forward compatibility: records written by a newer app version may carry
// extra keys. They must still load instead of being dropped.
test('unknown extra keys are tolerated', () => {
  const withExtras = { ...seedState, futureFlag: true, device: { ...seedState.device, futureDeviceFlag: 1 } };
  const parsed = meshStateSchema.safeParse(withExtras);
  assert.equal(parsed.success, true);
});

// Defense in depth: a corrupt or older-shape localDb record must fail
// validation gracefully (safeParse, never a throw) so loadMeshState returns
// its fallback instead of crashing the UI.
test('broken shapes are rejected gracefully', () => {
  const missingDevice = structuredClone(seedState);
  delete (missingDevice as Record<string, unknown>).device;
  assert.equal(meshStateSchema.safeParse(missingDevice).success, false);

  const badTransport = structuredClone(seedState);
  badTransport.device.transportMode = 'carrier-pigeon' as never;
  assert.equal(meshStateSchema.safeParse(badTransport).success, false);

  const nullSnapshot = meshStateSchema.safeParse(null);
  assert.equal(nullSnapshot.success, false);
});

// Envelopes created at runtime must round-trip through the schema so the
// debounced persistence loop never drops a valid in-memory message.
test('freshly created envelopes pass persistence validation', () => {
  const envelope = createEnvelope({ incidentId: 'inc-1', originNodeId: 'dev-1', payload: 'hello', priority: 'HIGH', ttlSeconds: 900 });
  const parsed = meshStateSchema.safeParse({ ...seedState, messages: [envelope, ...seedState.messages] });
  assert.equal(parsed.success, true);
});

const truncate = (message: MeshMessage): MeshMessage => ({ ...message, payload: '', explanation: '' });

test('recordDedupe keeps the payload-carrying copy regardless of order', () => {
  const real = createEnvelope({ incidentId: 'inc-1', originNodeId: 'dev-1', payload: 'the real payload', priority: 'STANDARD', ttlSeconds: 900 });
  const blank = truncate(real);

  const blankFirst = recordDedupe([blank, real]);
  assert.equal(blankFirst.length, 1);
  assert.equal(blankFirst[0]!.payload, 'the real payload');

  const realFirst = recordDedupe([real, blank]);
  assert.equal(realFirst.length, 1);
  assert.equal(realFirst[0]!.payload, 'the real payload');
});

test('recordDedupe leaves distinct envelopes untouched', () => {
  const a = createEnvelope({ incidentId: 'inc-1', originNodeId: 'dev-1', payload: 'first', priority: 'STANDARD', ttlSeconds: 900 });
  const b = createEnvelope({ incidentId: 'inc-1', originNodeId: 'dev-1', payload: 'second', priority: 'HIGH', ttlSeconds: 900 });
  const result = recordDedupe([a, b]);
  assert.equal(result.length, 2);
});

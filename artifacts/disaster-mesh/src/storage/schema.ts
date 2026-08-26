import { z } from 'zod';

// Loose-by-field schemas: unknown extra keys are tolerated (forward compatibility)
// while every required field is checked, so a localDb record from an older shape
// fails validation instead of crashing the UI at runtime.

const iso = z.string();
const priority = z.enum(['CRITICAL', 'HIGH', 'STANDARD']);
const transportId = z.enum(['local', 'bluetooth-sim', 'wifi-direct-sim', 'lora-sim', 'sms-sim']);
const connectivity = z.enum(['ONLINE', 'DEGRADED', 'OFFLINE', 'UNKNOWN']);
const delivery = z.enum(['CREATED', 'QUEUED', 'SENT', 'RELAYED', 'DELIVERED', 'ACKNOWLEDGED', 'FAILED', 'EXPIRED', 'REJECTED', 'UNKNOWN']);

const signature = z.object({ kind: z.literal('DEMO'), marker: z.string() });
const relayHop = z.object({ nodeId: z.string(), at: iso, transport: transportId, result: z.enum(['accepted', 'dropped', 'expired']) });
const meshMessage = z.object({
  messageId: z.string(), incidentId: z.string(), originNodeId: z.string(), senderNodeId: z.string(),
  destinationNodeId: z.string().nullable(), broadcastScope: z.string().nullable(), timestamp: iso,
  ttlSeconds: z.number(), hopLimit: z.number(), hopCount: z.number(), priority,
  payloadType: z.enum(['TEXT', 'REQUEST_UPDATE', 'ACK']), payload: z.string(), signature, deliveryState: delivery,
  relayHistory: z.array(relayHop), expiresAt: iso, explanation: z.string(), ackMessageId: z.string().optional(),
});
const incident = z.object({
  id: z.string(), title: z.string(), severity: priority, location: z.string(), createdAt: iso, updatedAt: iso,
  status: z.enum(['ACTIVE', 'CONTAINED', 'CLOSED']), activeResponders: z.number(), outstandingRequests: z.number(),
  communicationHealth: z.enum(['SIMULATED', 'LOCAL_ONLY', 'CONNECTED', 'DISCONNECTED', 'UNKNOWN']),
});
const helpRequest = z.object({
  id: z.string(), incidentId: z.string(), title: z.string(), category: z.string(), detail: z.string(),
  location: z.string(), priority, status: z.enum(['NEW', 'ACKNOWLEDGED', 'ASSIGNED', 'EN_ROUTE', 'ON_SCENE', 'RESOLVED']),
  createdAt: iso, updatedAt: iso, requester: z.string(), assignee: z.string().nullable(), peopleAffected: z.number(),
  resources: z.array(z.string()), version: z.number(),
});
const responder = z.object({
  id: z.string(), nodeId: z.string(), name: z.string(), role: z.string(),
  availability: z.enum(['AVAILABLE', 'ON TASK', 'OFFLINE']), connectivity, lastSeen: iso,
  distance: z.string(), battery: z.number(), capabilities: z.array(transportId), currentAssignment: z.string().nullable(),
});
const peer = z.object({ nodeId: z.string(), label: z.string(), state: connectivity, battery: z.number(), lastSeen: iso, transports: z.array(transportId) });
const attempt = z.object({
  id: z.string(), messageId: z.string(), transport: transportId, peerId: z.string().nullable(),
  startedAt: iso, finishedAt: iso.optional(), result: z.enum(['queued', 'relayed', 'delivered', 'failed', 'expired']), latencyMs: z.number().optional(),
});
const auditEvent = z.object({ id: z.string(), entityId: z.string(), entityType: z.enum(['request', 'message', 'peer', 'system']), at: iso, actorNodeId: z.string(), action: z.string(), detail: z.string() });
const conflict = z.object({
  id: z.string(), entityId: z.string(), entityType: z.enum(['request', 'message']), detectedAt: iso, reason: z.string(),
  localVersion: z.string(), remoteVersion: z.string(), resolved: z.boolean(),
});
const device = z.object({ nodeId: z.string(), label: z.string(), incidentId: z.string(), transportMode: transportId, battery: z.number(), lastSync: iso, signatureReady: z.boolean() });
const simulation = z.object({ nodeCount: z.number(), packetLoss: z.number(), latencyMs: z.number(), ttlSeconds: z.number(), partitioned: z.boolean(), running: z.boolean() });

function stripProto<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") return obj;
  const clean: any = Array.isArray(obj) ? [] : {};
  for (const [k, v] of Object.entries(obj as any)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    clean[k] = stripProto(v as any);
  }
  return clean as T;
}

export const meshStateSchema = z
  .object({
    incidents: z.array(incident),
    requests: z.array(helpRequest),
    responders: z.array(responder),
    messages: z.array(meshMessage),
    peers: z.array(peer),
    attempts: z.array(attempt),
    audit: z.array(auditEvent),
    conflicts: z.array(conflict),
    device,
    simulation,
  })
  .transform((val) => stripProto(val));

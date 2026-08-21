import type { DeliveryAttempt, MeshMessage, Peer, Priority } from '../core/types';

const rank: Record<Priority, number> = { CRITICAL: 0, HIGH: 1, STANDARD: 2 };
export const orderQueue = (messages: MeshMessage[]) => [...messages].filter((m) => m.deliveryState === 'QUEUED' || m.deliveryState === 'SENT' || m.deliveryState === 'RELAYED').sort((a, b) => rank[a.priority] - rank[b.priority] || Date.parse(a.timestamp) - Date.parse(b.timestamp));
export const isExpired = (message: MeshMessage, at = Date.now()) => Date.parse(message.expiresAt) <= at || message.hopCount >= message.hopLimit;
// Raw duplicates always collapse; concrete copies additionally prefer an
// envelope that carries a payload, so a payload-less duplicate (e.g. one
// stamped during a fastest-possible save race) never shadows the real copy.
export const dedupeMessages = (messages: MeshMessage[]) => {
  const byId = new Map<string, MeshMessage>();
  for (const message of messages) {
    const existing = byId.get(message.messageId);
    if (!existing || (!existing.payload && message.payload)) byId.set(message.messageId, message);
  }
  return Array.from(byId.values());
};
export function relayMessage(message: MeshMessage, nodeId: string, transport: DeliveryAttempt['transport'], at = new Date().toISOString()): MeshMessage {
  if (isExpired(message)) return { ...message, deliveryState: 'EXPIRED', explanation: 'Message TTL or hop limit reached. Removed from active routing.' };
  return { ...message, senderNodeId: nodeId, hopCount: message.hopCount + 1, deliveryState: 'RELAYED', relayHistory: [...message.relayHistory, { nodeId, at, transport, result: 'accepted' }], explanation: `Relayed through ${nodeId}. Final recipient acknowledgment has not been received.` };
}
export function createEnvelope(input: { incidentId: string; originNodeId: string; destinationNodeId?: string | null; payload: string; priority: Priority; ttlSeconds: number }): MeshMessage {
  const timestamp = new Date().toISOString();
  const messageId = `msg-${crypto.randomUUID()}`;
  return { messageId, incidentId: input.incidentId, originNodeId: input.originNodeId, senderNodeId: input.originNodeId, destinationNodeId: input.destinationNodeId ?? null, broadcastScope: input.destinationNodeId ? null : 'incident', timestamp, ttlSeconds: input.ttlSeconds, hopLimit: 8, hopCount: 0, priority: input.priority, payloadType: 'TEXT', payload: input.payload, signature: { kind: 'DEMO', marker: 'unsigned browser identity' }, deliveryState: 'QUEUED', relayHistory: [], expiresAt: new Date(Date.now() + input.ttlSeconds * 1000).toISOString(), explanation: 'Local copy stored. No external transport confirmation received.' };
}
export function eligiblePeers(peers: Peer[], destinationNodeId: string | null) {
  return peers.filter((peer) => peer.state !== 'OFFLINE' && (!destinationNodeId || peer.nodeId === destinationNodeId));
}
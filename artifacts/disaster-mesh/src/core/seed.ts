import type { MeshState, Signature } from './types';

const iso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60000).toISOString();
const hop = (nodeId: string, transport: 'local' | 'bluetooth-sim' | 'wifi-direct-sim' | 'lora-sim' | 'sms-sim', at: string) => ({ nodeId, transport, at, result: 'accepted' as const });
const demoSig = (marker: string): Signature => ({ kind: 'DEMO', marker });

export const seedState: MeshState = {
  incidents: [{ id: 'inc-flood-01', title: 'Major flooding · Alder neighborhood', severity: 'CRITICAL', location: 'Alder Street district', createdAt: iso(190), updatedAt: iso(3), status: 'ACTIVE', activeResponders: 4, outstandingRequests: 3, communicationHealth: 'SIMULATED' }],
  requests: [
    { id: 'req-104', incidentId: 'inc-flood-01', title: 'Medication pickup for two households', category: 'MEDICAL', detail: 'Insulin and blood pressure medication needed before evening.', location: 'Northgate Apartments', priority: 'CRITICAL', status: 'NEW', createdAt: iso(18), updatedAt: iso(18), requester: 'Maya Chen', assignee: null, peopleAffected: 4, resources: ['Insulin', 'Blood pressure medication'], version: 1 },
    { id: 'req-103', incidentId: 'inc-flood-01', title: 'Check on mobility-limited resident', category: 'WELFARE', detail: 'Third-floor resident has not answered the door since the aftershock.', location: 'Juniper Court · Building B', priority: 'HIGH', status: 'EN_ROUTE', createdAt: iso(43), updatedAt: iso(8), requester: 'Owen Brooks', assignee: 'Rhea Solis', peopleAffected: 1, resources: ['Radio', 'Two-person team'], version: 2 },
    { id: 'req-102', incidentId: 'inc-flood-01', title: 'Water distribution at community hall', category: 'SUPPLY', detail: 'Six cases staged at the east entrance. Need one person to organize the queue.', location: 'Westside Community Hall', priority: 'STANDARD', status: 'ASSIGNED', createdAt: iso(86), updatedAt: iso(21), requester: 'Tariq Bell', assignee: 'Jonas Reed', peopleAffected: 28, resources: ['Water', 'Household log'], version: 2 },
    { id: 'req-101', incidentId: 'inc-flood-01', title: 'Family reunification board', category: 'SHELTER', detail: 'Set up paper board at the library entrance and relay names to the neighborhood watch.', location: 'Alder Street Library', priority: 'STANDARD', status: 'RESOLVED', createdAt: iso(142), updatedAt: iso(76), requester: 'Lin Park', assignee: 'Maya Chen', peopleAffected: 12, resources: ['Paper', 'Marker'], version: 4 },
  ],
  responders: [
    { id: 'p-1', nodeId: 'NODE-02-RHEA', name: 'Rhea Solis', role: 'Field lead', availability: 'ON TASK', connectivity: 'DEGRADED', lastSeen: iso(2), distance: '0.4 km', battery: 64, capabilities: ['local', 'bluetooth-sim'], currentAssignment: 'req-103' },
    { id: 'p-2', nodeId: 'NODE-03-JONAS', name: 'Jonas Reed', role: 'Logistics', availability: 'AVAILABLE', connectivity: 'ONLINE', lastSeen: iso(4), distance: '0.8 km', battery: 82, capabilities: ['local', 'wifi-direct-sim'], currentAssignment: 'req-102' },
    { id: 'p-3', nodeId: 'NODE-04-MAYA', name: 'Maya Chen', role: 'Medical liaison', availability: 'AVAILABLE', connectivity: 'ONLINE', lastSeen: iso(6), distance: '1.1 km', battery: 91, capabilities: ['local', 'sms-sim'], currentAssignment: null },
    { id: 'p-4', nodeId: 'NODE-05-OWEN', name: 'Owen Brooks', role: 'Neighborhood watch', availability: 'ON TASK', connectivity: 'OFFLINE', lastSeen: iso(12), distance: '1.6 km', battery: 23, capabilities: ['local'], currentAssignment: null },
    { id: 'p-5', nodeId: 'NODE-06-LIN', name: 'Lin Park', role: 'Shelter coordinator', availability: 'OFFLINE', connectivity: 'UNKNOWN', lastSeen: iso(38), distance: '2.3 km', battery: 8, capabilities: ['lora-sim'], currentAssignment: null },
  ],
  peers: [
    { nodeId: 'NODE-02-RHEA', label: 'Rhea · field lead', state: 'DEGRADED', battery: 64, lastSeen: iso(2), transports: ['local', 'bluetooth-sim'] },
    { nodeId: 'NODE-03-JONAS', label: 'Jonas · logistics', state: 'ONLINE', battery: 82, lastSeen: iso(4), transports: ['local', 'wifi-direct-sim'] },
    { nodeId: 'NODE-04-MAYA', label: 'Maya · medical', state: 'ONLINE', battery: 91, lastSeen: iso(6), transports: ['local', 'sms-sim'] },
    { nodeId: 'NODE-07-ISOLATED', label: 'Isolated node', state: 'OFFLINE', battery: 12, lastSeen: iso(71), transports: ['lora-sim'] },
  ],
  messages: [
    { messageId: 'msg-003', incidentId: 'inc-flood-01', originNodeId: 'DM-7K4P-ALDER', senderNodeId: 'NODE-02-RHEA', destinationNodeId: 'DM-7K4P-ALDER', broadcastScope: null, timestamp: iso(8), ttlSeconds: 1800, hopLimit: 8, hopCount: 2, priority: 'HIGH', payloadType: 'TEXT', payload: 'Route changed: use Alder underpass, main road blocked.', signature: demoSig('sig_93b1'), deliveryState: 'RELAYED', relayHistory: [hop('NODE-03-JONAS', 'local', iso(7)), hop('DM-7K4P-ALDER', 'wifi-direct-sim', iso(6))], expiresAt: new Date(Date.now() + 1700 * 1000).toISOString(), explanation: 'Relayed through NODE-03-JONAS. Final recipient acknowledgment has not been received.' },
    { messageId: 'msg-002', incidentId: 'inc-flood-01', originNodeId: 'DM-7K4P-ALDER', senderNodeId: 'DM-7K4P-ALDER', destinationNodeId: 'NODE-03-JONAS', broadcastScope: null, timestamp: iso(24), ttlSeconds: 3600, hopLimit: 8, hopCount: 1, priority: 'STANDARD', payloadType: 'TEXT', payload: 'Water queue is moving. Requesting another case at 16:30.', signature: demoSig('sig_a402'), deliveryState: 'DELIVERED', relayHistory: [hop('NODE-03-JONAS', 'local', iso(23))], expiresAt: new Date(Date.now() + 3500 * 1000).toISOString(), explanation: 'Local peer accepted this message. No recipient acknowledgment received.' },
    { messageId: 'msg-001', incidentId: 'inc-flood-01', originNodeId: 'DM-7K4P-ALDER', senderNodeId: 'DM-7K4P-ALDER', destinationNodeId: 'NODE-04-MAYA', broadcastScope: null, timestamp: iso(31), ttlSeconds: 900, hopLimit: 4, hopCount: 0, priority: 'CRITICAL', payloadType: 'TEXT', payload: 'I am at Northgate entrance with the medication list.', signature: demoSig('sig_19cc'), deliveryState: 'QUEUED', relayHistory: [], expiresAt: new Date(Date.now() + 780 * 1000).toISOString(), explanation: 'Local copy stored. No external transport confirmation received.' },
  ],
  attempts: [{ id: 'attempt-1', messageId: 'msg-003', transport: 'wifi-direct-sim', peerId: 'NODE-03-JONAS', startedAt: iso(8), finishedAt: iso(7), result: 'relayed', latencyMs: 180 }],
  audit: [{ id: 'audit-1', entityId: 'req-103', entityType: 'request', at: iso(8), actorNodeId: 'NODE-02-RHEA', action: 'STATUS_CHANGED', detail: 'ASSIGNED → EN_ROUTE' }, { id: 'audit-2', entityId: 'msg-003', entityType: 'message', at: iso(6), actorNodeId: 'DM-7K4P-ALDER', action: 'RELAY_RECORDED', detail: 'Accepted from NODE-03-JONAS over simulated Wi-Fi Direct' }],
  conflicts: [],
  device: { nodeId: 'DM-7K4P-ALDER', label: 'Alder Street tablet', incidentId: 'inc-flood-01', transportMode: 'local', battery: 72, lastSync: iso(3), signatureReady: false },
  simulation: { nodeCount: 8, packetLoss: 8, latencyMs: 180, ttlSeconds: 900, partitioned: false, running: false },
};
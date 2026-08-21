export type Priority = 'CRITICAL' | 'HIGH' | 'STANDARD';
export type RequestStatus = 'NEW' | 'ACKNOWLEDGED' | 'ASSIGNED' | 'EN_ROUTE' | 'ON_SCENE' | 'RESOLVED';
export type ConnectivityState = 'ONLINE' | 'DEGRADED' | 'OFFLINE' | 'UNKNOWN';
export type DeliveryState = 'CREATED' | 'QUEUED' | 'SENT' | 'RELAYED' | 'DELIVERED' | 'ACKNOWLEDGED' | 'FAILED' | 'EXPIRED' | 'REJECTED' | 'UNKNOWN';
export type TransportState = 'SIMULATED' | 'LOCAL_ONLY' | 'CONNECTED' | 'DISCONNECTED' | 'UNKNOWN';
export type TransportId = 'local' | 'bluetooth-sim' | 'wifi-direct-sim' | 'lora-sim' | 'sms-sim';

// Signature boundary: 'DEMO' carries an honest marker, never a verifier. Real
// transport auth will arrive as new kinds ('CRYPTO', …) without breaking old records.
export type Signature = { kind: 'DEMO'; marker: string };
export type RelayHop = { nodeId: string; at: string; transport: TransportId; result: 'accepted' | 'dropped' | 'expired' };
export type MeshMessage = {
  messageId: string;
  incidentId: string;
  originNodeId: string;
  senderNodeId: string;
  destinationNodeId: string | null;
  broadcastScope: string | null;
  timestamp: string;
  ttlSeconds: number;
  hopLimit: number;
  hopCount: number;
  priority: Priority;
  payloadType: 'TEXT' | 'REQUEST_UPDATE' | 'ACK';
  payload: string;
  signature: Signature;
  deliveryState: DeliveryState;
  relayHistory: RelayHop[];
  expiresAt: string;
  explanation: string;
  ackMessageId?: string;
};

export type Incident = {
  id: string; title: string; severity: Priority; location: string;
  createdAt: string; updatedAt: string; status: 'ACTIVE' | 'CONTAINED' | 'CLOSED';
  activeResponders: number; outstandingRequests: number; communicationHealth: TransportState;
};
export type HelpRequest = {
  id: string; incidentId: string; title: string; category: string; detail: string;
  location: string; priority: Priority; status: RequestStatus; createdAt: string;
  updatedAt: string; requester: string; assignee: string | null; peopleAffected: number;
  resources: string[]; version: number;
};
export type Responder = {
  id: string; nodeId: string; name: string; role: string; availability: 'AVAILABLE' | 'ON TASK' | 'OFFLINE';
  connectivity: ConnectivityState; lastSeen: string; distance: string; battery: number;
  capabilities: TransportId[]; currentAssignment: string | null;
};
export type Peer = { nodeId: string; label: string; state: ConnectivityState; battery: number; lastSeen: string; transports: TransportId[] };
export type DeliveryAttempt = { id: string; messageId: string; transport: TransportId; peerId: string | null; startedAt: string; finishedAt?: string; result: 'queued' | 'relayed' | 'delivered' | 'failed' | 'expired'; latencyMs?: number };
export type AuditEvent = { id: string; entityId: string; entityType: 'request' | 'message' | 'peer' | 'system'; at: string; actorNodeId: string; action: string; detail: string };
export type ConflictRecord = { id: string; entityId: string; entityType: 'request' | 'message'; detectedAt: string; reason: string; localVersion: string; remoteVersion: string; resolved: boolean };
export type DeviceConfig = { nodeId: string; label: string; incidentId: string; transportMode: TransportId; battery: number; lastSync: string; signatureReady: boolean };
export type SimulationConfig = { nodeCount: number; packetLoss: number; latencyMs: number; ttlSeconds: number; partitioned: boolean; running: boolean };
export type MeshState = {
  incidents: Incident[]; requests: HelpRequest[]; responders: Responder[]; messages: MeshMessage[];
  peers: Peer[]; attempts: DeliveryAttempt[]; audit: AuditEvent[]; conflicts: ConflictRecord[];
  device: DeviceConfig; simulation: SimulationConfig;
};
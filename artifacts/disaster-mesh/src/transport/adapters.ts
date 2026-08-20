import type { DeliveryAttempt, MeshMessage, Peer, TransportId, TransportState } from '../core/types';

export type TransportCapabilities = { radio: boolean; relay: boolean; maxPayload: number; honestLabel: string };
export type TransportStatus = { id: TransportId; state: TransportState; available: boolean; explanation: string };
export interface TransportAdapter {
  id: TransportId;
  name: string;
  capabilities: TransportCapabilities;
  getStatus(): Promise<TransportStatus>;
  discoverPeers(): Promise<Peer[]>;
  send(message: MeshMessage, peer?: Peer): Promise<DeliveryAttempt>;
}

const definitions: Array<[TransportId, string, string]> = [
  ['local', 'Local device', 'LOCAL_ONLY'], ['bluetooth-sim', 'Bluetooth simulator', 'SIMULATED'],
  ['wifi-direct-sim', 'Wi-Fi Direct simulator', 'SIMULATED'], ['lora-sim', 'LoRa simulator', 'SIMULATED'], ['sms-sim', 'SMS simulator', 'SIMULATED'],
];

export function createSimulatedAdapters(): TransportAdapter[] {
  return definitions.map(([id, name, label]) => ({
    id, name,
    capabilities: { radio: false, relay: id !== 'sms-sim', maxPayload: id === 'sms-sim' ? 160 : 4096, honestLabel: label },
    async getStatus() { return { id, state: label as TransportState, available: id === 'local', explanation: id === 'local' ? 'Stored on this device. No external transport confirmation.' : 'SIMULATION — NO REAL RADIO/SMS TRANSMISSION' }; },
    async discoverPeers() { return []; },
    async send(message: MeshMessage, peer?: Peer) {
      const now = new Date().toISOString();
      return { id: `attempt-${message.messageId}-${id}`, messageId: message.messageId, transport: id, peerId: peer?.nodeId ?? null, startedAt: now, finishedAt: now, result: 'relayed' as const, latencyMs: 0 };
    },
  }));
}
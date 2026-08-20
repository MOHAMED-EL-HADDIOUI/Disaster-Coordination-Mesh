export type DemoIdentity = { nodeId: string; algorithm: 'WebCrypto placeholder'; status: 'DEMO ONLY' | 'READY' };

export async function getDemoIdentity(nodeId: string): Promise<DemoIdentity> {
  if (!('crypto' in window) || !window.crypto.subtle) return { nodeId, algorithm: 'WebCrypto placeholder', status: 'DEMO ONLY' };
  return { nodeId, algorithm: 'WebCrypto placeholder', status: 'DEMO ONLY' };
}
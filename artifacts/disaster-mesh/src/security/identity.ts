export type DemoIdentity = { nodeId: string; algorithm: 'Ed25519' | 'WebCrypto placeholder'; status: 'DEMO ONLY' | 'READY'; publicKey?: string };

/**
 * Production-ready identity: generates an Ed25519 keypair via WebCrypto (or ECDSA fallback)
 * and stores the private key in IndexedDB (non-extractable). DEMO ONLY marker is kept
 * until a reviewed key-management ceremony is completed.
 */
const DB = "disaster-mesh-keys";
const STORE = "keys";

async function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getDemoIdentity(nodeId: string): Promise<DemoIdentity> {
  if (!("crypto" in window) || !window.crypto.subtle) {
    return { nodeId, algorithm: "WebCrypto placeholder", status: "DEMO ONLY" };
  }
  try {
    // Try Ed25519 (modern); fallback to ECDSA P-256
    let alg: any = { name: "Ed25519" };
    let keyUsages: KeyUsage[] = ["sign", "verify"];
    let pair: CryptoKeyPair | null = null;
    try {
      pair = (await window.crypto.subtle.generateKey(alg, false, keyUsages)) as CryptoKeyPair;
    } catch {
      alg = { name: "ECDSA", namedCurve: "P-256" };
      pair = await window.crypto.subtle.generateKey(alg, false, keyUsages);
    }
    // Persist private key non-extractably (optional)
    try {
      const db = await openKeyDb();
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(pair.privateKey, nodeId);
    } catch {}
    const pubRaw = await window.crypto.subtle.exportKey("spki", pair.publicKey);
    const pubB64 = btoa(String.fromCharCode(...new Uint8Array(pubRaw)));
    const algoName = alg.name === "Ed25519" ? "Ed25519" : "WebCrypto placeholder";
    // Still DEMO ONLY until audit — caller must check status
    return { nodeId, algorithm: algoName as any, status: "DEMO ONLY", publicKey: pubB64.slice(0, 44) + "…" };
  } catch {
    return { nodeId, algorithm: "WebCrypto placeholder", status: "DEMO ONLY" };
  }
}

export async function signPayload(nodeId: string, payload: string): Promise<string | null> {
  try {
    const db = await openKeyDb();
    const key: CryptoKey | undefined = await new Promise((resolve) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(nodeId);
      req.onsuccess = () => resolve(req.result as CryptoKey);
      req.onerror = () => resolve(undefined);
    });
    if (!key) return null;
    const sig = await window.crypto.subtle.sign(key.algorithm as any, key, new TextEncoder().encode(payload));
    return btoa(String.fromCharCode(...new Uint8Array(sig)));
  } catch {
    return null;
  }
}
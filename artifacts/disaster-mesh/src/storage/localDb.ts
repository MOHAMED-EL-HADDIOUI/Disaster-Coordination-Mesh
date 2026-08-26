import type { MeshMessage, MeshState } from '../core/types';
import { meshStateSchema } from './schema.ts';

// "Write-wins that keeps the receipt": a snapshot stamped mid-mutation can
// hold a payload-less duplicate of a real envelope (observed on the reload
// path). When two records share an ID, keep whichever carries a payload
// instead of letting the blank last-writer shadow the real copy.
export function recordDedupe(messages: MeshMessage[]): MeshMessage[] {
  const byId = new Map<string, MeshMessage>();
  for (const record of messages) {
    const existing = byId.get(record.messageId);
    if (!existing || (!existing.payload && record.payload)) byId.set(record.messageId, record);
  }
  return Array.from(byId.values());
}

const DB_NAME = 'disaster-mesh-local';
const STORE = 'snapshots';
const KEY = 'mesh-state';

const openDb = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export type StorageStatus = 'unknown' | 'available' | 'unavailable';

// Truthful storage probe for the System page: opens the database and performs a
// probe write instead of asserting health statically.
export async function storageStatus(): Promise<StorageStatus> {
  if (!('indexedDB' in window)) return 'unavailable';
  try {
    const probe = await openDb();
    await new Promise<void>((resolve, reject) => {
      const request = probe.transaction(STORE, 'readwrite').objectStore(STORE).put(Date.now(), 'mesh-health-probe');
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    probe.transaction(STORE, 'readwrite').objectStore(STORE).delete('mesh-health-probe');
    return 'available';
  } catch { return 'unavailable'; }
}

export async function loadMeshState(fallback: MeshState): Promise<MeshState> {
  if (!('indexedDB' in window)) return fallback;
  try {
    const db = await openDb();
    const stored = await new Promise<unknown>((resolve) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(undefined);
    });
    const parsed = meshStateSchema.safeParse(stored);
    if (!parsed.success) return fallback;
    return { ...parsed.data, messages: recordDedupe(parsed.data.messages) };
  } catch { return fallback; }
}

export async function saveMeshState(state: MeshState): Promise<boolean> {
  if (!('indexedDB' in window)) return false;
  try {
    // Strip prototype keys before persisting (defense in depth for deserialization)
    const safe = JSON.parse(JSON.stringify(state)) as MeshState;
    // Explicitly remove proto pollution keys if present
    if ((safe as any).__proto__ || (safe as any).constructor) {
      delete (safe as any).__proto__;
      delete (safe as any).constructor;
    }
    const db = await openDb();
    return await new Promise<boolean>((resolve) => {
      const request = db.transaction(STORE, 'readwrite').objectStore(STORE).put(safe, KEY);
      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
    });
  } catch { return false; }
}

export async function clearMeshState(): Promise<void> {
  if (!('indexedDB' in window)) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(KEY);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

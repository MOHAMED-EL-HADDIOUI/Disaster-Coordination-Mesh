import type { MeshState } from '../core/types';

const DB_NAME = 'disaster-mesh-local';
const STORE = 'snapshots';
const KEY = 'mesh-state';

const openDb = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function loadMeshState<T extends MeshState>(fallback: T): Promise<T> {
  if (!('indexedDB' in window)) return fallback;
  try {
    const db = await openDb();
    return await new Promise<T>((resolve) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve((request.result as T | undefined) ?? fallback);
      request.onerror = () => resolve(fallback);
    });
  } catch { return fallback; }
}

export async function saveMeshState(state: MeshState): Promise<void> {
  if (!('indexedDB' in window)) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(STORE, 'readwrite').objectStore(STORE).put(state, KEY);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch { /* UI remains operational; diagnostics reports storage health */ }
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
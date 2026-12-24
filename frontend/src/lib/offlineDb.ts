/**
 * IndexedDB offline storage for Anvaya Offline PWA:
 * - Caches published form definitions for offline rendering
 * - Stores local drafts
 * - Queues offline submissions with idempotency keys for duplicate-free sync
 */
const DB_NAME = "anvaya_offline_db";
const DB_VERSION = 1;

export interface QueuedSubmission {
  idempotency_key: string;
  slug: string;
  answers: Record<string, any>;
  completion_seconds: number;
  language: string;
  created_at: string;
  status: "queued" | "synced" | "failed";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("forms")) {
        db.createObjectStore("forms", { keyPath: "slug" });
      }
      if (!db.objectStoreNames.contains("queue")) {
        db.createObjectStore("queue", { keyPath: "idempotency_key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheFormOffline(slug: string, formPayload: any): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction("forms", "readwrite");
    tx.objectStore("forms").put({ slug, payload: formPayload, cached_at: new Date().toISOString() });
  } catch {
    // IndexedDB unavailable in restricted contexts
  }
}

export async function getCachedFormOffline(slug: string): Promise<any | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction("forms", "readonly");
      const req = tx.objectStore("forms").get(slug);
      req.onsuccess = () => resolve(req.result?.payload || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function enqueueOfflineSubmission(item: QueuedSubmission): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("queue", "readwrite");
    tx.objectStore("queue").put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listQueuedSubmissions(slug?: string): Promise<QueuedSubmission[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction("queue", "readonly");
      const req = tx.objectStore("queue").getAll();
      req.onsuccess = () => {
        const all = (req.result || []) as QueuedSubmission[];
        resolve(slug ? all.filter((x) => x.slug === slug && x.status !== "synced") : all);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function removeQueuedSubmission(idempotencyKey: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction("queue", "readwrite");
    tx.objectStore("queue").delete(idempotencyKey);
    tx.oncomplete = () => resolve();
  });
}

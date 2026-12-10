import { VaultError, type VaultRecord } from './crypto';

/** Stockage abstrait : permet de tester sans navigateur. */
export interface VaultStorage {
  get(): Promise<VaultRecord | null>;
  put(record: VaultRecord): Promise<void>;
  clear(): Promise<void>;
}

export const DB_NAME = 'resilia-vault';
const STORE = 'vault';
const KEY = 'current';

const unavailable = () =>
  new VaultError('STOCKAGE_INDISPONIBLE', 'Le stockage du navigateur est indisponible (navigation privée ?).');

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(unavailable());
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(unavailable());
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(unavailable());
    });
  } finally {
    db.close();
  }
}

export const indexedDbStorage: VaultStorage = {
  async get() {
    return ((await run('readonly', (s) => s.get(KEY))) as VaultRecord | undefined) ?? null;
  },
  async put(record) {
    await run('readwrite', (s) => s.put(record, KEY));
  },
  async clear() {
    await run('readwrite', (s) => s.clear());
  },
};

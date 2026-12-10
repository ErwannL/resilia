import { decryptPayload, encryptPayload, VaultError } from './crypto';
import { indexedDbStorage, type VaultStorage } from './storage';
import type { Transaction } from '../import';

export { VaultError, passphraseStrength, MIN_PASSPHRASE_LENGTH, PBKDF2_ITERATIONS } from './crypto';
export type { VaultRecord, Strength } from './crypto';
export type { VaultStorage } from './storage';
export { indexedDbStorage, DB_NAME } from './storage';

/** Contenu chiffré : les transactions et la liste « à résilier ». */
export interface VaultPayload {
  transactions: Transaction[];
  toCancel: string[];
}

export async function saveVault(
  payload: VaultPayload,
  passphrase: string,
  storage: VaultStorage = indexedDbStorage,
): Promise<void> {
  await storage.put(await encryptPayload(payload, passphrase));
}

export async function hasVault(storage: VaultStorage = indexedDbStorage): Promise<boolean> {
  try {
    return (await storage.get()) !== null;
  } catch {
    return false;
  }
}

function isPayload(x: unknown): x is VaultPayload {
  const p = x as VaultPayload | null;
  return !!p && Array.isArray(p.transactions) && Array.isArray(p.toCancel);
}

export async function openVault(passphrase: string, storage: VaultStorage = indexedDbStorage): Promise<VaultPayload> {
  const record = await storage.get();
  if (!record) throw new VaultError('COFFRE_ABSENT', 'Aucun coffre n’est enregistré sur cet appareil.');
  const payload = await decryptPayload(record, passphrase);
  if (!isPayload(payload)) throw new VaultError('COFFRE_ILLISIBLE', 'Le contenu du coffre est illisible.');
  return payload;
}

export async function deleteVault(storage: VaultStorage = indexedDbStorage): Promise<void> {
  await storage.clear();
}

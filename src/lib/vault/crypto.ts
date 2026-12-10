/** Chiffrement du coffre local : PBKDF2-SHA256 → AES-GCM 256. Tout se passe dans le navigateur. */
export const VAULT_VERSION = 1;
export const PBKDF2_ITERATIONS = 600_000;
export const MIN_PASSPHRASE_LENGTH = 10;
const SALT_BYTES = 16;
const IV_BYTES = 12;

/** Entrée unique stockée : jamais de donnée en clair, seulement `data` chiffré. */
export interface VaultRecord {
  v: number;
  salt: Uint8Array;
  iv: Uint8Array;
  iterations: number;
  data: Uint8Array;
}

export class VaultError extends Error {
  readonly code: 'PHRASE_INVALIDE' | 'PHRASE_FAUSSE' | 'COFFRE_ABSENT' | 'COFFRE_ILLISIBLE' | 'STOCKAGE_INDISPONIBLE';
  constructor(code: VaultError['code'], message: string) {
    super(message);
    this.name = 'VaultError';
    this.code = code;
  }
}

const enc = new TextEncoder();
const dec = new TextDecoder();

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase.normalize('NFKC')), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptPayload(payload: unknown, passphrase: string): Promise<VaultRecord> {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new VaultError('PHRASE_INVALIDE', `La phrase secrète doit faire au moins ${MIN_PASSPHRASE_LENGTH} caractères.`);
  }
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    enc.encode(JSON.stringify(payload)),
  );
  return { v: VAULT_VERSION, salt, iv, iterations: PBKDF2_ITERATIONS, data: new Uint8Array(cipher) };
}

export async function decryptPayload(record: VaultRecord, passphrase: string): Promise<unknown> {
  if (record.v !== VAULT_VERSION) {
    throw new VaultError('COFFRE_ILLISIBLE', 'Ce coffre a été créé par une version incompatible de RÉSILIA.');
  }
  const key = await deriveKey(passphrase, record.salt, record.iterations);
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv as BufferSource }, key, record.data as BufferSource);
  } catch {
    throw new VaultError('PHRASE_FAUSSE', 'Phrase secrète incorrecte (ou coffre altéré). Vérifiez votre saisie et réessayez.');
  }
  try {
    return JSON.parse(dec.decode(plain));
  } catch {
    throw new VaultError('COFFRE_ILLISIBLE', 'Le contenu du coffre est illisible.');
  }
}

export type Strength = { score: 0 | 1 | 2 | 3; label: string };

/** Indicateur de solidité volontairement simple (longueur et variété), pas une garantie. */
export function passphraseStrength(p: string): Strength {
  if (p.length < MIN_PASSPHRASE_LENGTH) return { score: 0, label: 'Trop courte' };
  const classes = [/[a-zà-ÿ]/, /[A-ZÀ-ß]/, /\d/, /[^A-Za-zÀ-ÿ\d]/].filter((r) => r.test(p)).length;
  if (p.length >= 20 || (p.length >= 14 && classes >= 3)) return { score: 3, label: 'Solide' };
  if (p.length >= 14 || classes >= 3) return { score: 2, label: 'Correcte' };
  return { score: 1, label: 'Faible' };
}

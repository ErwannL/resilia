import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  deleteVault,
  hasVault,
  openVault,
  passphraseStrength,
  saveVault,
  VaultError,
  type VaultPayload,
  type VaultRecord,
  type VaultStorage,
} from './index';
import { PBKDF2_ITERATIONS } from './crypto';

function memoryStorage(): VaultStorage & { record: VaultRecord | null } {
  const s = {
    record: null as VaultRecord | null,
    async get() {
      return s.record;
    },
    async put(r: VaultRecord) {
      s.record = r;
    },
    async clear() {
      s.record = null;
    },
  };
  return s;
}

const payload: VaultPayload = {
  transactions: [{ id: 't1', date: '2026-01-05', label: 'PRLV SEPA STREAMFLIX', amount: -13.99 }],
  toCancel: ['streamflix'],
};
const phrase = 'correct-horse-battery';

describe('coffre local', () => {
  it('chiffre puis rouvre avec la bonne phrase', async () => {
    const st = memoryStorage();
    await saveVault(payload, phrase, st);
    expect(await hasVault(st)).toBe(true);
    expect(await openVault(phrase, st)).toEqual(payload);
  });

  it('stocke un format versionné sans donnée en clair', async () => {
    const st = memoryStorage();
    await saveVault(payload, phrase, st);
    const r = st.record!;
    expect(r.v).toBe(1);
    expect(r.salt.length).toBe(16);
    expect(r.iv.length).toBe(12);
    expect(r.iterations).toBe(PBKDF2_ITERATIONS);
    expect(r.iterations).toBeGreaterThanOrEqual(600_000);
    expect(new TextDecoder('latin1').decode(r.data)).not.toContain('STREAMFLIX');
    expect(Object.keys(r).sort()).toEqual(['data', 'iterations', 'iv', 'salt', 'v']);
  });

  it('sel et IV changent à chaque enregistrement', async () => {
    const a = memoryStorage();
    const b = memoryStorage();
    await saveVault(payload, phrase, a);
    await saveVault(payload, phrase, b);
    expect(a.record!.salt).not.toEqual(b.record!.salt);
    expect(a.record!.iv).not.toEqual(b.record!.iv);
  });

  it('refuse une mauvaise phrase avec une erreur en français', async () => {
    const st = memoryStorage();
    await saveVault(payload, phrase, st);
    await expect(openVault('mauvaise-phrase-1', st)).rejects.toMatchObject({
      name: 'VaultError',
      code: 'PHRASE_FAUSSE',
      message: expect.stringContaining('Phrase secrète incorrecte'),
    });
  });

  it('détecte un coffre altéré', async () => {
    const st = memoryStorage();
    await saveVault(payload, phrase, st);
    st.record!.data[0] = (st.record!.data[0] ?? 0) ^ 1;
    await expect(openVault(phrase, st)).rejects.toMatchObject({ code: 'PHRASE_FAUSSE' });
  });

  it('refuse une phrase trop courte et n’écrit rien', async () => {
    const st = memoryStorage();
    await expect(saveVault(payload, 'court', st)).rejects.toBeInstanceOf(VaultError);
    expect(st.record).toBeNull();
  });

  it('openVault sans coffre, puis deleteVault', async () => {
    const st = memoryStorage();
    await expect(openVault(phrase, st)).rejects.toMatchObject({ code: 'COFFRE_ABSENT' });
    await saveVault(payload, phrase, st);
    await deleteVault(st);
    expect(await hasVault(st)).toBe(false);
  });

  it('indicateur de solidité', () => {
    expect(passphraseStrength('abc').score).toBe(0);
    expect(passphraseStrength('abcdefghij').score).toBe(1);
    expect(passphraseStrength('Abcdefghij12!x').score).toBe(3);
    expect(passphraseStrength('une phrase vraiment longue ici').score).toBe(3);
  });
});

describe('stockage IndexedDB', () => {
  it('aller-retour via fake-indexeddb', async () => {
    const { indexedDbStorage } = await import('./storage');
    await saveVault(payload, phrase, indexedDbStorage);
    expect(await hasVault(indexedDbStorage)).toBe(true);
    expect(await openVault(phrase, indexedDbStorage)).toEqual(payload);
    await deleteVault(indexedDbStorage);
    expect(await hasVault(indexedDbStorage)).toBe(false);
  });
});

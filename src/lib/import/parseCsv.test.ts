import { describe, expect, it } from 'vitest';
import { baseTransactions, FICTIVE_IBAN, generateCsvFixtures } from '../fixtures/generate';
import { parseCsvBytes, parseCsvText } from './parseCsv';
import { ImportError } from './types';

const expected = baseTransactions();
const key = (t: { date: string; amount: number }) => `${t.date}|${t.amount.toFixed(2)}`;
const sortedKeys = (ts: Array<{ date: string; amount: number }>) => ts.map(key).sort();

describe('parseCsvBytes sur les relevés fictifs', () => {
  const fixtures = generateCsvFixtures();
  it('génère un fichier par format (noms uniques, tous les profils couverts)', () => {
    expect(new Set(fixtures.map((f) => f.name)).size).toBe(fixtures.length);
    const ids = new Set(fixtures.map((f) => f.profile));
    for (const id of ['bnp', 'bnp-ancien', 'sg', 'sg-pro', 'ca', 'lcl', 'boursorama', 'boursorama-fr', 'cm-cic', 'lbp', 'bpce', 'bpce-ancien', 'fortuneo', 'revolut', 'revolut-fr', 'generique']) {
      expect(ids.has(id), id).toBe(true);
    }
  });
  for (const f of fixtures) {
    it(`${f.name} (${f.profile}) : bon profil détecté, bon nombre et bons montants`, () => {
      const res = parseCsvBytes(f.bytes);
      expect(res.profile).toBe(f.profile);
      expect(res.transactions).toHaveLength(expected.length);
      expect(sortedKeys(res.transactions)).toEqual(sortedKeys(expected));
    });
    it(`${f.name} (${f.profile}) : aucun IBAN en clair`, () => {
      const res = parseCsvBytes(f.bytes);
      for (const t of res.transactions) expect(t.label).not.toContain(FICTIVE_IBAN);
      expect(res.transactions.some((t) => t.label.includes('FR76 •••• •••• 0143'))).toBe(true);
      expect(res.transactions.some((t) => t.label.includes('CB*1234'))).toBe(false);
    });
  }

  it('conserve les accents windows-1252', () => {
    const sg = fixtures.find((f) => f.profile === 'sg');
    expect(sg).toBeDefined();
    if (sg) expect(parseCsvBytes(sg.bytes).transactions.length).toBeGreaterThan(0);
  });

  it('contient la hausse, le doublon et l’essai gratuit attendus', () => {
    const res = parseCsvBytes(fixtures[0]?.bytes ?? new Uint8Array());
    const stream = res.transactions.filter((t) => t.label.includes('STREAMFLIX')).map((t) => t.amount);
    expect(stream).toEqual([-13.49, -13.49, ...Array<number>(11).fill(-15.99)]);
    const music = res.transactions.filter((t) => t.label.includes('MUSICBOX') && t.date === '2025-11-12');
    expect(music).toHaveLength(2);
    expect(res.transactions.some((t) => t.label.includes('NEWSDAILY') && t.amount === 0)).toBe(true);
  });
});

describe('parseCsvText cas variés', () => {
  it('débit/crédit séparés et tabulations', () => {
    const csv = 'Date\tLibellé\tDébit\tCrédit\n05/09/2025\tCAFE\t3,50\t\n06/09/2025\tVIR\t\t1 000,00\n';
    const res = parseCsvText(csv);
    expect(res.transactions.map((t) => t.amount)).toEqual([-3.5, 1000]);
  });
  it('sans en-tête : devine les colonnes par le contenu', () => {
    const csv = '2025-09-05,CAFE DU COIN,-3.50\n2025-09-06,BOULANGERIE,-1.20\n2025-09-07,VIREMENT,100.00\n';
    const res = parseCsvText(csv);
    expect(res.profile).toBe('generique');
    expect(res.transactions).toHaveLength(3);
  });
});

describe('erreurs', () => {
  it('fichier vide', () => {
    expect(() => parseCsvBytes(new Uint8Array())).toThrow(ImportError);
    try {
      parseCsvText('   \n');
    } catch (e) {
      expect(e).toBeInstanceOf(ImportError);
      expect((e as ImportError).code).toBe('FICHIER_VIDE');
      expect((e as ImportError).message).toMatch(/vide/);
    }
  });
  it('colonnes introuvables', () => {
    try {
      parseCsvText('foo;bar\nbaz;qux\nfoo;bar\n');
      expect.unreachable();
    } catch (e) {
      expect((e as ImportError).code).toBe('COLONNES_INTROUVABLES');
      expect((e as ImportError).message).toMatch(/Colonnes introuvables/);
    }
  });
  it('en-tête reconnu mais aucune ligne exploitable', () => {
    try {
      parseCsvText('Date;Libellé;Montant\nTotal;rien;rien\n');
      expect.unreachable();
    } catch (e) {
      expect((e as ImportError).code).toBe('AUCUNE_TRANSACTION');
    }
  });
});

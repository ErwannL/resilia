import { describe, expect, it } from 'vitest';
import { buildLetter, legalLines, LetterInputError, validateLetterInput, type LetterInput } from './letter';
import { CONTRACT_TYPES, LEGAL_BY_TYPE } from './legal';

const base: LetterInput = {
  merchant: 'StreamFlix',
  fullName: 'Camille Test',
  address: '1 rue Fictive\n75000 Paris',
  effectiveDate: '2027-01-31',
  contractType: 'other',
  today: '2026-12-10',
};

describe('buildLetter', () => {
  it('type incertain : « À vérifier » et aucune référence L2', () => {
    for (const t of ['gym', 'press', 'insurance', 'other'] as const) {
      const text = buildLetter({ ...base, contractType: t });
      expect(text).toContain('À vérifier');
      expect(text).not.toContain('L2');
    }
  });

  it('type en ligne : cite L215-1-1', () => {
    const text = buildLetter({ ...base, contractType: 'online' });
    expect(text).toContain('L215-1-1');
    expect(text).toContain('2022-1158');
    expect(text).not.toContain('À vérifier');
  });

  it('reconduction tacite : cite L215-1', () => {
    const text = buildLetter({ ...base, tacitRenewal: true });
    expect(text).toContain('L215-1');
    expect(text).toContain('À vérifier');
  });

  it('champs manquants : lève une erreur explicite', () => {
    const bad = { ...base, fullName: ' ', address: '', effectiveDate: '' };
    expect(validateLetterInput(bad)).toHaveLength(3);
    expect(() => buildLetter(bad)).toThrow(LetterInputError);
    expect(() => buildLetter(bad)).toThrow(/nom est obligatoire/);
  });

  it('date impossible refusée', () => {
    expect(validateLetterInput({ ...base, effectiveDate: '2027-02-31' })).toHaveLength(1);
  });

  it('inclut référence, motif, adresse du service et dates formatées', () => {
    const text = buildLetter({ ...base, customerRef: 'C-42', serviceAddress: 'BP 1\n13000 Marseille', reason: 'Déménagement' });
    expect(text).toContain('n° C-42');
    expect(text).toContain('Motif : Déménagement');
    expect(text).toContain('13000 Marseille');
    expect(text).toContain('31/01/2027');
    expect(text).toContain('Fait le 10/12/2026');
  });
});

describe('table légale', () => {
  it('seuls « online » et « telecom » sont certains ; les entrées incertaines ne portent aucune citation', () => {
    for (const t of CONTRACT_TYPES) {
      const b = LEGAL_BY_TYPE[t];
      expect(b.certain).toBe(t === 'online' || t === 'telecom');
      if (b.certain) expect(b.source).toMatch(/^https:\/\/www\.(service-public\.gouv|arcep)\.fr\//);
      if (!b.certain) expect(b.citation).toBe('');
      expect(b.source).not.toBe('');
    }
  });
});

describe('télécom', () => {
  it('cite L224-39 et le préavis de dix jours', () => {
    const lines = legalLines('telecom', false);
    expect(lines.join(' ')).toContain('L224-39');
    expect(lines.join(' ')).toContain('dix jours');
  });
});

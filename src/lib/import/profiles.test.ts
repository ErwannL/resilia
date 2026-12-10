import { describe, expect, it } from 'vitest';
import { baseTransactions, FICTIVE_IBAN, generateCsvFixtures } from '../fixtures/generate';
import { BANK_PROFILES } from './profiles';
import { parseCsvBytes, parseCsvText } from './parseCsv';
import { importFile } from './index';
import { ImportError } from './types';

const expected = baseTransactions();
const fixtures = generateCsvFixtures();
const byName = (name: string) => {
  const f = fixtures.find((x) => x.name === name);
  if (!f) throw new Error(`fixture introuvable : ${name}`);
  return parseCsvBytes(f.bytes);
};

/** Un cas par fichier : profil attendu, et un libellé précis avec sa date et son signe. */
const CASES: Array<{ file: string; profile: string; label: string; date: string; sign: -1 | 1 }> = [
  { file: 'releve-bnp.csv', profile: 'bnp', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-bnp-2018.csv', profile: 'bnp', label: 'PRLV SEPA GYMPLUS ABONNEMENT', date: '2025-09-03', sign: -1 },
  { file: 'releve-bnp-ancien.csv', profile: 'bnp-ancien', label: 'VIR SEPA SALAIRE ACME FICTIVE', date: '2025-09-01', sign: 1 },
  { file: 'releve-societe-generale.csv', profile: 'sg', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-societe-generale-pro.csv', profile: 'sg-pro', label: 'VIR SEPA SALAIRE ACME FICTIVE', date: '2025-09-01', sign: 1 },
  { file: 'releve-credit-agricole.csv', profile: 'ca', label: 'PRLV SEPA GYMPLUS ABONNEMENT', date: '2025-09-03', sign: -1 },
  { file: 'releve-lcl.csv', profile: 'lcl', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-boursorama.csv', profile: 'boursorama', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-boursorama-2022.csv', profile: 'boursorama', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-boursorama-2019.csv', profile: 'boursorama', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-boursorama-fr.csv', profile: 'boursorama-fr', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-credit-mutuel-cic.csv', profile: 'cm-cic', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-credit-mutuel-cic-1col.csv', profile: 'cm-cic', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-la-banque-postale.csv', profile: 'lbp', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-caisse-epargne.csv', profile: 'bpce', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-caisse-epargne-ancien.csv', profile: 'bpce-ancien', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-fortuneo.csv', profile: 'fortuneo', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-revolut.csv', profile: 'revolut', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
  { file: 'releve-revolut-fr.csv', profile: 'revolut-fr', label: 'PRLV SEPA STREAMFLIX', date: '2025-09-05', sign: -1 },
];

describe('un test par profil sur sa fixture fictive', () => {
  it('couvre toutes les fixtures CSV sauf le format générique', () => {
    const names = fixtures.filter((f) => f.profile !== 'generique').map((f) => f.name).sort();
    expect(CASES.map((c) => c.file).sort()).toEqual(names);
  });

  it('chaque profil déclaré a au moins une fixture', () => {
    const ids = new Set(fixtures.map((f) => f.profile));
    for (const p of BANK_PROFILES) expect(ids.has(p.id), p.id).toBe(true);
    expect(ids.has('lcl') && ids.has('bnp-ancien')).toBe(true);
  });

  for (const c of CASES) {
    it(`${c.file} : profil ${c.profile}, ${expected.length} transactions, signes et libellé`, () => {
      const res = byName(c.file);
      expect(res.profile).toBe(c.profile);
      expect(res.profileName).not.toMatch(/approximatif/i);
      expect(res.transactions).toHaveLength(expected.length);
      const tx = res.transactions.find((t) => t.date === c.date && t.label === c.label);
      expect(tx, `${c.label} le ${c.date}`).toBeDefined();
      expect(Math.sign(tx?.amount ?? 0)).toBe(c.sign);
      // Un débit est négatif, un crédit positif, quelle que soit l'écriture dans le fichier.
      for (const t of res.transactions) {
        if (/^(PAIEMENT CB|PRLV)/.test(t.label)) expect(t.amount, t.label).toBeLessThanOrEqual(0);
        if (t.label.startsWith('VIR SEPA SALAIRE')) expect(t.amount).toBeGreaterThan(0);
      }
      expect(res.transactions.map((t) => t.date).sort()).toEqual(expected.map((t) => t.date).sort());
    });
  }
});

describe('préambule et IBAN', () => {
  it('ignore le préambule et n’en laisse rien sortir (IBAN du préambule SG pro)', () => {
    const f = fixtures.find((x) => x.name === 'releve-societe-generale-pro.csv');
    expect(f && new TextDecoder('windows-1252').decode(f.bytes)).toContain(FICTIVE_IBAN);
    const res = parseCsvBytes(f?.bytes ?? new Uint8Array());
    expect(JSON.stringify(res)).not.toContain(FICTIVE_IBAN);
    expect(JSON.stringify(res)).not.toMatch(/AGENCE FICTIVE|Solde au/);
  });

  it('un IBAN dans un libellé reste masqué, y compris dans un champ multi-lignes', () => {
    const csv = `Date;Libellé;Débit euros;Crédit euros;\n05/10/2025;"VIR SEPA\n   M. EXEMPLE ${FICTIVE_IBAN}";120,00;;\n`;
    const res = parseCsvText(csv);
    expect(res.transactions[0]?.label).toBe('VIR SEPA M. EXEMPLE FR76 •••• •••• 0143');
    expect(res.transactions[0]?.amount).toBe(-120);
  });

  it('retrouve l’en-tête après une quinzaine de lignes de préambule', () => {
    const pre = Array.from({ length: 12 }, (_, i) => `Ligne ${i};IBAN ${FICTIVE_IBAN}`).join('\n');
    const res = parseCsvText(`${pre}\n\nDate;Libellé;Débit euros;Crédit euros;\n05/10/2025;CAFE;3,50;;\n`);
    expect(res.profile).toBe('ca');
    expect(JSON.stringify(res)).not.toContain(FICTIVE_IBAN);
  });
});

describe('lecture robuste', () => {
  it('Crédit Agricole : libellé sur plusieurs lignes, espace insécable, « ; » final, débit positif', () => {
    const csv =
      'Date;Libellé;Débit euros;Crédit euros;\r\n\r\n01/09/2025;"PAIEMENT CB\r\n     MUSICBOX";1 234,50;;\r\n\r\n02/09/2025;"VIR";;2 000,00;\r\n';
    const res = parseCsvText(csv);
    expect(res.transactions.map((t) => [t.date, t.label, t.amount])).toEqual([
      ['2025-09-01', 'PAIEMENT CB MUSICBOX', -1234.5],
      ['2025-09-02', 'VIR', 2000],
    ]);
  });

  it('BOM, signe + explicite, décimales non complétées, point décimal, dates variées', () => {
    const csv = '﻿Date;Libellé;Montant\n05-10-2025;A;+25,5\n06/10/25;B;-6,4\n2025-10-07;C;300\n2025-10-08 12:30:00;D;-1.5\n';
    const res = parseCsvText(csv);
    expect(res.transactions.map((t) => [t.date, t.amount])).toEqual([
      ['2025-10-05', 25.5],
      ['2025-10-06', -6.4],
      ['2025-10-07', 300],
      ['2025-10-08', -1.5],
    ]);
  });

  it('Société Générale pro : une ligne de continuation complète le libellé précédent', () => {
    const f = fixtures.find((x) => x.name === 'releve-societe-generale-pro.csv');
    const res = parseCsvBytes(f?.bytes ?? new Uint8Array());
    expect(res.transactions.some((t) => t.label === 'VIR SEPA SALAIRE ACME FICTIVE')).toBe(true);
    expect(res.transactions.some((t) => /^(ACME FICTIVE|LECLAIR)$/.test(t.label))).toBe(false);
  });

  it('LCL : les soldes de début et de fin à 4 champs sont ignorés, libellé débit col. 5 ou crédit col. 6', () => {
    const csv = [
      '31/08/2025;1234,56;;00040123456',
      '01/09/2025;2150;Virement;;;VIR SEPA SALAIRE;;Revenu',
      '02/09/2025;-26,4;Carte;;PAIEMENT CB COURSES;;;Dépense',
      '03/09/2025;-9;Prélèvement;;PRLV SEPA GYMPLUS;;;Dépense',
      '30/09/2026;1234,37;;00040123456',
    ].join('\n');
    const res = parseCsvText(csv);
    expect(res.profile).toBe('lcl');
    expect(res.transactions.map((t) => [t.label, t.amount])).toEqual([
      ['VIR SEPA SALAIRE', 2150],
      ['PAIEMENT CB COURSES', -26.4],
      ['PRLV SEPA GYMPLUS', -9],
    ]);
  });

  it('BNP ancien sans en-tête : ligne de solde ignorée', () => {
    const csv = '31/08/2025;;;SOLDE;1 234,56\n01/09/2025;Divers;Divers;PRLV SEPA GYMPLUS;-29,90\n02/09/2025;Divers;Divers;VIR SALAIRE;2 150,00\n';
    const res = parseCsvText(csv);
    expect(res.profile).toBe('bnp-ancien');
    expect(res.transactions.map((t) => t.amount)).toEqual([-29.9, 2150]);
  });

  it('pas de faux positif : un fichier sans en-tête à 3 colonnes reste générique', () => {
    expect(parseCsvText('2025-09-05,CAFE DU COIN,-3.50\n2025-09-06,BOULANGERIE,-1.20\n2025-09-07,VIREMENT,100.00\n').profile).toBe('generique');
  });

  it('pas de faux positif : un fichier à en-tête n’est jamais pris pour LCL ou BNP ancien', () => {
    for (const f of fixtures) {
      if (f.profile === 'lcl' || f.profile === 'bnp-ancien') continue;
      expect(parseCsvBytes(f.bytes).profile, f.name).not.toMatch(/^(lcl|bnp-ancien)$/);
    }
  });

  it('Boursorama français : la PREMIÈRE colonne « Solde » est le montant, la seconde le solde du compte', () => {
    const csv =
      '"Date Opération";"Date Valeur";Libellé;"Libellé Suggéré";Catégorie;"Catégorie Parente";Solde;Commentaire;"Numéro Compte";"Libellé Compte";Solde;Pointage\n' +
      '2026-09-28;2026-09-28;"PRLV SEPA BOXINTERNET";"BOXINTERNET";Divers;Divers;"-3 963,00";;00040123456;FICTIF;"12 345,67";\n';
    const res = parseCsvText(csv);
    expect(res.profile).toBe('boursorama-fr');
    expect(res.transactions).toHaveLength(1);
    expect(res.transactions[0]?.amount).toBe(-3963);
  });

  it('Caisse d’Épargne : le Debit négatif et le Credit « + » donnent des montants signés ; solde de fin ignoré', () => {
    const res = byName('releve-caisse-epargne-ancien.csv');
    expect(res.transactions.some((t) => /solde/i.test(t.label))).toBe(false);
    expect(res.transactions[0]?.date).toBe('2025-09-01');
    expect(byName('releve-caisse-epargne.csv').transactions[0]?.amount).toBe(2150);
  });
});

describe('Revolut', () => {
  it('ne garde que COMPLETED / TERMINÉ : PENDING, REVERTED et DECLINED sont ignorés', () => {
    for (const name of ['releve-revolut.csv', 'releve-revolut-fr.csv']) {
      const f = fixtures.find((x) => x.name === name);
      const raw = new TextDecoder().decode(f?.bytes);
      expect(raw).toMatch(/PENDING|EN ATTENTE/);
      expect(raw).toMatch(/REVERTED|ANNULÉ/);
      expect(raw).toMatch(/DECLINED|REFUSÉ/);
      const res = byName(name);
      expect(res.transactions).toHaveLength(expected.length);
      expect(res.transactions.some((t) => /EN ATTENTE|ANNULE|REFUSE/.test(t.label))).toBe(false);
    }
  });

  it('montant = Amount − Fee', () => {
    const csv =
      'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\n' +
      'TRANSFER,Current,2025-09-05 08:00:00,2025-09-05 09:00:00,Virement,-119.50,0.50,EUR,COMPLETED,10.00\n' +
      'TOPUP,Current,2025-09-06 08:00:00,2025-09-06 09:00:00,Recharge,100.00,0.00,EUR,COMPLETED,110.00\n' +
      'CARD_PAYMENT,Current,2025-09-07 08:00:00,,En attente,-5.00,0.00,EUR,PENDING,\n';
    const res = parseCsvText(csv);
    expect(res.transactions.map((t) => t.amount)).toEqual([-120, 100]);
  });
});

describe('classeurs Excel', () => {
  it('un .xls (nom ou signature OLE) donne l’erreur typée FORMAT_XLS avec la consigne de réenregistrement', async () => {
    const ole = Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
    for (const name of ['export_10_12_2026.xls', 'export.csv']) {
      const err = await importFile(new File([ole], name)).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ImportError);
      expect(err).toMatchObject({ code: 'FORMAT_XLS' });
      expect((err as ImportError).message).toContain('réenregistrez-le en CSV');
    }
  });
});

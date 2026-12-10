import { describe, expect, it } from 'vitest';
// Build « legacy » de pdf.js : fonctionne sous Node.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { baseTransactions } from '../fixtures/generate';
import { generateDebitCreditPdfFixture, generatePdfFixture } from '../fixtures/generatePdf';
import { detectAmountColumns, parsePdfLines, parsePdfWith, reconstructLines, type PdfJsLike } from './pdf';
import { ImportError } from './types';

describe('reconstructLines (fonction pure)', () => {
  it('regroupe par y avec tolérance, trie par x, du haut vers le bas', () => {
    const lines = reconstructLines([
      { str: '-13,49', x: 500, y: 700 },
      { str: '05/09/2025', x: 40, y: 700.5 },
      { str: 'PRLV STREAMFLIX', x: 120, y: 699 },
      { str: 'Titre', x: 40, y: 780 },
      { str: '  ', x: 10, y: 780 },
      { str: '06/09/2025', x: 40, y: 680 },
      { str: 'CAFE', x: 120, y: 680 },
      { str: '-3,50', x: 500, y: 680 },
    ]);
    expect(lines).toEqual(['Titre', '05/09/2025 PRLV STREAMFLIX -13,49', '06/09/2025 CAFE -3,50']);
  });
});

describe('colonnes Débit / Crédit', () => {
  const header = [
    { str: 'Date', x: 40, y: 700 },
    { str: 'Libellé', x: 100, y: 700 },
    { str: 'Débit', x: 370, y: 700, width: 30 },
    { str: 'Crédit', x: 435, y: 700, width: 35 },
    { str: 'Solde', x: 510, y: 700, width: 30 },
  ];
  const row = (y: number, date: string, label: string, col: 'debit' | 'credit', amount: string, solde: string) => [
    { str: date, x: 40, y },
    { str: label, x: 100, y },
    { str: amount, x: col === 'debit' ? 400 - amount.length * 5 : 470 - amount.length * 5, y, width: amount.length * 5 },
    { str: solde, x: 545 - solde.length * 5, y, width: solde.length * 5 },
  ];

  it('detectAmountColumns repère les en-têtes (accents, « Montant débit », « Crédit € »)', () => {
    expect(detectAmountColumns(header)).toEqual({ debitX: 385, creditX: 452.5 });
    const cols = detectAmountColumns([
      { str: 'Montant débit (€)', x: 300, y: 5, width: 80 },
      { str: 'CREDIT EUR', x: 400, y: 5, width: 60 },
    ]);
    expect(cols).toEqual({ debitX: 340, creditX: 430 });
    expect(detectAmountColumns([{ str: 'Débit', x: 300, y: 5 }])).toBeNull();
    expect(detectAmountColumns([{ str: 'Libellé', x: 1, y: 1 }])).toBeNull();
  });

  it('signe les montants selon leur colonne et ignore le solde', () => {
    const lines = reconstructLines([
      ...header,
      ...row(680, '16/12', 'PRLV STREAMFLIX', 'debit', '15,99', '984,01'),
      ...row(664, '18/12', 'VIR SALAIRE', 'credit', '2 150,00', '3 134,01'),
    ]);
    expect(lines.slice(1)).toEqual(['16/12 PRLV STREAMFLIX -15,99', '18/12 VIR SALAIRE 2 150,00']);
  });

  it('fusionne les milliers séparés par pdf.js (« 1 » + « 234,56 »)', () => {
    const lines = reconstructLines([
      ...header,
      { str: '22/12', x: 40, y: 680 },
      { str: 'MEUBLES', x: 100, y: 680 },
      { str: '1', x: 360, y: 680, width: 5 },
      { str: '234,56', x: 366, y: 680, width: 30 },
    ]);
    expect(lines[1]).toBe('22/12 MEUBLES -1 234,56');
  });

  it('réutilise les colonnes fournies pour une page sans en-tête', () => {
    const lines = reconstructLines(row(680, '05/01', 'CAFE', 'debit', '3,50', '10,00'), 3, {
      columns: { debitX: 385, creditX: 452.5 },
    });
    expect(lines).toEqual(['05/01 CAFE -3,50']);
  });

  it('ne change rien sans colonnes (montants déjà signés)', () => {
    expect(reconstructLines([{ str: '05/09 CAFE', x: 40, y: 10 }, { str: '-3,50', x: 300, y: 10 }])).toEqual(['05/09 CAFE -3,50']);
  });
});

describe('passage d’année (dates JJ/MM)', () => {
  it('utilise la période de l’en-tête décembre → janvier', () => {
    const txs = parsePdfLines([
      'Relevé du 15/12/2025 au 14/01/2026',
      '16/12 PRLV STREAMFLIX -15,99',
      '31/12 PRLV BOXINTERNET -29,99',
      '02/01 VIR AMI 45,50',
    ]);
    expect(txs.map((t) => t.date)).toEqual(['2025-12-16', '2025-12-31', '2026-01-02']);
  });
  it('sans en-tête : détecte le passage décembre → janvier dans l’ordre des lignes', () => {
    const txs = parsePdfLines(['20/12/2025 ACHAT -1,00', '28/12 PRLV A -5,00', '03/01 PRLV B -6,00', '25/01 PRLV C -7,00']);
    expect(txs.map((t) => t.date)).toEqual(['2025-12-20', '2025-12-28', '2026-01-03', '2026-01-25']);
  });
  it('sans en-tête : relevé du plus récent au plus ancien (janvier puis décembre)', () => {
    const txs = parsePdfLines(['10/01/2026 ACHAT -1,00', '02/01 PRLV B -6,00', '30/12 PRLV A -5,00', '16/12 PRLV Z -2,00']);
    expect(txs.map((t) => t.date)).toEqual(['2026-01-10', '2026-01-02', '2025-12-30', '2025-12-16']);
  });
  it('defaultYear impose l’année de départ', () => {
    const txs = parsePdfLines(['28/12 A -5,00', '03/01 B -6,00'], { defaultYear: 2024 });
    expect(txs.map((t) => t.date)).toEqual(['2024-12-28', '2025-01-03']);
  });
  it('ne décale pas l’année pour des mois proches', () => {
    const txs = parsePdfLines(['05/03/2025 A -1,00', '20/03 B -2,00', '02/04 C -3,00']);
    expect(txs.map((t) => t.date)).toEqual(['2025-03-05', '2025-03-20', '2025-04-02']);
  });
});

describe('montants avec espace de milliers', () => {
  it('lit « 1 234,56 », espaces insécables et fines, et « 12 345,00 € »', () => {
    const txs = parsePdfLines([
      '05/09/2025 ACHAT MEUBLE -1 234,56',
      '06/09/2025 VIR SALAIRE 2 150,00',
      '07/09/2025 VIR GROS 12 345,00 €',
      '08/09/2025 FACTURE 2025 150,00',
    ]);
    expect(txs.map((t) => t.amount)).toEqual([-1234.56, 2150, 12345, 150]);
  });
});

describe('fixture PDF à colonnes Débit / Crédit', () => {
  const lib = pdfjs as unknown as PdfJsLike;
  it('parse signes, années et milliers, sans lire la colonne Solde', async () => {
    const pdf = await generateDebitCreditPdfFixture();
    const res = await parsePdfWith(lib, pdf.bytes);
    expect(res.transactions.map((t) => [t.date, t.amount])).toEqual([
      ['2025-12-16', -15.99],
      ['2025-12-18', 2150],
      ['2025-12-22', -1234.56],
      ['2025-12-31', -29.99],
      ['2026-01-02', 45.5],
      ['2026-01-05', -15.99],
      ['2026-01-12', -10.99],
    ]);
  });
  it('le fichier commité fixtures/releve-fictif-debit-credit.pdf est lisible', async () => {
    const { readFileSync } = await import('node:fs');
    const bytes = new Uint8Array(readFileSync(new URL('../../../fixtures/releve-fictif-debit-credit.pdf', import.meta.url)));
    const res = await parsePdfWith(lib, bytes);
    expect(res.transactions).toHaveLength(7);
    expect(res.transactions.filter((t) => t.amount > 0)).toHaveLength(2);
  });
});

describe('parsePdfLines', () => {
  it('lit JJ/MM/AAAA et JJ/MM avec année déduite', () => {
    const txs = parsePdfLines([
      'Relevé du 01/09/2025 au 30/09/2025',
      '05/09/2025 PRLV SEPA STREAMFLIX -13,49',
      '06/09 PAIEMENT CB CAFE -3,50 €',
      '07/09 VIR SALAIRE 2 150,00',
      'ligne de bruit sans montant',
    ]);
    expect(txs.map((t) => [t.date, t.amount])).toEqual([
      ['2025-09-05', -13.49],
      ['2025-09-06', -3.5],
      ['2025-09-07', 2150],
    ]);
  });
  it('masque les données sensibles', () => {
    const [t] = parsePdfLines(['05/09/2025 VIR FR7630004000031234567890143 -10,00']);
    expect(t?.label).toBe('VIR FR76 •••• •••• 0143');
  });
});

describe('PDF fixture réel avec pdfjs-dist (Node, build legacy)', () => {
  const lib = pdfjs as unknown as PdfJsLike;
  it('extrait les mêmes transactions que le CSV', async () => {
    const pdf = await generatePdfFixture();
    const res = await parsePdfWith(lib, pdf.bytes);
    const expected = baseTransactions();
    expect(res.transactions).toHaveLength(expected.length);
    const k = (t: { date: string; amount: number }) => `${t.date}|${t.amount.toFixed(2)}`;
    expect(res.transactions.map(k).sort()).toEqual(expected.map(k).sort());
  });
  it('signale un PDF sans texte comme scanné', async () => {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.create();
    doc.addPage();
    await expect(parsePdfWith(lib, await doc.save())).rejects.toMatchObject({
      code: 'PDF_SCANNE',
    });
  });
  it('signale un PDF corrompu', async () => {
    const err = await parsePdfWith(lib, new TextEncoder().encode('pas un pdf')).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ImportError);
  });
});

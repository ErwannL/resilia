import { describe, expect, it } from 'vitest';
// Build « legacy » de pdf.js : fonctionne sous Node.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { baseTransactions, generatePdfFixture } from '../fixtures/generate';
import { parsePdfLines, parsePdfWith, reconstructLines, type PdfJsLike } from './pdf';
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

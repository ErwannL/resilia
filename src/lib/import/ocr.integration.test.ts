/**
 * Intégration : lance réellement tesseract.js sous Node (worker_threads + cœur WASM de node_modules + données « fra »
 * locales) sur les fixtures FICTIVES. Aucun accès réseau : langPath pointe vers le paquet @tesseract.js-data/fra.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ocrPhotoTransactions } from '../fixtures/ocrStatement';
import { createOcrEngine, ocrResult } from './ocr';
import { parsePdfWith, type PdfJsLike } from './pdf';
import { ImportError } from './types';

const root = join(import.meta.dirname, '..', '..', '..');
const langPath = join(root, 'node_modules', '@tesseract.js-data', 'fra', '4.0.0_best_int');

describe('OCR tesseract.js réel (Node)', () => {
  it('lit la photo fictive et retrouve toutes les transactions', async () => {
    const engine = await createOcrEngine({ langPath, noCache: true });
    try {
      const png = readFileSync(join(root, 'fixtures', 'releve-fictif-photo.png'));
      const words = await engine.recognize(png);
      expect(words.length).toBeGreaterThan(40);
      const res = ocrResult([words], 'image-ocr');
      const expected = ocrPhotoTransactions();
      expect(res.profileName).toBe('Image (OCR)');
      expect(res.transactions.length).toBe(expected.length);
      for (const e of expected) {
        expect(res.transactions.some((t) => t.date === e.date && t.amount === e.amount && t.label === e.label)).toBe(true);
      }
    } finally {
      await engine.terminate();
    }
  }, 120_000);

  it('le PDF scanné fictif ne contient aucun texte extractible', async () => {
    const bytes = new Uint8Array(readFileSync(join(root, 'fixtures', 'releve-fictif-scanne.pdf')));
    await expect(parsePdfWith(pdfjs as unknown as PdfJsLike, bytes)).rejects.toMatchObject({ code: 'PDF_SCANNE' });
  });

  it('une image sans texte lève une erreur typée avec conseils', () => {
    const err = (() => {
      try {
        ocrResult([[]], 'image-ocr');
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(ImportError);
    expect(err).toMatchObject({ code: 'OCR_AUCUNE_TRANSACTION' });
    expect((err as ImportError).message).toMatch(/résolution/);
    expect((err as ImportError).message).toMatch(/CSV/);
  });
});

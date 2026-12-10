import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { loadTestFonts } from '../pdf/testFonts';
import { buildLetter, DISCLAIMER } from './letter';
import { buildLetterPdf } from './pdf';

const fonts = loadTestFonts();
const NOW = new Date('2026-03-04T10:00:00Z');

async function extractText(bytes: Uint8Array): Promise<string> {
  const pdf = await pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
  let out = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const content = await (await pdf.getPage(p)).getTextContent();
    out += content.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n';
  }
  return out;
}

const input = {
  merchant: 'StreamFlix',
  fullName: 'Camille Test',
  address: '1 rue Fictive\n75000 Paris',
  effectiveDate: '2027-01-31',
  contractType: 'gym' as const,
  today: '2026-12-10',
};

describe('buildLetterPdf', () => {
  it('PDF A4 valide contenant nom, marchand, « Base légale » et l’avertissement', async () => {
    const bytes = await buildLetterPdf(buildLetter(input), { now: NOW, fonts });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect([Math.round(width), Math.round(height)]).toEqual([595, 842]);
    const text = await extractText(bytes);
    expect(text).toContain('Camille Test');
    expect(text).toContain('StreamFlix');
    expect(text).toContain('Base légale');
    expect(text).toContain('À vérifier');
    expect(text).toContain('salutations distinguées');
    expect(text).toContain(DISCLAIMER);
    expect(text).not.toContain('?');
  });

  it('Unicode : accents, apostrophes typographiques, €, flèche et japonais sans « ? »', async () => {
    const letter = buildLetter({ ...input, reason: 'Coût 15,99 € → trop cher • été 日本', fullName: 'Zoé Œuvre' });
    const text = await extractText(await buildLetterPdf(letter, { now: NOW, fonts }));
    expect(text).toContain('Zoé Œuvre');
    expect(text).toContain('15,99 €');
    expect(text).toContain('->');
    expect(text).toContain('[…]');
    expect(text).not.toContain('?');
  });

  it('retour à la ligne et pagination : rien n’est perdu, aucune ligne ne déborde', async () => {
    const long = Array.from({ length: 600 }, (_, i) => `mot${i}`).join(' ');
    const letter = buildLetter({ ...input, reason: `${long}\n${'Z'.repeat(150)}` });
    const bytes = await buildLetterPdf(letter, { now: NOW, fonts });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    const text = (await extractText(bytes)).replace(/\s+/g, '');
    expect(text).toContain('mot599');
    expect(text).toContain('Z'.repeat(150));
    const pdf = await pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
    for (let p = 1; p <= pdf.numPages; p++) {
      const content = await (await pdf.getPage(p)).getTextContent();
      for (const it of content.items) {
        if ('transform' in it) expect(it.transform[4]! + it.width).toBeLessThanOrEqual(595.28 - 60);
      }
    }
  });
});

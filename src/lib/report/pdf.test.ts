import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { DashboardRow } from '../dashboard';
import { buildReportPdf, sanitizeForPdf, type ReportData } from './pdf';

const row = (i: number, over: Partial<DashboardRow> = {}): DashboardRow => ({
  id: `s${i}`, merchant: `Marchand ${i}`, period: 'monthly', monthlyCost: 10, yearlyCost: 120, barPercent: 50,
  confidence: 90, lastAmount: 10, nextDate: '2026-02-01', alerts: [], ...over,
});
const data = (rows: DashboardRow[]): ReportData => ({
  rows,
  totals: { monthly: 1234.5, yearly: 14814 },
  savings: { duplicates: 10, priceIncreases: 20, cancelled: 30, total: 60 },
});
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

describe('sanitizeForPdf', () => {
  it('remplace espaces insécables, puces et flèches', () => {
    expect(sanitizeForPdf('1 234,50 €')).toBe('1 234,50 €');
    expect(sanitizeForPdf('• a → b')).toBe('- a -> b');
    expect(sanitizeForPdf('l’été – « ok »')).toBe('l’été - « ok »');
  });
  it('remplace les caractères non encodables et ignore les contrôles', () => {
    expect(sanitizeForPdf('日本\nx​')).toBe('?? x');
  });
  it('garde les accents français et l’œ', () => {
    expect(sanitizeForPdf('Œuvre cœur Éàç')).toBe('Œuvre cœur Éàç');
  });
});

describe('buildReportPdf', () => {
  it('produit un PDF valide d’une page avec les totaux', async () => {
    const bytes = await buildReportPdf(data([row(1, { alerts: ['Hausse de prix'] }), row(2)]), NOW);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const text = await extractText(bytes);
    expect(text).toContain('Généré localement, aucune donnée envoyée');
    expect(text).toContain('Marchand 1');
    expect(text).toContain('Hausse de prix');
    expect(text).toContain('4 mars 2026');
    expect(text).toMatch(/1 234,50 €/);
  });
  it('pagine quand il y a beaucoup d’abonnements', async () => {
    const rows = Array.from({ length: 120 }, (_, i) => row(i + 1));
    const bytes = await buildReportPdf(data(rows), NOW);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(3);
    expect(await extractText(bytes)).toContain('Marchand 120');
  });
  it('gère zéro abonnement et un libellé exotique', async () => {
    const bytes = await buildReportPdf(data([]), NOW);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    await expect(buildReportPdf(data([row(1, { merchant: '• Café → 日本 '.repeat(10) })]), NOW)).resolves.toBeInstanceOf(Uint8Array);
  });
});

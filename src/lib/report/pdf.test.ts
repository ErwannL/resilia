import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { DashboardRow } from '../dashboard';
import { buildReportPdf, type ReportData } from './pdf';
import { loadTestFonts } from '../pdf/testFonts';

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
const fonts = loadTestFonts();
const build = (d: ReportData) => buildReportPdf(d, NOW, { fonts });

async function extractText(bytes: Uint8Array): Promise<string> {
  const pdf = await pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
  let out = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const content = await (await pdf.getPage(p)).getTextContent();
    out += content.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n';
  }
  return out;
}

describe('buildReportPdf', () => {
  it('produit un PDF valide d’une page avec les totaux', async () => {
    const bytes = await build(data([row(1, { alerts: ['Hausse de prix'] }), row(2)]));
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
    const bytes = await build(data(rows));
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(3);
    expect(await extractText(bytes)).toContain('Marchand 120');
  });
  it('gère zéro abonnement et un libellé exotique', async () => {
    const bytes = await build(data([]));
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    const exotic = await build(data([row(1, { merchant: '• Café → 日本 1\u202F234 €' })]));
    const text = await extractText(exotic);
    expect(text).not.toContain('?');
    expect(text).toContain('Café');
    expect(text).toContain('€');
    expect(text).toContain('-> […]');
    expect(text).toContain('•');
  });
  it('libellé de 200 caractères : ni troncature ni points de suspension, ligne à hauteur variable', async () => {
    const label = Array.from({ length: 20 }, (_, i) => `Libelle${String(i).padStart(2, '0')}x`).join(' ');
    expect(label.length).toBeGreaterThanOrEqual(190);
    const bytes = await build(data([row(1, { merchant: label, alerts: ['Hausse de prix', 'Doublon probable'] }), row(2)]));
    const text = (await extractText(bytes)).replace(/\s+/g, '');
    expect(text).toContain(label.replace(/\s+/g, ''));
    expect(text).not.toContain('...');
    expect(text).toContain('Marchand2');
  });
  it('un mot de 200 caractères sans espace est coupé, pas tronqué', async () => {
    const word = 'A'.repeat(200);
    const text = (await extractText(await build(data([row(1, { merchant: word })])))).replace(/\s+/g, '');
    expect(text).toContain(word);
  });
});

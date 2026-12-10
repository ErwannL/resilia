/**
 * Relevés PDF FICTIFS (pdf-lib). Séparé de generate.ts pour que le bouton « relevé fictif » de l'UI
 * n'embarque pas pdf-lib dans son chunk.
 */
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { baseTransactions, DEFAULT_SEED, FICTIVE_BANNER, formatFrAmount, toFr, type FixtureFile } from './generate';

/** PDF texte (non scanné) : mêmes transactions que les CSV, dates JJ/MM/AAAA, montants signés. */
export async function generatePdfFixture(seed = DEFAULT_SEED): Promise<FixtureFile> {
  const txs = baseTransactions(seed);
  const doc = await PDFDocument.create();
  doc.setCreationDate(new Date('2026-01-01T00:00:00Z'));
  doc.setModificationDate(new Date('2026-01-01T00:00:00Z'));
  doc.setProducer('RESILIA fixtures');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const perPage = 40;
  for (let start = 0; start < txs.length; start += perPage) {
    const page = doc.addPage([595, 842]);
    let y = 800;
    page.drawText(FICTIVE_BANNER, { x: 40, y, size: 11, font });
    y -= 20;
    page.drawText('Releve du 01/09/2025 au 30/09/2026', { x: 40, y, size: 10, font });
    y -= 24;
    for (const t of txs.slice(start, start + perPage)) {
      page.drawText(toFr(t.date), { x: 40, y, size: 9, font });
      page.drawText(t.label, { x: 120, y, size: 9, font });
      const amt = formatFrAmount(t.amount);
      page.drawText(amt, { x: 540 - font.widthOfTextAtSize(amt, 9), y, size: 9, font });
      y -= 16;
    }
  }
  return { name: 'releve-fictif.pdf', bytes: await doc.save() };
}

/** Lignes du relevé fictif à colonnes Débit / Crédit séparées (décembre 2025 → janvier 2026, dates JJ/MM sans année). */
export const DEBIT_CREDIT_ROWS: Array<{ date: string; label: string; debit?: number; credit?: number }> = [
  { date: '16/12', label: 'PRLV SEPA STREAMFLIX', debit: 15.99 },
  { date: '18/12', label: 'VIR SEPA SALAIRE ACME FICTIVE', credit: 2150 },
  { date: '22/12', label: 'PAIEMENT CB MEUBLES DU NORD', debit: 1234.56 },
  { date: '31/12', label: 'PRLV SEPA BOXINTERNET', debit: 29.99 },
  { date: '02/01', label: 'VIR SEPA REMBOURSEMENT AMI', credit: 45.5 },
  { date: '05/01', label: 'PRLV SEPA STREAMFLIX', debit: 15.99 },
  { date: '12/01', label: 'PAIEMENT CB MUSICBOX PREMIUM', debit: 10.99 },
];

/** PDF texte fictif avec colonnes Débit / Crédit / Solde séparées, sans signe sur les montants. */
export async function generateDebitCreditPdfFixture(): Promise<FixtureFile> {
  const doc = await PDFDocument.create();
  doc.setCreationDate(new Date('2026-01-01T00:00:00Z'));
  doc.setModificationDate(new Date('2026-01-01T00:00:00Z'));
  doc.setProducer('RESILIA fixtures');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  const size = 9;
  const right = (text: string, edge: number, y: number): void => {
    page.drawText(text, { x: edge - font.widthOfTextAtSize(text, size), y, size, font });
  };
  let y = 800;
  page.drawText(FICTIVE_BANNER, { x: 40, y, size: 11, font });
  y -= 20;
  page.drawText('Releve de compte du 15/12/2025 au 14/01/2026', { x: 40, y, size: 10, font });
  y -= 24;
  page.drawText('Date', { x: 40, y, size, font });
  page.drawText('Libellé', { x: 100, y, size, font });
  right('Débit', 400, y);
  right('Crédit', 470, y);
  right('Solde', 545, y);
  y -= 16;
  let balance = 1000;
  for (const r of DEBIT_CREDIT_ROWS) {
    balance += (r.credit ?? 0) - (r.debit ?? 0);
    page.drawText(r.date, { x: 40, y, size, font });
    page.drawText(r.label, { x: 100, y, size, font });
    if (r.debit !== undefined) right(formatFrAmount(r.debit), 400, y);
    if (r.credit !== undefined) right(formatFrAmount(r.credit), 470, y);
    right(formatFrAmount(balance), 545, y);
    y -= 16;
  }
  return { name: 'releve-fictif-debit-credit.pdf', bytes: await doc.save() };
}

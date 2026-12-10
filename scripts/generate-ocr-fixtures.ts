/**
 * Génère les fixtures OCR FICTIVES : un PDF scanné (pages = images, aucun texte extractible) et une photo PNG.
 * Le relevé est rendu en HTML par Chromium (Playwright), puis encapsulé avec pdf-lib.
 * PW_CHROMIUM_PATH (optionnel) : Chromium préinstallé, comme pour les tests e2e.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { ocrPhotoTransactions, ocrStatementTransactions, statementPageHtml } from '../src/lib/fixtures/ocrStatement';

const dir = join(import.meta.dirname, '..', 'fixtures');
mkdirSync(dir, { recursive: true });

const executablePath = process.env.PW_CHROMIUM_PATH;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1190, height: 1684 }, deviceScaleFactor: 1 });

  // PDF scanné : 2 pages A4 (595 × 842 pt), chacune une image plein cadre.
  const txs = ocrStatementTransactions();
  const perPage = 21;
  const doc = await PDFDocument.create();
  doc.setCreationDate(new Date('2026-12-01T00:00:00Z'));
  doc.setModificationDate(new Date('2026-12-01T00:00:00Z'));
  doc.setProducer('RESILIA fixtures (scan fictif)');
  const pageCount = Math.ceil(txs.length / perPage);
  for (let i = 0; i < pageCount; i++) {
    await page.setContent(statementPageHtml(txs.slice(i * perPage, (i + 1) * perPage), `Page ${i + 1}/${pageCount}`));
    const png = await page.screenshot({ type: 'png' });
    const img = await doc.embedPng(png);
    doc.addPage([595, 842]).drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
  }
  const pdf = await doc.save();
  writeFileSync(join(dir, 'releve-fictif-scanne.pdf'), pdf);
  console.log(`écrit fixtures/releve-fictif-scanne.pdf (${pdf.length} octets, ${pageCount} pages)`);

  // Photo : une page plus étroite, type capture d'écran de smartphone.
  const size = { width: 900, height: 1180 };
  await page.setViewportSize(size);
  await page.setContent(statementPageHtml(ocrPhotoTransactions(), 'Photo du relevé', size));
  const photo = await page.screenshot({ type: 'png' });
  writeFileSync(join(dir, 'releve-fictif-photo.png'), photo);
  console.log(`écrit fixtures/releve-fictif-photo.png (${photo.length} octets)`);
} finally {
  await browser.close();
}

import type { PDFFont, PDFPage } from 'pdf-lib';
import { PERIOD_LABELS } from '../detect';
import { formatEuro, type DashboardRow, type Savings, type Totals } from '../dashboard';
import { embedPdfFonts, wrapText, type PdfFontBytes } from '../pdf';

export interface ReportData {
  /** Lignes déjà masquées (maskSensitive) par buildRows. */
  rows: DashboardRow[];
  totals: Totals;
  savings: Savings;
}

export interface ReportOptions {
  /** Polices injectées (tests). Par défaut : Inter servi par l'application. */
  fonts?: PdfFontBytes;
}

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 40;
const COLUMNS = [
  { title: 'Marchand', width: 138, align: 'left' },
  { title: 'Périodicité', width: 68, align: 'left' },
  { title: 'Montant', width: 62, align: 'right' },
  { title: 'Coût annuel', width: 72, align: 'right' },
  { title: 'Confiance', width: 52, align: 'right' },
  { title: 'Alertes', width: 123, align: 'left' },
] as const;
const FONT_SIZE = 8.5;
const LINE_HEIGHT = 11;
const CELL_PAD_X = 4;
const ROW_ASCENT = 11;
const ROW_DESCENT = 4;
const FOOTER_SPACE = 40;

function frDate(d: Date): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}

/** Construit le bilan PDF (A4, police Inter embarquée). Aucune écriture, aucun réseau hors même origine. */
export async function buildReportPdf(data: ReportData, now: Date, options: ReportOptions = {}): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('Bilan RÉSILIA des abonnements');
  doc.setCreator('RÉSILIA');
  doc.setProducer('RÉSILIA');
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  const { regular: font, bold, clean } = await embedPdfFonts(doc, options.fonts);
  const ink = rgb(0.1, 0.1, 0.12);
  const muted = rgb(0.38, 0.38, 0.42);
  const tableWidth = COLUMNS.reduce((s, c) => s + c.width, 0);

  let page: PDFPage = doc.addPage(A4);
  let y = A4[1] - MARGIN;

  const text = (t: string, x: number, yy: number, size: number, f: PDFFont = font, color = ink) =>
    page.drawText(clean(t), { x, y: yy, size, font: f, color });

  /** Paragraphe à retour automatique ; renvoie la nouvelle ordonnée. */
  const paragraph = (t: string, x: number, size: number, f: PDFFont, color = muted): void => {
    for (const line of wrapText(f, clean(t), size, A4[0] - MARGIN - x)) {
      text(line, x, y, size, f, color);
      y -= size * 1.4;
    }
  };

  text('Bilan de vos abonnements', MARGIN, y - 18, 20, bold);
  y -= 40;
  text(`Édité le ${frDate(now)}`, MARGIN, y, 10, font, muted);
  y -= 14;
  text('Généré localement, aucune donnée envoyée.', MARGIN, y, 10, font, muted);
  y -= 28;

  const summary: [string, string][] = [
    ['Coût mensuel', formatEuro(data.totals.monthly)],
    ['Coût annuel', formatEuro(data.totals.yearly)],
    ['Économies possibles par an', formatEuro(data.savings.total)],
  ];
  for (const [label, value] of summary) {
    text(label, MARGIN, y, 11);
    text(value, MARGIN + 220, y, 11, bold);
    y -= 16;
  }
  paragraph(
    `Détail : doublons ${formatEuro(data.savings.duplicates)}, hausses de prix ${formatEuro(data.savings.priceIncreases)}, abonnements à résilier ${formatEuro(data.savings.cancelled)}.`,
    MARGIN, 8.5, font,
  );
  y -= 20;

  /** Dessine une ligne de tableau dont chaque cellule est déjà découpée en lignes ; hauteur variable. `y` = ligne de base de la 1re ligne. */
  const drawRow = (cells: string[][], f: PDFFont, shade: boolean): void => {
    const lineCount = Math.max(1, ...cells.map((c) => c.length));
    const top = y + ROW_ASCENT;
    const bottom = y - (lineCount - 1) * LINE_HEIGHT - ROW_DESCENT;
    if (shade) page.drawRectangle({ x: MARGIN, y: bottom, width: tableWidth, height: top - bottom, color: rgb(0.92, 0.93, 0.95) });
    let x = MARGIN;
    COLUMNS.forEach((c, i) => {
      (cells[i] ?? []).forEach((line, k) => {
        const w = f.widthOfTextAtSize(line, FONT_SIZE);
        page.drawText(line, {
          x: c.align === 'right' ? x + c.width - CELL_PAD_X - w : x + CELL_PAD_X,
          y: y - k * LINE_HEIGHT, size: FONT_SIZE, font: f, color: ink,
        });
      });
      x += c.width;
    });
    if (!shade) {
      page.drawLine({ start: { x: MARGIN, y: bottom }, end: { x: MARGIN + tableWidth, y: bottom }, thickness: 0.4, color: rgb(0.85, 0.85, 0.88) });
    }
    y = bottom - ROW_ASCENT;
  };

  const wrapCells = (values: string[], f: PDFFont): string[][] =>
    COLUMNS.map((c, i) => wrapText(f, clean(values[i] ?? ''), FONT_SIZE, c.width - CELL_PAD_X * 2));

  const header = () => drawRow(wrapCells(COLUMNS.map((c) => c.title), bold), bold, true);

  text('Abonnements détectés', MARGIN, y, 12, bold);
  y -= 20;
  if (data.rows.length === 0) {
    text('Aucun abonnement détecté dans ce relevé.', MARGIN, y, 10);
  } else {
    header();
    for (const r of data.rows) {
      const cells = wrapCells(
        [
          r.merchant,
          PERIOD_LABELS[r.period],
          formatEuro(r.lastAmount),
          formatEuro(r.yearlyCost),
          `${Math.round(r.confidence)} %`,
          r.alerts.length ? r.alerts.join(', ') : '-',
        ],
        font,
      );
      const lineCount = Math.max(...cells.map((c) => c.length));
      if (y - (lineCount - 1) * LINE_HEIGHT - ROW_DESCENT < MARGIN + FOOTER_SPACE / 2) {
        page = doc.addPage(A4);
        y = A4[1] - MARGIN;
        header();
      }
      drawRow(cells, font, false);
    }
  }

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(clean(`RÉSILIA - bilan indicatif, généré localement - page ${i + 1}/${pages.length}`), {
      x: MARGIN, y: 22, size: 7.5, font, color: muted,
    });
  });
  return doc.save();
}

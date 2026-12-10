import type { PDFFont, PDFPage } from 'pdf-lib';
import { PERIOD_LABELS } from '../detect';
import { formatEuro, type DashboardRow, type Savings, type Totals } from '../dashboard';

export interface ReportData {
  /** Lignes déjà masquées (maskSensitive) par buildRows. */
  rows: DashboardRow[];
  totals: Totals;
  savings: Savings;
}

/** Caractères hors ASCII/Latin-1 présents dans WinAnsi (police standard PDF). */
const WINANSI_EXTRA = new Set('€‚ƒ„†‡ˆ‰Š‹ŒŽ“”™š›œžŸ‘’');

const REPLACEMENTS: Record<string, string> = {
  '•': '-', '·': '-', '→': '->', '←': '<-', '–': '-', '—': '-', '−': '-', '…': '...',
};

const SPACE_LIKE = /\s/u; // couvre U+00A0, U+202F, U+2000 à U+200A, U+205F, U+3000

/**
 * Rend un texte encodable avec les polices standard de pdf-lib (WinAnsi) :
 * espaces insécables (U+00A0, U+202F...) en espace, puces et flèches remplacées,
 * retours à la ligne aplatis, tout autre caractère non encodable devient « ? ».
 */
export function sanitizeForPdf(text: string): string {
  let out = '';
  for (const ch of text.normalize('NFC')) {
    if (SPACE_LIKE.test(ch)) {
      out += ' ';
      continue;
    }
    const rep = REPLACEMENTS[ch];
    if (rep !== undefined) {
      out += rep;
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa1 && code <= 0xff && code !== 0xad) || WINANSI_EXTRA.has(ch)) {
      out += ch;
    } else if (code === 0xad || code < 0x20 || (code >= 0x7f && code < 0xa0) || (code >= 0x200b && code <= 0x200f)) {
      // contrôles et caractères de largeur nulle : ignorés
    } else {
      out += '?';
    }
  }
  return out.replace(/ {2,}/g, ' ').trim();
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
const ROW_HEIGHT = 16;
const FONT_SIZE = 8.5;

function fit(font: PDFFont, text: string, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > maxWidth) t = t.slice(0, -1);
  return `${t}...`;
}

function frDate(d: Date): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}

/** Construit le bilan PDF (A4, polices standard). Fonction pure : aucune écriture, aucun réseau. */
export async function buildReportPdf(data: ReportData, now: Date): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('Bilan RÉSILIA des abonnements');
  doc.setCreator('RÉSILIA');
  doc.setProducer('RÉSILIA');
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.1, 0.12);
  const muted = rgb(0.38, 0.38, 0.42);
  const tableWidth = COLUMNS.reduce((s, c) => s + c.width, 0);

  let page: PDFPage = doc.addPage(A4);
  let y = A4[1] - MARGIN;

  const text = (t: string, x: number, yy: number, size: number, f: PDFFont = font, color = ink) =>
    page.drawText(sanitizeForPdf(t), { x, y: yy, size, font: f, color });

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
  text(
    `Détail : doublons ${formatEuro(data.savings.duplicates)}, hausses de prix ${formatEuro(data.savings.priceIncreases)}, abonnements à résilier ${formatEuro(data.savings.cancelled)}.`,
    MARGIN, y, 8.5, font, muted,
  );
  y -= 28;

  const cell = (t: string, i: number, x: number, f: PDFFont) => {
    const c = COLUMNS[i];
    if (!c) return;
    const s = fit(f, sanitizeForPdf(t), FONT_SIZE, c.width - 8);
    const w = f.widthOfTextAtSize(s, FONT_SIZE);
    page.drawText(s, { x: c.align === 'right' ? x + c.width - 4 - w : x + 4, y, size: FONT_SIZE, font: f, color: ink });
  };

  const header = () => {
    page.drawRectangle({ x: MARGIN, y: y - 5, width: tableWidth, height: ROW_HEIGHT, color: rgb(0.92, 0.93, 0.95) });
    let x = MARGIN;
    COLUMNS.forEach((c, i) => {
      cell(c.title, i, x, bold);
      x += c.width;
    });
    y -= ROW_HEIGHT;
  };

  text('Abonnements détectés', MARGIN, y, 12, bold);
  y -= 20;
  if (data.rows.length === 0) {
    text('Aucun abonnement détecté dans ce relevé.', MARGIN, y, 10);
  } else {
    header();
    for (const r of data.rows) {
      if (y < MARGIN + ROW_HEIGHT) {
        page = doc.addPage(A4);
        y = A4[1] - MARGIN;
        header();
      }
      const cells = [
        r.merchant,
        PERIOD_LABELS[r.period],
        formatEuro(r.lastAmount),
        formatEuro(r.yearlyCost),
        `${Math.round(r.confidence)} %`,
        r.alerts.length ? r.alerts.join(', ') : '-',
      ];
      let x = MARGIN;
      COLUMNS.forEach((c, i) => {
        cell(cells[i] ?? '', i, x, font);
        x += c.width;
      });
      page.drawLine({
        start: { x: MARGIN, y: y - 5 },
        end: { x: MARGIN + tableWidth, y: y - 5 },
        thickness: 0.4,
        color: rgb(0.85, 0.85, 0.88),
      });
      y -= ROW_HEIGHT;
    }
  }

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(sanitizeForPdf(`RÉSILIA - bilan indicatif, généré localement - page ${i + 1}/${pages.length}`), {
      x: MARGIN, y: 22, size: 7.5, font, color: muted,
    });
  });
  return doc.save();
}

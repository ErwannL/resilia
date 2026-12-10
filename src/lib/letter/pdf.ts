import { embedPdfFonts, wrapText, type PdfFontBytes } from '../pdf';
import { DISCLAIMER } from './letter';

export interface LetterPdfOptions {
  /** Date de création du fichier (injectable pour les tests). */
  now?: Date;
  /** Objet du document (métadonnée), ex. « Résiliation – Marchand ». */
  title?: string;
  /** Polices injectées (tests). Par défaut : Inter servi par l'application. */
  fonts?: PdfFontBytes;
}

const A4: [number, number] = [595.28, 841.89];
const MARGIN_X = 64;
const MARGIN_TOP = 72;
const MARGIN_BOTTOM = 72;
const SIZE = 11;
const LINE = 16;

/** Met la lettre en page sur A4 (marges, retour à la ligne, pagination). Aucun réseau hors même origine. */
export async function buildLetterPdf(letter: string, options: LetterPdfOptions = {}): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const now = options.now ?? new Date();
  const doc = await PDFDocument.create();
  doc.setTitle(options.title ?? 'Lettre de résiliation');
  doc.setCreator('RÉSILIA');
  doc.setProducer('RÉSILIA');
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  const { regular: font, clean } = await embedPdfFonts(doc, options.fonts);
  const ink = rgb(0.1, 0.1, 0.12);
  const muted = rgb(0.4, 0.4, 0.44);

  const width = A4[0] - MARGIN_X * 2;
  const lines = wrapText(font, clean(letter), SIZE, width);
  let page = doc.addPage(A4);
  let y = A4[1] - MARGIN_TOP;
  for (const line of lines) {
    if (y < MARGIN_BOTTOM) {
      page = doc.addPage(A4);
      y = A4[1] - MARGIN_TOP;
    }
    if (line) page.drawText(line, { x: MARGIN_X, y, size: SIZE, font, color: ink });
    y -= LINE;
  }
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(clean(`${DISCLAIMER} - page ${i + 1}/${pages.length}`), { x: MARGIN_X, y: 36, size: 8, font, color: muted });
  });
  return doc.save();
}

import type { PDFDocument, PDFFont } from 'pdf-lib';
import { sanitizeText } from './text';
// Inter (SIL OFL), fichiers statiques .woff du paquet @fontsource/inter, servis depuis notre propre origine
// (connect-src 'self') : aucune requête vers un tiers.
import regularUrl from '@fontsource/inter/files/inter-latin-400-normal.woff?url';
import boldUrl from '@fontsource/inter/files/inter-latin-700-normal.woff?url';

export interface PdfFontBytes {
  regular: ArrayBuffer | Uint8Array;
  bold: ArrayBuffer | Uint8Array;
}

export interface PdfFonts {
  regular: PDFFont;
  bold: PDFFont;
  /** Texte rendu dessinable avec la police (cf. `sanitizeText`). */
  clean: (text: string) => string;
}

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Police introuvable (${res.status})`);
  return res.arrayBuffer();
}

/** Embarque Inter (normal + gras). `bytes` permet d'injecter les polices (tests, hors navigateur). */
export async function embedPdfFonts(doc: PDFDocument, bytes?: PdfFontBytes): Promise<PdfFonts> {
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  doc.registerFontkit(fontkit);
  const [regularBytes, boldBytes] = bytes
    ? [bytes.regular, bytes.bold]
    : await Promise.all([fetchBytes(regularUrl), fetchBytes(boldUrl)]);
  const regular = await doc.embedFont(regularBytes, { subset: true });
  const bold = await doc.embedFont(boldBytes, { subset: true });
  const chars = new Set(regular.getCharacterSet());
  const boldChars = new Set(bold.getCharacterSet());
  return { regular, bold, clean: (t) => sanitizeText(t, (cp) => chars.has(cp) && boldChars.has(cp)) };
}

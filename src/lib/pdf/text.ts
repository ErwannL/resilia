/** Aides de texte pour les PDF : nettoyage selon la police embarquée et retour à la ligne. */

/** Mesure de largeur d'un texte (pdf-lib : `PDFFont.widthOfTextAtSize`). */
export interface TextMeasurer {
  widthOfTextAtSize(text: string, size: number): number;
}

const SPACE_LIKE = /\s/u; // couvre U+00A0, U+202F, U+2000 à U+200A, U+205F, U+3000

/** Équivalents lisibles pour les caractères que la police peut ne pas contenir. */
const REPLACEMENTS: Record<string, string> = {
  '→': '->', '←': '<-', '↔': '<->', '⇒': '=>', '≤': '<=', '≥': '>=', '≠': '!=', '✓': 'OK', '✔': 'OK', '✗': 'X', '✘': 'X',
  '‘': "'", '’': "'", '“': '"', '”': '"', '«': '"', '»': '"', '‑': '-', '‐': '-', '‒': '-', '–': '-', '—': '-', '−': '-',
  '•': '-', '·': '-', '●': '-', '▪': '-', '■': '-', '…': '...', '×': 'x', '™': 'TM', '©': '(c)', '®': '(R)', '№': 'No',
  '€': 'EUR', '£': 'GBP', '¥': 'JPY', 'œ': 'oe', 'Œ': 'OE', 'æ': 'ae', 'Æ': 'AE', 'ß': 'ss', 'ø': 'o', 'Ø': 'O', 'ł': 'l', 'Ł': 'L',
};

/** Marque de remplacement d'une suite de caractères que la police ne sait pas dessiner. */
export const UNSUPPORTED_MARK = '[…]';

function isIgnorable(code: number): boolean {
  return code === 0xad || code < 0x20 || (code >= 0x7f && code < 0xa0) || (code >= 0x200b && code <= 0x200f) || code === 0xfeff;
}

/**
 * Rend un texte dessinable avec la police embarquée. `supports` dit si la police possède le point de code.
 * Les espaces typographiques deviennent des espaces ; un caractère absent de la police est remplacé par un
 * équivalent lisible (lettre sans accent, « -> », « EUR »…) et, à défaut, par « […] » (jamais « ? »).
 * Les retours à la ligne (\n) sont conservés pour que l'appelant gère les paragraphes.
 */
export function sanitizeText(text: string, supports: (codePoint: number) => boolean): string {
  let out = '';
  let lastWasMark = false;
  const push = (s: string) => {
    out += s;
    lastWasMark = false;
  };
  for (const ch of text.normalize('NFC').replace(/\r\n?/g, '\n')) {
    const code = ch.codePointAt(0) ?? 0;
    if (ch === '\n') {
      push(ch);
    } else if (SPACE_LIKE.test(ch)) {
      push(' ');
    } else if (isIgnorable(code)) {
      // contrôles et caractères de largeur nulle : ignorés
    } else if (supports(code)) {
      push(ch);
    } else {
      const rep = REPLACEMENTS[ch];
      const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      const candidate = rep ?? (base !== ch ? base : undefined);
      if (candidate !== undefined && [...candidate].every((c) => supports(c.codePointAt(0) ?? 0))) {
        push(candidate);
      } else if (!lastWasMark) {
        out += UNSUPPORTED_MARK;
        lastWasMark = true;
      }
    }
  }
  return out.replace(/[ \t]{2,}/g, ' ').replace(/ ?\n ?/g, '\n');
}

/** Coupe un mot trop long caractère par caractère pour qu'aucun morceau ne dépasse `maxWidth`. */
function breakWord(font: TextMeasurer, word: string, size: number, maxWidth: number): string[] {
  const parts: string[] = [];
  let cur = '';
  for (const ch of word) {
    if (cur && font.widthOfTextAtSize(cur + ch, size) > maxWidth) {
      parts.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) parts.push(cur);
  return parts;
}

/** Retour à la ligne automatique (aux espaces, puis dans les mots trop longs). Garde les lignes vides. */
export function wrapText(font: TextMeasurer, text: string, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    if (paragraph.trim() === '') {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of paragraph.split(' ').filter(Boolean)) {
      const attempt = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(attempt, size) <= maxWidth) {
        line = attempt;
        continue;
      }
      if (line) out.push(line);
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        line = word;
      } else {
        const pieces = breakWord(font, word, size, maxWidth);
        line = pieces.pop() ?? '';
        out.push(...pieces);
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/** Décode des octets : UTF-8 strict, sinon repli sur windows-1252. Retire le BOM. */
export function decodeBytes(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return text.replace(/^\uFEFF/, '');
}

export type Delimiter = ';' | ',' | '\t';
const DELIMITERS: Delimiter[] = [';', '\t', ','];

/** Tokeniseur CSV : guillemets, guillemets doublés, retours ligne dans les champs. */
export function tokenizeCsv(text: string, delimiter: Delimiter): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
      } else {
        field += c;
      }
      i++;
      continue;
    }
    if (c === '"' && field === '') {
      inQuotes = true;
    } else if (c === delimiter) {
      pushField();
    } else if (c === '\r') {
      if (text[i + 1] === '\n') i++;
      pushRow();
    } else if (c === '\n') {
      pushRow();
    } else {
      field += c;
    }
    i++;
  }
  if (field !== '' || row.length > 0) pushRow();
  return rows;
}

/**
 * Choisit le séparateur donnant le tableau le plus régulier : on retient celui qui maximise
 * (nb de lignes ayant le nombre de colonnes le plus fréquent) × (colonnes - 1).
 */
export function detectDelimiter(text: string): Delimiter {
  let best: Delimiter = ';';
  let bestScore = 0;
  for (const d of DELIMITERS) {
    const rows = tokenizeCsv(text, d).filter((r) => r.some((c) => c.trim() !== ''));
    const counts = new Map<number, number>();
    for (const r of rows) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
    for (const [cols, n] of counts) {
      if (cols < 2) continue;
      const score = n * (cols - 1);
      if (score > bestScore) {
        bestScore = score;
        best = d;
      }
    }
  }
  return best;
}

/** Classeur Excel : ancien .xls (OLE2, signature D0 CF 11 E0) ou .xlsx (archive zip « PK »). */
export function isLegacyExcel(b: Uint8Array): boolean {
  const ole = b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
  const zip = b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
  return ole || zip;
}

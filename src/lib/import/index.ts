import { isLegacyExcel } from './csv';
import { parseCsvBytes, xlsError } from './parseCsv';
import { parsePdfBytes } from './pdf';
import { ImportError, type ImportOptions, type ImportResult, type Transaction } from './types';

export * from './types';
export { maskSensitive } from './mask';

/** Taille maximale d'un fichier importé (10 Mo). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Nombre maximal de fichiers importés d'un coup. */
export const MAX_FILES = 20;

function checkSize(file: File): void {
  if (file.size > MAX_FILE_BYTES) {
    throw new ImportError(
      'FICHIER_TROP_GROS',
      `Le fichier « ${file.name} » dépasse 10 Mo : choisissez un relevé plus léger (une période plus courte, par exemple).`,
    );
  }
}

/** Point d'entrée : lit un fichier choisi par l'utilisateur, sans aucun accès réseau. */
export async function importFile(file: File, options: ImportOptions = {}): Promise<ImportResult> {
  checkSize(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) throw new ImportError('FICHIER_VIDE', 'Le fichier est vide.');
  const name = file.name.toLowerCase();
  const isPdf = name.endsWith('.pdf') || file.type === 'application/pdf' || startsWithPdfMagic(bytes);
  if (isPdf) return parsePdfBytes(bytes, options);
  const mime = imageMime(file, bytes);
  if (mime) {
    const { ocrImage } = await import('./ocr');
    return ocrImage(bytes, mime, options);
  }
  if (/\.xlsx?$/.test(name) || isLegacyExcel(bytes)) throw xlsError();
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type.startsWith('text/')) {
    return parseCsvBytes(bytes);
  }
  throw new ImportError('FORMAT_NON_SUPPORTE', 'Format non pris en charge : choisissez un fichier .csv, .pdf ou une image (.jpg, .png, .webp).');
}

const normalizeLabel = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

const txKey = (t: Transaction): string => `${t.date}|${t.amount.toFixed(2)}|${normalizeLabel(t.label)}`;

/**
 * Fusionne plusieurs relevés (mois ou comptes différents) en une seule liste triée par date.
 * Une transaction présente dans deux fichiers (relevés qui se chevauchent) n'est comptée qu'une fois :
 * pour chaque clé (date, montant, libellé normalisé), on garde le plus grand nombre d'occurrences vu dans
 * un même fichier, ce qui conserve les vrais doublons de paiement d'un même relevé.
 */
export function mergeImportResults(results: ImportResult[]): ImportResult {
  const kept = new Map<string, { count: number; txs: Transaction[] }>();
  for (const res of results) {
    const inFile = new Map<string, Transaction[]>();
    for (const t of res.transactions) {
      const k = txKey(t);
      const list = inFile.get(k);
      if (list) list.push(t);
      else inFile.set(k, [t]);
    }
    for (const [k, list] of inFile) {
      const entry = kept.get(k) ?? { count: 0, txs: [] };
      if (list.length > entry.count) {
        entry.txs.push(...list.slice(entry.count));
        entry.count = list.length;
      }
      kept.set(k, entry);
    }
  }
  const all = [...kept.values()].flatMap((e) => e.txs);
  const order = new Map(all.map((t, i) => [t, i] as const));
  all.sort((a, b) => a.date.localeCompare(b.date) || (order.get(a) ?? 0) - (order.get(b) ?? 0));
  const transactions = all.map((t, i) => ({ ...t, id: `tx-${i + 1}` }));

  const first = results[0];
  const sameProfile = first !== undefined && results.every((r) => r.profile === first.profile);
  return sameProfile
    ? { transactions, profile: first.profile, profileName: first.profileName }
    : { transactions, profile: 'multiple', profileName: `Plusieurs relevés (${results.length} fichiers)` };
}

/** Importe plusieurs relevés d'un coup et les fusionne (tri par date, doublons inter-fichiers supprimés). */
export async function importFiles(files: File[], options: ImportOptions = {}): Promise<ImportResult> {
  if (files.length === 0) throw new ImportError('FICHIER_VIDE', 'Aucun fichier sélectionné.');
  if (files.length > MAX_FILES) {
    throw new ImportError('TROP_DE_FICHIERS', `Trop de fichiers : ${MAX_FILES} au maximum à la fois (${files.length} sélectionnés).`);
  }
  for (const f of files) checkSize(f);
  const results: ImportResult[] = [];
  const { onProgress } = options;
  for (const [i, f] of files.entries()) {
    try {
      const relay: ImportOptions =
        onProgress === undefined
          ? {}
          : {
              onProgress: (p) =>
                onProgress(
                  files.length > 1
                    ? { stage: `Fichier ${i + 1}/${files.length} · ${p.stage}`, ratio: (i + p.ratio) / files.length }
                    : p,
                ),
            };
      results.push(await importFile(f, relay));
    } catch (e) {
      if (e instanceof ImportError && files.length > 1) throw new ImportError(e.code, `${f.name} : ${e.message}`);
      throw e;
    }
  }
  return mergeImportResults(results);
}

/** Type MIME d'une image JPG/PNG/WEBP reconnue (signature, sinon extension ou type déclaré), sinon null. */
function imageMime(file: File, b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    return 'image/webp';
  }
  if (/\.(jpe?g|png|webp)$/.test(file.name.toLowerCase()) || /^image\/(jpeg|png|webp)$/.test(file.type)) return file.type || 'image/png';
  return null;
}

function startsWithPdfMagic(b: Uint8Array): boolean {
  return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
}

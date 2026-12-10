/**
 * OCR 100 % local (tesseract.js dans un Web Worker). Ce module est chargé à la demande (import dynamique) :
 * il n'alourdit pas le bundle principal. Worker, cœur WebAssembly et données de langue « fra » sont des
 * fichiers de l'application (public/ocr/, copiés par scripts/copy-ocr-assets.ts) : aucune requête vers un CDN.
 */
import { ImportError, type ImportOptions, type ImportResult } from './types';
import { parseOcrPages, type OcrWord } from './ocrParse';

export interface OcrEngine {
  recognize(image: Blob | Uint8Array, onProgress?: (ratio: number) => void): Promise<OcrWord[]>;
  terminate(): Promise<void>;
}

export interface OcrEngineOptions {
  workerPath?: string;
  corePath?: string;
  langPath?: string;
  workerBlobURL?: boolean;
  /** Pas de cache IndexedDB (utile hors navigateur). */
  noCache?: boolean;
  onStatus?: (status: string, ratio: number) => void;
}

/** URLs absolues des fichiers OCR servis par l'application (même origine). */
export function browserOcrPaths(): Required<Pick<OcrEngineOptions, 'workerPath' | 'corePath' | 'langPath'>> {
  const base = new URL(`${import.meta.env.BASE_URL}ocr`, document.baseURI).href;
  return { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base };
}

interface TesseractBlocks {
  paragraphs: Array<{ lines: Array<{ words: Array<{ text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }> }> }>;
}

/** Crée un moteur tesseract.js (français, LSTM seul). `options` surcharge les chemins (tests Node). */
export async function createOcrEngine(options: OcrEngineOptions = {}): Promise<OcrEngine> {
  const { createWorker } = await import('tesseract.js');
  const paths = typeof document === 'undefined' ? {} : browserOcrPaths();
  let current: ((ratio: number) => void) | undefined;
  const worker = await createWorker('fra', 1, {
    ...paths,
    ...(options.workerPath ? { workerPath: options.workerPath } : {}),
    ...(options.corePath ? { corePath: options.corePath } : {}),
    ...(options.langPath ? { langPath: options.langPath } : {}),
    workerBlobURL: options.workerBlobURL ?? false,
    ...(options.noCache ? { cacheMethod: 'none' } : {}),
    logger: (m) => {
      if (m.status === 'recognizing text') current?.(m.progress);
      else options.onStatus?.(m.status, m.progress);
    },
  });
  return {
    async recognize(image, onProgress) {
      current = onProgress;
      const res = await worker.recognize(image as Blob, {}, { blocks: true });
      current = undefined;
      const words: OcrWord[] = [];
      for (const block of (res.data.blocks ?? []) as unknown as TesseractBlocks[]) {
        for (const p of block.paragraphs) {
          for (const l of p.lines) {
            for (const w of l.words) {
              words.push({ text: w.text, confidence: w.confidence, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 });
            }
          }
        }
      }
      return words;
    },
    terminate: async () => {
      await worker.terminate();
    },
  };
}

export type PageSource = () => Promise<Blob>;

const LOAD_SHARE = 0.15;

/** Lit chaque page avec l'OCR, en rapportant la progression (chargement du moteur puis « page i/n »). */
export async function recognizePages(
  pages: PageSource[],
  options: ImportOptions & { engine?: OcrEngineOptions; singleImage?: boolean } = {},
): Promise<OcrWord[][]> {
  const report = options.onProgress;
  report?.({ stage: 'Chargement du moteur de lecture optique (premier usage : quelques secondes)…', ratio: 0 });
  let engine: OcrEngine;
  try {
    engine = await createOcrEngine({
      ...options.engine,
      onStatus: (status, ratio) => {
        report?.({ stage: 'Chargement du moteur de lecture optique (premier usage : quelques secondes)…', ratio: LOAD_SHARE * ratio * 0.99 });
        options.engine?.onStatus?.(status, ratio);
      },
    });
  } catch {
    throw new ImportError(
      'OCR_INDISPONIBLE',
      'Le moteur de lecture optique n’a pas pu démarrer sur ce navigateur. Exportez plutôt votre relevé en CSV depuis l’espace de votre banque.',
    );
  }
  try {
    const out: OcrWord[][] = [];
    for (let i = 0; i < pages.length; i++) {
      const stage = options.singleImage ? 'Lecture optique de l’image…' : `Lecture optique page ${i + 1}/${pages.length}…`;
      const at = (p: number): number => LOAD_SHARE + (1 - LOAD_SHARE) * ((i + p) / pages.length);
      report?.({ stage, ratio: at(0) });
      const image = await (pages[i] as PageSource)();
      out.push(await engine.recognize(image, (p) => report?.({ stage, ratio: at(p) })));
    }
    report?.({ stage: 'Analyse du texte lu…', ratio: 1 });
    return out;
  } finally {
    await engine.terminate();
  }
}

const NO_TX_ADVICE =
  'Aucune transaction n’a pu être lue par la reconnaissance optique. Essayez avec une meilleure résolution (scan à 200-300 dpi, photo nette et bien cadrée, sans reflet) ou, si possible, exportez votre relevé en CSV depuis l’espace de votre banque.';

/** Mots OCR → résultat d'import, ou erreur typée s'il n'y a aucune transaction. */
export function ocrResult(pages: OcrWord[][], profile: 'pdf-ocr' | 'image-ocr'): ImportResult {
  const transactions = parseOcrPages(pages);
  if (transactions.length === 0) throw new ImportError('OCR_AUCUNE_TRANSACTION', NO_TX_ADVICE);
  return {
    transactions,
    profile,
    profileName: profile === 'pdf-ocr' ? 'PDF scanné (OCR)' : 'Image (OCR)',
  };
}

const MAX_SIDE = 3200;

function canvasToBlob(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/png' });
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas vide'))), 'image/png');
  });
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Décode une photo (orientation EXIF appliquée), la réduit si elle est énorme et l'aplatit sur fond blanc. */
async function normalizeImage(bytes: Uint8Array, mime: string): Promise<Blob> {
  const blob = new Blob([bytes.slice()], { type: mime || 'image/png' });
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new ImportError('FORMAT_NON_SUPPORTE', 'Cette image est illisible : choisissez un fichier .jpg, .png ou .webp valide.');
  }
  const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * k));
  const h = Math.max(1, Math.round(bitmap.height * k));
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw new ImportError('OCR_INDISPONIBLE', 'Ce navigateur ne permet pas de préparer l’image pour la lecture optique.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvasToBlob(canvas);
}

/** Photo ou capture d'écran (JPG, PNG, WEBP) → transactions, 100 % dans le navigateur. */
export async function ocrImage(bytes: Uint8Array, mime: string, options: ImportOptions = {}): Promise<ImportResult> {
  const pages = await recognizePages([() => normalizeImage(bytes, mime)], { ...options, singleImage: true });
  return ocrResult(pages, 'image-ocr');
}

/** Sous-ensemble de pdf.js nécessaire au rendu des pages. */
export interface PdfRenderLib {
  getDocument(src: { data: Uint8Array }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{
        getViewport(p: { scale: number }): { width: number; height: number };
        render(p: {
          canvas: HTMLCanvasElement;
          viewport: { width: number; height: number };
          background?: string;
        }): { promise: Promise<void> };
      }>;
    }>;
  };
}

const PDF_SCALE = 2;

/** PDF scanné (sans texte) : chaque page est rendue sur un canvas à ~2x puis lue par l'OCR. */
export async function ocrPdf(lib: PdfRenderLib, data: Uint8Array, options: ImportOptions = {}): Promise<ImportResult> {
  let doc: Awaited<ReturnType<PdfRenderLib['getDocument']>['promise']>;
  try {
    doc = await lib.getDocument({ data: data.slice() }).promise;
  } catch {
    throw new ImportError('PDF_ILLISIBLE', 'Ce PDF est illisible ou protégé.');
  }
  const sources: PageSource[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    sources.push(async () => {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: PDF_SCALE });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport, background: '#ffffff' }).promise;
      const blob = await canvasToBlob(canvas);
      canvas.width = 0; // libère la mémoire du canvas
      return blob;
    });
  }
  const pages = await recognizePages(sources, options);
  return ocrResult(pages, 'pdf-ocr');
}

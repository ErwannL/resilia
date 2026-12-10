/**
 * Copie les fichiers OCR (tesseract.js) dans public/ocr/ pour qu'ils soient servis par l'application elle-même :
 * aucune requête vers un CDN. Lancé automatiquement avant `dev` et `build` (hooks npm « pre »).
 * Seules les variantes « lstm » du cœur sont copiées (le moteur est utilisé en mode LSTM seul).
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const out = join(root, 'public', 'ocr');
mkdirSync(out, { recursive: true });

const nm = (...p: string[]): string => join(root, 'node_modules', ...p);
const files: Array<[string, string]> = [
  [nm('tesseract.js', 'dist', 'worker.min.js'), 'worker.min.js'],
  [nm('tesseract.js-core', 'tesseract-core-relaxedsimd-lstm.wasm.js'), 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  [nm('tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'), 'tesseract-core-simd-lstm.wasm.js'],
  [nm('tesseract.js-core', 'tesseract-core-lstm.wasm.js'), 'tesseract-core-lstm.wasm.js'],
  // Données de langue « best_int » (compactes, ~0,7 Mo) pour le français.
  [nm('@tesseract.js-data', 'fra', '4.0.0_best_int', 'fra.traineddata.gz'), 'fra.traineddata.gz'],
];
for (const [src, name] of files) {
  copyFileSync(src, join(out, name));
  console.log(`ocr: ${name}`);
}

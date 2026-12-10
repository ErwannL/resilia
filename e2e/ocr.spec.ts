import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

/** Journalise toute requête hors de l'origine de l'application (data: et blob: sont locaux). */
function trackExternal(page: Page, baseURL: string): { external: string[]; local: string[] } {
  const external: string[] = [];
  const local: string[] = [];
  page.on('request', (r) => {
    const url = r.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (new URL(url).origin === new URL(baseURL).origin) local.push(url);
    else external.push(url);
  });
  return { external, local };
}

test.describe('OCR 100 % local', () => {
  test.setTimeout(240_000);

  test('PDF scanné fictif : transactions lues, abonnements détectés, aucune requête externe', async ({ page, baseURL }) => {
    const { external, local } = trackExternal(page, baseURL ?? 'http://localhost:4173');
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/');
    await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-fictif-scanne.pdf'));
    await expect(page.locator('[aria-live="polite"]').getByText(/Lecture optique page|moteur de lecture optique/)).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible({ timeout: 200_000 });
    await expect(page.getByText('PRLV SEPA STREAMFLIX').first()).toBeVisible();
    await expect(page.getByText('PRLV SEPA GYMPLUS ABONNEMENT').first()).toBeVisible();
    await expect(page.getByText(/42 transactions importées \(PDF scanné \(OCR\)\)/)).toBeVisible();
    // Abonnements détectés par la logique existante.
    const subs = page.getByRole('table', { name: 'Abonnements détectés' });
    await expect(subs).toBeVisible();
    for (const merchant of [/streamflix/i, /gymplus/i, /musicbox/i, /boxinternet/i]) {
      await expect(subs.getByRole('rowheader', { name: merchant })).toBeVisible();
    }
    expect(external).toEqual([]);
    // Le moteur vient bien des fichiers de l'application.
    expect(local.some((u) => u.endsWith('/ocr/worker.min.js'))).toBe(true);
    expect(local.some((u) => u.endsWith('/ocr/fra.traineddata.gz'))).toBe(true);
    expect(local.some((u) => /\/ocr\/tesseract-core-.*\.wasm\.js$/.test(u))).toBe(true);
    expect(errors.filter((e) => /Content Security Policy|CSP/i.test(e))).toEqual([]);
  });

  test('photo fictive (PNG) : transactions lues et aucune requête externe', async ({ page, baseURL }) => {
    const { external } = trackExternal(page, baseURL ?? 'http://localhost:4173');
    await page.goto('/');
    await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-fictif-photo.png'));
    await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible({ timeout: 200_000 });
    await expect(page.getByText('PRLV SEPA BOXINTERNET').first()).toBeVisible();
    await expect(page.getByText(/16 transactions importées \(Image \(OCR\)\)/)).toBeVisible();
    await expect(page.getByRole('table', { name: 'Abonnements détectés' }).getByRole('rowheader', { name: /musicbox/i })).toBeVisible();
    expect(external).toEqual([]);
  });

  test('image sans relevé : erreur claire avec conseils', async ({ page }) => {
    await page.goto('/');
    // PNG 1×1 blanc : aucun texte à lire.
    const white = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
      'base64',
    );
    await page.getByLabel(/Choisir un fichier/).setInputFiles({ name: 'vide.png', mimeType: 'image/png', buffer: white });
    await expect(page.getByRole('alert')).toContainText('résolution', { timeout: 200_000 });
    await expect(page.getByRole('alert')).toContainText('CSV');
  });
});

import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

test('importe un CSV fictif et affiche les transactions sans IBAN en clair', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('banner').getByText('RÉSILIA').first()).toBeVisible();
  await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-bnp.csv'));
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await expect(page.getByText('PRLV SEPA STREAMFLIX').first()).toBeVisible();
  await expect(page.getByText(/transactions importées/)).toBeVisible();
  const html = await page.content();
  expect(html).not.toContain('FR7630004000031234567890143');
  expect(html).not.toMatch(/FR76\s?3000/);
  expect(html).not.toContain('CB*1234');
  await expect(page.getByText('FR76 •••• •••• 0143')).toBeVisible();
});

test('importe un CSV windows-1252 (Crédit Agricole fictif)', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-credit-agricole.csv'));
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await expect(page.getByText('PRLV SEPA BOXINTERNET').first()).toBeVisible();
});

test('importe le PDF fictif (pdf.js dans le navigateur)', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-fictif.pdf'));
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await expect(page.getByText('PRLV SEPA GYMPLUS ABONNEMENT').first()).toBeVisible();
  expect(await page.content()).not.toContain('FR7630004000031234567890143');
});

test('affiche une alerte pour un fichier invalide', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/Choisir un fichier/).setInputFiles({
    name: 'n-importe-quoi.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('ceci n\'est pas un relevé\nrien à voir\n'),
  });
  await expect(page.getByRole('alert')).toContainText('Colonnes introuvables');
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toHaveCount(0);
});

test('un export .xls est refusé avec la consigne de le réenregistrer en CSV', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/Choisir un fichier/).setInputFiles({
    name: 'export_10_12_2026.xls',
    mimeType: 'application/vnd.ms-excel',
    buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]),
  });
  await expect(page.getByRole('alert')).toContainText('réenregistrez-le en CSV');
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toHaveCount(0);
});

test('aucune requête réseau externe pendant un import', async ({ page, baseURL }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL ?? 'http://localhost:4173') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url());
  });
  await page.goto('/');
  await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-lcl.csv'));
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  expect(external).toEqual([]);
});

test('routes par hash', async ({ page }) => {
  await page.goto('/#/confidentialite');
  await expect(page.getByRole('heading', { name: 'Confidentialité' })).toBeVisible();
  await page.goto('/#/tableau');
  await expect(page.getByRole('heading', { name: 'Tableau de bord' })).toBeVisible();
});

test('affiche les abonnements détectés avec l’alerte de hausse StreamFlix', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-bnp.csv'));
  const section = page.getByRole('region', { name: 'Abonnements détectés' });
  await expect(page.getByRole('heading', { name: 'Abonnements détectés' })).toBeVisible();
  const row = section.getByRole('row', { name: /StreamFlix/ });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Mensuelle');
  await expect(row).toContainText('Hausse de prix');
  await expect(row).toContainText('%');
  await expect(page.getByText(/passe de 13,49 € à 15,99 €/)).toBeVisible();
  await expect(section.getByRole('row', { name: /MusicBox/ })).toContainText('Doublon');
  await expect(section.getByRole('row', { name: /NewsDaily/ })).toContainText('Essai devenu payant');
  await expect(section.getByRole('row', { name: /Carrefour|Essence/i })).toHaveCount(0);
  await page.getByRole('link', { name: 'Voir le tableau de bord' }).click();
  await expect(page).toHaveURL(/#\/tableau$/);
  // Résultat en mémoire uniquement.
  expect(await page.evaluate(() => window.localStorage.length)).toBe(0);
});

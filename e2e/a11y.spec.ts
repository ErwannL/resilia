import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Contrôle automatique WCAG 2.1 A/AA (dont les contrastes) sur chaque page et état.
async function audit(page: Page) {
  // Laisse finir les animations d'entrée (opacité) avant de mesurer les contrastes.
  await page.waitForTimeout(1200);
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const summary = res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(summary).toEqual([]);
}

async function loadSample(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Essayer avec un relevé fictif' }).click();
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
}

test.use({ reducedMotion: 'reduce' });

test('accessibilité : accueil vide', async ({ page }) => {
  await page.goto('/#/');
  await audit(page);
});

test('accessibilité : résultats, tableau de bord et lettre', async ({ page }) => {
  await loadSample(page);
  await audit(page);
  await page.getByRole('link', { name: 'Tableau de bord', exact: true }).click();
  await audit(page);
  await page.getByRole('link', { name: 'Lettre de résiliation', exact: true }).click();
  await page.getByLabel('Votre nom et prénom').fill('Camille Exemple');
  await page.getByLabel('Votre adresse', { exact: true }).fill('1 rue Fictive, 75000 Paris');
  await page.getByLabel('Date d’effet').fill('2026-12-31');
  await page.getByRole('button', { name: 'Générer la lettre' }).click();
  await audit(page);
});

test('accessibilité : tableau vide, pages légales, erreur', async ({ page }) => {
  await page.goto('/#/tableau');
  await audit(page);
  await page.goto('/#/mentions-legales');
  await audit(page);
  await page.goto('/#/confidentialite');
  await audit(page);
  await page.goto('/#/');
  await page.getByLabel(/Choisir un fichier/).setInputFiles({ name: 'faux.csv', mimeType: 'text/csv', buffer: Buffer.from('a;b\n1;2\n') });
  await expect(page.getByRole('alert')).toBeVisible();
  await audit(page);
});

test('accessibilité : mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loadSample(page);
  await audit(page);
  await page.goto('/#/tableau');
  await audit(page);
});

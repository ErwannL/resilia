import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

async function importBnp(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-bnp.csv'));
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await page.getByRole('link', { name: 'Voir le tableau de bord' }).click();
}

test('tableau vide : message et lien vers l’import', async ({ page }) => {
  await page.goto('/#/tableau');
  await expect(page.getByTestId('etat-vide')).toBeVisible();
  await page.getByRole('link', { name: 'Importer un relevé' }).click();
  await expect(page).toHaveURL(/#\/$/);
});

test('tableau rempli, coche, lettre, effacement', async ({ page }) => {
  await importBnp(page);
  await expect(page.getByRole('heading', { name: 'Tableau de bord' })).toBeVisible();
  const annuel = await page.getByTestId('total-annuel').innerText();
  expect(annuel).toMatch(/[1-9]/);
  expect(await page.getByTestId('total-mensuel').innerText()).toMatch(/[1-9]/);

  const eco = async () => Number((await page.getByTestId('economies').innerText()).replace(/[^\d,]/g, '').replace(',', '.'));
  const avant = await eco();
  await page.getByRole('checkbox', { name: /GymPlus/i }).check();
  expect(await eco()).toBeGreaterThan(avant);

  const lien = page.getByRole('link', { name: /Générer la lettre.*GymPlus/i });
  expect(await lien.getAttribute('href')).toMatch(/^#\/lettre\?merchant=/);

  expect(await page.content()).not.toContain('FR7630004000031234567890143');

  await page.getByRole('button', { name: 'Effacer les données' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await page.goto('/#/tableau');
  await expect(page.getByTestId('etat-vide')).toBeVisible();
});

test('bandeau de confidentialité et CSP présents', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Vos relevés restent dans votre navigateur. Rien n’est envoyé ni stocké.')).toBeVisible();
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
});

test('mobile 390×844 : aucun débordement horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await importBnp(page);
  await expect(page.getByTestId('total-annuel')).toBeVisible();
  const { sw, cw } = await page.evaluate(() => ({ sw: document.body.scrollWidth, cw: document.body.clientWidth }));
  expect(sw).toBeLessThanOrEqual(cw);
});

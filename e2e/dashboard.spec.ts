import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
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
  await expect(page.getByText('Vos relevés restent dans votre navigateur. Rien n’est envoyé, et rien n’est stocké sans votre accord.')).toBeVisible();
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

test('rappels .ics et bilan PDF téléchargeables', async ({ page }) => {
  await importBnp(page);
  await expect(page.locator('[data-testid^="echeance-"]').first()).toContainText(/\d{4}/);
  await expect(page.getByText(/n’envoie aucune notification/)).toBeVisible();

  const read = async (d: import('@playwright/test').Download) => readFile(await d.path(), 'latin1');

  await page.getByLabel(/Me rappeler/).selectOption('7');
  const [ics] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Ajouter un rappel.*GymPlus/i }).click(),
  ]);
  expect(ics.suggestedFilename()).toMatch(/\.ics$/);
  const icsText = await read(ics);
  expect(icsText.startsWith('BEGIN:VCALENDAR')).toBe(true);
  expect(icsText).toContain('TRIGGER:-P7D');

  const [all] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Tous les rappels (.ics)' }).click(),
  ]);
  expect((await read(all)).match(/BEGIN:VEVENT/g)?.length).toBeGreaterThan(1);

  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exporter le bilan (PDF)' }).click(),
  ]);
  expect(pdf.suggestedFilename()).toBe('bilan-resilia.pdf');
  const pdfText = await read(pdf);
  expect(pdfText.startsWith('%PDF')).toBe(true);
  expect(pdfText).not.toContain('FR7630004000031234567890143');
});

test('heure du rappel : 09:00 par défaut, choix reflété dans le .ics', async ({ page }) => {
  await importBnp(page);
  const read = async (d: import('@playwright/test').Download) => readFile(await d.path(), 'utf8');
  const get = async () => {
    const [d] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Tous les rappels (.ics)' }).click(),
    ]);
    return read(d);
  };
  await expect(page.getByLabel('Heure du rappel')).toHaveValue('09:00');
  const byDefault = await get();
  expect(byDefault).toMatch(/DTSTART:\d{8}T090000\r\n/);
  expect(byDefault).toMatch(/DTEND:\d{8}T091500\r\n/);
  expect(byDefault).not.toContain('VALUE=DATE');

  await page.getByLabel('Heure du rappel').selectOption('18:00');
  await page.getByLabel(/Me rappeler/).selectOption('1');
  const evening = await get();
  expect(evening).toMatch(/DTSTART:\d{8}T180000\r\n/);
  expect(evening).toContain('TRIGGER:-P1D');
});

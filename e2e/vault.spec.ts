import { expect, test, type Page } from '@playwright/test';

const PHRASE = 'phrase-secrete-fictive-42';

/** Nombre d’entrées dans la base « resilia-vault » (0 si elle n’existe pas). */
async function vaultCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const dbs = (await indexedDB.databases()).map((d) => d.name ?? '');
    if (!dbs.includes('resilia-vault')) return 0;
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('resilia-vault');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const count = await new Promise<number>((res, rej) => {
      const r = db.transaction('vault').objectStore('vault').count();
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return count;
  });
}

async function loadSample(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Essayer avec un relevé fictif' }).click();
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
}

async function openOffer(page: Page) {
  await page.locator('summary', { hasText: 'Garder cette analyse sur cet appareil ?' }).click();
}

async function saveWithConsent(page: Page) {
  await openOffer(page);
  await page.getByLabel(/J’accepte que mes transactions soient enregistrées/).check();
  await page.getByLabel('Phrase secrète (au moins 10 caractères)').fill(PHRASE);
  await page.getByLabel('Confirmer la phrase secrète').fill(PHRASE);
  await page.getByRole('button', { name: 'Chiffrer et enregistrer' }).click();
  await expect(page.getByText('Analyse chiffrée et enregistrée sur cet appareil.')).toBeVisible();
}

test('sans consentement, rien n’est écrit', async ({ page }) => {
  await loadSample(page);
  await expect(page.getByRole('heading', { name: 'Garder cette analyse sur cet appareil ?' })).toBeVisible();
  await openOffer(page);
  await expect(page.getByLabel(/J’accepte que mes transactions soient enregistrées/)).not.toBeChecked();
  await page.getByLabel('Phrase secrète (au moins 10 caractères)').fill(PHRASE);
  await page.getByLabel('Confirmer la phrase secrète').fill(PHRASE);
  await expect(page.getByRole('button', { name: 'Chiffrer et enregistrer' })).toBeDisabled();
  expect(await vaultCount(page)).toBe(0);
  expect(await page.evaluate(() => window.localStorage.length)).toBe(0);
  await page.reload();
  await expect(page.getByText('Une analyse chiffrée est enregistrée sur cet appareil')).toHaveCount(0);
  expect(await vaultCount(page)).toBe(0);
});

test('enregistre, recharge, mauvaise phrase, bonne phrase, suppression', async ({ page }) => {
  await loadSample(page);
  await saveWithConsent(page);
  expect(await vaultCount(page)).toBe(1);
  expect(await page.evaluate(() => window.localStorage.length)).toBe(0);

  await page.reload();
  await expect(page.getByText('Une analyse chiffrée est enregistrée sur cet appareil')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toHaveCount(0);

  await page.getByLabel('Phrase secrète du coffre').fill('mauvaise-phrase-xyz');
  await page.getByRole('button', { name: 'Ouvrir' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Phrase secrète incorrecte' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toHaveCount(0);

  await page.getByLabel('Phrase secrète du coffre').fill(PHRASE);
  await page.getByRole('button', { name: 'Ouvrir' }).click();
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await expect(page.getByText('PRLV SEPA').first()).toBeVisible();

  await page.getByRole('button', { name: 'Supprimer le coffre' }).click();
  await page.getByRole('button', { name: 'Oui, supprimer le coffre' }).click();
  await expect(page.getByText('Coffre supprimé de cet appareil.')).toBeVisible();
  expect(await vaultCount(page)).toBe(0);
  await page.reload();
  await expect(page.getByText('Une analyse chiffrée est enregistrée sur cet appareil')).toHaveCount(0);
});

test('« Effacer les données » propose de supprimer le coffre', async ({ page }) => {
  await loadSample(page);
  await saveWithConsent(page);

  await page.getByRole('complementary', { name: 'Confidentialité' }).getByRole('button', { name: 'Effacer les données' }).click();
  await expect(page.getByText(/Supprimer aussi le coffre chiffré/)).toBeVisible();
  await page.getByRole('button', { name: 'Non, le garder' }).click();
  expect(await vaultCount(page)).toBe(1);

  await page.getByRole('complementary', { name: 'Confidentialité' }).getByRole('button', { name: 'Effacer les données' }).click();
  await page.getByRole('button', { name: 'Oui, supprimer le coffre' }).click();
  await expect(page.getByText('Coffre supprimé de cet appareil.')).toBeVisible();
  expect(await vaultCount(page)).toBe(0);
});

test('le bouton « Effacer les données » de la page de résultats propose aussi de supprimer le coffre', async ({ page }) => {
  await loadSample(page);
  await saveWithConsent(page);
  await page.getByRole('main').getByRole('button', { name: 'Effacer les données' }).click();
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toHaveCount(0);
  await expect(page.getByText(/Supprimer aussi le coffre chiffré/)).toBeVisible();
  await page.getByRole('button', { name: 'Oui, supprimer le coffre' }).click();
  await expect(page.getByText('Coffre supprimé de cet appareil.')).toBeVisible();
  expect(await vaultCount(page)).toBe(0);
});

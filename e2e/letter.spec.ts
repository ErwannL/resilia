import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

async function fillCommon(page: Page) {
  await page.getByLabel('Votre nom et prénom').fill('Camille Test');
  await page.getByLabel('Votre adresse', { exact: true }).fill('1 rue Fictive\n75000 Paris');
  await page.getByLabel('Date d’effet').fill('2027-01-31');
}

test('lettre depuis saisie libre, type incertain : « À vérifier », aucune loi citée', async ({ page }) => {
  await page.goto('/#/lettre');
  await expect(page.getByText("Ce modèle n'est pas un conseil juridique.").first()).toBeVisible();
  await page.getByLabel('Nom du professionnel (marchand)').fill('Salle Fictive');
  await page.getByLabel('Type de contrat').selectOption('gym');
  await fillCommon(page);
  await page.getByRole('button', { name: 'Générer la lettre' }).click();
  const letter = page.getByLabel('Texte de la lettre');
  await expect(letter).toContainText('Base légale : À vérifier');
  await expect(letter).not.toContainText('L215');
  await expect(letter).toContainText('Salle Fictive');
});

test('lettre type en ligne : cite L215-1-1 ; ?merchant= pré-remplit', async ({ page }) => {
  await page.goto('/#/lettre?merchant=StreamFlix');
  await expect(page.getByLabel('Nom du professionnel (marchand)')).toHaveValue('StreamFlix');
  await page.getByLabel('Type de contrat').selectOption('online');
  await fillCommon(page);
  await page.getByRole('button', { name: 'Générer la lettre' }).click();
  await expect(page.getByLabel('Texte de la lettre')).toContainText('L215-1-1');
});

test('champs manquants : message d’erreur', async ({ page }) => {
  await page.goto('/#/lettre');
  await page.getByRole('button', { name: 'Générer la lettre' }).click();
  await expect(page.getByRole('alert')).toContainText('obligatoire');
  await expect(page.getByLabel('Texte de la lettre')).toHaveCount(0);
});

test('abonnements détectés proposés dans la liste ; téléchargement local', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-bnp.csv'));
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await page.evaluate(() => { window.location.hash = '#/lettre?merchant=StreamFlix'; });
  await expect(page.getByLabel('Abonnement détecté')).toHaveValue(/StreamFlix/);
  await fillCommon(page);
  await page.getByRole('button', { name: 'Générer la lettre' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger (.txt)' }).click();
  expect((await download).suggestedFilename()).toBe('lettre-resiliation.txt');
});

test('pages légales accessibles depuis le pied de page', async ({ page }) => {
  for (const start of ['/', '/#/lettre', '/#/tableau']) {
    await page.goto(start);
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Mentions légales' })).toBeVisible();
  }
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Mentions légales' }).click();
  await expect(page).toHaveURL(/#\/mentions-legales$/);
  await expect(page.getByRole('heading', { name: 'Mentions légales', level: 1 })).toBeVisible();
  await expect(page.getByText('[À compléter par l’éditeur]').first()).toBeVisible();
  await page.getByRole('contentinfo').getByRole('link', { name: 'Politique de confidentialité' }).click();
  await expect(page).toHaveURL(/#\/confidentialite$/);
  await expect(page.getByRole('heading', { name: 'Aucun cookie, aucun traceur' })).toBeVisible();
});

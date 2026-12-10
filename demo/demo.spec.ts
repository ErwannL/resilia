import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Parcours scénarisé : uniquement des relevés FICTIFS (dossier fixtures/).
const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
const shotDir = fileURLToPath(new URL('./screenshots/', import.meta.url));

const pause = (page: Page, ms = 700) => page.waitForTimeout(Math.min(ms, 800));
async function shot(page: Page, name: string) {
  await pause(page, 400);
  await page.screenshot({ path: `${shotDir}${name}.png`, fullPage: true, animations: 'disabled' });
}

const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 720 };

async function importBnp(page: Page) {
  await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-bnp.csv'));
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
}

test('parcours de démonstration RÉSILIA', async ({ page }) => {
  // 1. Accueil vide
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Importez votre relevé bancaire' })).toBeVisible();
  await pause(page);
  await shot(page, '01-import-vide');

  // 2. Import d'un fichier invalide, créé à la volée (fictif)
  await page.getByLabel(/Choisir un fichier/).setInputFiles({
    name: 'fichier-invalide-fictif.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('ceci n’est pas un relevé\nrien à voir\n'),
  });
  await expect(page.getByRole('alert')).toContainText('Colonnes introuvables');
  await pause(page);
  await shot(page, '02-import-erreur');

  // 3. Tableau de bord vide (avant tout import)
  await page.getByRole('navigation').getByRole('link', { name: 'Tableau de bord' }).click();
  await expect(page.getByTestId('etat-vide')).toBeVisible();
  await pause(page);
  await shot(page, '03-tableau-vide');

  // 4. Import d'un CSV fictif et abonnements détectés
  await page.getByRole('link', { name: 'Importer un relevé' }).click();
  await importBnp(page);
  await pause(page);
  await shot(page, '04-import-rempli');
  await page.getByRole('heading', { level: 2 }).first().scrollIntoViewIfNeeded();
  await pause(page);
  await page.getByRole('table', { name: 'Transactions importées' }).scrollIntoViewIfNeeded();
  await pause(page);
  await page.evaluate(() => window.scrollTo(0, 0));

  // 5. Tableau de bord rempli
  await page.getByRole('link', { name: 'Voir le tableau de bord' }).click();
  await expect(page.getByTestId('total-annuel')).toBeVisible();
  await pause(page);
  await shot(page, '05-tableau-rempli');

  // 6. Coche « Je veux résilier »
  await page.getByRole('checkbox', { name: /GymPlus/i }).check();
  await pause(page);
  await shot(page, '06-tableau-coche');

  // 7. Lettre de résiliation
  await page.getByRole('link', { name: /Générer la lettre.*GymPlus/i }).click();
  await expect(page.getByLabel('Abonnement détecté')).toHaveValue(/GymPlus/i);
  await pause(page);
  await shot(page, '07-lettre-formulaire');
  await page.getByLabel('Votre nom et prénom').fill('Camille Test');
  await page.getByLabel('Votre adresse', { exact: true }).fill('1 rue Fictive\n75000 Paris');
  await page.getByLabel('Date d’effet').fill('2027-01-31');
  await pause(page);
  await page.getByRole('button', { name: 'Générer la lettre' }).click();
  await expect(page.getByLabel('Texte de la lettre')).toBeVisible();
  await pause(page);
  await shot(page, '08-lettre-generee');

  // 8. Pages légales
  await page.getByRole('contentinfo').getByRole('link', { name: 'Mentions légales' }).click();
  await expect(page.getByRole('heading', { name: 'Mentions légales', level: 1 })).toBeVisible();
  await pause(page);
  await shot(page, '09-mentions-legales');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Politique de confidentialité' }).click();
  await expect(page.getByRole('heading', { name: 'Aucun cookie, aucun traceur' })).toBeVisible();
  await pause(page);
  await shot(page, '10-confidentialite');

  // 9. Versions mobiles (390×844) : import rempli, tableau, lettre
  await page.setViewportSize(MOBILE);
  await page.evaluate(() => { window.location.hash = '#/'; });
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await shot(page, '11-mobile-import-rempli');
  await page.evaluate(() => { window.location.hash = '#/tableau'; });
  await expect(page.getByTestId('total-annuel')).toBeVisible();
  await shot(page, '12-mobile-tableau');
  await page.evaluate(() => { window.location.hash = '#/lettre?merchant=GymPlus'; });
  await expect(page.getByLabel('Abonnement détecté')).toHaveValue(/GymPlus/i);
  await page.getByLabel('Votre nom et prénom').fill('Camille Test');
  await page.getByLabel('Votre adresse', { exact: true }).fill('1 rue Fictive\n75000 Paris');
  await page.getByLabel('Date d’effet').fill('2027-01-31');
  await page.getByRole('button', { name: 'Générer la lettre' }).click();
  await expect(page.getByLabel('Texte de la lettre')).toBeVisible();
  await shot(page, '13-mobile-lettre');
  await page.setViewportSize(DESKTOP);

  // 10. Effacer les données
  await page.getByRole('complementary', { name: 'Confidentialité' }).getByRole('button', { name: 'Effacer les données' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await pause(page);
  await page.evaluate(() => { window.location.hash = '#/tableau'; });
  await expect(page.getByTestId('etat-vide')).toBeVisible();
  await pause(page);
  await shot(page, '14-donnees-effacees');
});

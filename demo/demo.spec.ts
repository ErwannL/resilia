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
  test.setTimeout(300_000);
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

  // 11. Lecture optique 100 % locale d'un relevé SCANNÉ fictif (image seule, aucun texte extractible)
  await page.evaluate(() => { window.location.hash = '#/'; });
  await page.getByLabel(/Choisir un fichier/).setInputFiles(fixture('releve-fictif-scanne.pdf'));
  await expect(page.locator('progress')).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${shotDir}15-ocr-progression.png`, animations: 'disabled' });
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible({ timeout: 200_000 });
  await shot(page, '16-ocr-resultat');

  // 12. Plusieurs relevés d'un coup (CSV + PDF fictifs), doublons de chevauchement comptés une fois
  await page.getByRole('main').getByRole('button', { name: 'Effacer les données' }).click();
  await page.getByLabel(/Choisir un fichier/).setInputFiles([fixture('releve-bnp.csv'), fixture('releve-fictif.pdf')]);
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await shot(page, '17-import-plusieurs-fichiers');

  // 13. Coffre local chiffré, facultatif : consentement explicite + phrase secrète
  await page.getByRole('main').getByRole('button', { name: 'Effacer les données' }).click();
  await page.getByRole('button', { name: 'Essayer avec un relevé fictif' }).click();
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('summary', { hasText: 'Garder cette analyse sur cet appareil ?' }).click();
  await page.getByLabel(/J’accepte que mes transactions soient enregistrées/).check();
  await page.getByLabel('Phrase secrète (au moins 10 caractères)').fill('phrase-secrete-fictive-42');
  await page.getByLabel('Confirmer la phrase secrète').fill('phrase-secrete-fictive-42');
  await pause(page);
  await page.screenshot({ path: `${shotDir}18-coffre-proposition.png`, animations: 'disabled' });
  await page.getByRole('button', { name: 'Chiffrer et enregistrer' }).click();
  await expect(page.getByText('Analyse chiffrée et enregistrée sur cet appareil.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Une analyse chiffrée est enregistrée sur cet appareil')).toBeVisible();
  await page.screenshot({ path: `${shotDir}19-coffre-verrouille.png`, animations: 'disabled' });
  await page.getByLabel('Phrase secrète du coffre').fill('phrase-secrete-fictive-42');
  await page.getByRole('button', { name: 'Ouvrir' }).click();
  await expect(page.getByRole('table', { name: 'Transactions importées' })).toBeVisible();
  await pause(page);

  // 14. Lettre : base légale avec source officielle, e-mail préparé, PDF
  await page.evaluate(() => { window.location.hash = '#/lettre?merchant=BoxInternet'; });
  await page.getByLabel('Type de contrat').selectOption('telecom');
  await page.getByLabel('Votre nom et prénom').fill('Camille Test');
  await page.getByLabel('Votre adresse', { exact: true }).fill('1 rue Fictive\n75000 Paris');
  await page.getByLabel('Date d’effet').fill('2027-01-31');
  await page.getByLabel('E-mail du service client (optionnel)').fill('resiliation@box-fictive.example');
  await page.getByRole('button', { name: 'Générer la lettre' }).click();
  await expect(page.getByRole('link', { name: 'Préparer un e-mail' })).toBeVisible();
  await expect(page.getByText(/L224-39/).first()).toBeVisible();
  await shot(page, '20-lettre-telecom-source');

  // 15. Fin : tout effacer, coffre compris
  await page.getByRole('complementary', { name: 'Confidentialité' }).getByRole('button', { name: 'Effacer les données' }).click();
  await page.getByRole('button', { name: 'Oui, supprimer le coffre' }).click();
  await expect(page.getByText('Coffre supprimé de cet appareil.')).toBeVisible();
  await pause(page);
});

import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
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

test('type de contrat : base légale affichée avec sa source officielle, sinon « À vérifier »', async ({ page }) => {
  await page.goto('/#/lettre');
  const select = page.getByLabel('Type de contrat');
  await select.selectOption('telecom');
  await expect(page.locator('#l-type-legal')).toContainText('L224-39');
  await expect(page.getByRole('link', { name: /Vérifier sur la source officielle/ })).toHaveAttribute('href', /^https:\/\/www\.arcep\.fr\//);
  await select.selectOption('online');
  await expect(page.getByRole('link', { name: /Vérifier sur la source officielle/ })).toHaveAttribute('href', /^https:\/\/www\.service-public\.gouv\.fr\//);
  await select.selectOption('insurance');
  await expect(page.locator('#l-type-legal')).toContainText('À vérifier');
  await expect(page.getByRole('link', { name: /Vérifier sur la source officielle/ })).toHaveCount(0);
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

test('exports : PDF A4, lien mailto avec sujet, conseil de preuve', async ({ page }) => {
  // Première génération : chargement de fontkit (~700 ko) puis sous-ensemble de police ; lent sur une machine chargée.
  test.setTimeout(90_000);
  await page.goto('/#/lettre');
  await page.getByLabel('Nom du professionnel (marchand)').fill('Salle Fictive');
  await fillCommon(page);
  await page.getByLabel('E-mail du service client (optionnel)').fill('resiliation@salle-fictive.example');
  await page.getByRole('button', { name: 'Générer la lettre' }).click();

  const [pdf] = await Promise.all([
    page.waitForEvent('download', { timeout: 75_000 }),
    page.getByRole('button', { name: 'Télécharger (PDF)' }).click(),
  ]);
  expect(pdf.suggestedFilename()).toBe('lettre-resiliation.pdf');
  const bytes = await readFile(await pdf.path());
  expect(bytes.subarray(0, 4).toString('latin1')).toBe('%PDF');
  await expect(page.getByRole('status').filter({ hasText: 'lettre-resiliation.pdf' })).toBeVisible();

  const mail = page.getByRole('link', { name: 'Préparer un e-mail' });
  const href = (await mail.getAttribute('href')) ?? '';
  expect(href.startsWith('mailto:resiliation@salle-fictive.example?subject=')).toBe(true);
  const url = new URL(href);
  expect(url.searchParams.get('subject')).toContain('Salle Fictive');
  expect(url.searchParams.get('body')).toContain('Camille Test');

  await expect(page.getByTestId('conseil-preuve')).toContainText('recommandé avec accusé de réception');
  await expect(page.getByTestId('conseil-preuve')).toContainText('espace de résiliation en ligne du professionnel');
  // Les boutons existants restent présents.
  for (const name of ['Copier', 'Télécharger (.txt)', 'Imprimer']) await expect(page.getByRole('button', { name })).toBeVisible();
});

test('mailto sans adresse saisie : lien utilisable, adresse invalide signalée', async ({ page }) => {
  await page.goto('/#/lettre');
  await page.getByLabel('Nom du professionnel (marchand)').fill('Salle Fictive');
  await fillCommon(page);
  await page.getByRole('button', { name: 'Générer la lettre' }).click();
  await expect(page.getByRole('link', { name: 'Préparer un e-mail' })).toHaveAttribute('href', /^mailto:\?subject=/);
  await page.getByLabel('E-mail du service client (optionnel)').fill('pas-une-adresse');
  await expect(page.getByText('n’a pas l’air valide')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Préparer un e-mail' })).toHaveAttribute('href', /^mailto:\?subject=/);
});

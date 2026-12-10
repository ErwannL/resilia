# RÉSILIA

Détecte les abonnements oubliés, hausses de prix et doublons dans vos relevés
bancaires. **100 % dans le navigateur** : aucun backend, aucune donnée envoyée.

## Installation

```bash
npm ci
npm run dev        # serveur de développement
```

## Scripts

| Script | Rôle |
|---|---|
| `npm run lint` | ESLint (typescript-eslint) |
| `npm run typecheck` | `tsc --noEmit` (TypeScript strict) |
| `npm test` | tests unitaires Vitest |
| `npm run test:e2e` | tests Playwright (construit puis sert `dist/` sur le port 4173) |
| `npm run build` | build de production dans `dist/` |
| `npm run demo` | démo scénarisée : vidéo et captures dans `demo/` (voir ci-dessous) |
| `npm run fixtures` | régénère les relevés FICTIFS dans `fixtures/` |
| `npm run fixtures:ocr` | régénère le PDF scanné et la photo FICTIFS (Chromium + Playwright requis) |

## Direction artistique

« Coupez les fils » : chaque abonnement est un fil qui draine le compte, RÉSILIA
le tranche. Fond nuit profonde, aurore ultraviolette, **volt** (`#d4ff3a`) pour
l'argent récupéré, **plasma** (`#ff5c93`) pour les fuites. Polices
auto-hébergées (Unbounded, Inter, JetBrains Mono, licence OFL) : aucune
ressource externe, compatible avec la CSP stricte. Animations en CSS pur,
coupées si `prefers-reduced-motion`. Tableaux transformés en cartes sous
48 rem. Contrastes WCAG AA vérifiés automatiquement par axe (`e2e/a11y.spec.ts`).

Le bouton « Essayer avec un relevé fictif » charge un relevé inventé, lu par le
même parseur que les vrais fichiers.

## Variables d'environnement

Aucune. (`PW_CHROMIUM_PATH` est facultative, réservée aux tests e2e.)

## Déploiement

Site statique : publier le contenu de `dist/` sur n'importe quel hébergeur
statique (GitHub Pages, Netlify, etc.). Le routage utilise le hash (`#/...`),
aucune règle de réécriture n'est nécessaire.

## Import : limites connues

Banques prises en charge en CSV : BNP Paribas / Hello bank! (export actuel, CSV de
2018 et ancien export sans en-tête), Société Générale (particuliers et
professionnels), Crédit Agricole, LCL (sans en-tête), Boursorama / BoursoBank
(variantes anglaises 2019, 2022, 2024-2026 et variante française), Crédit Mutuel /
CIC (une ou deux colonnes de montant), La Banque Postale, Caisse d'Épargne /
Banque Populaire (format actuel et ancien format Caisse d'Épargne), Fortuneo et
Revolut (anglais et français). Le détail des formats et de leurs sources est dans
[`docs/formats-bancaires.md`](docs/formats-bancaires.md).

**Ces formats sont reconstitués d'après des sources publiques et n'ont pas été
validés sur de vrais exports clients** : une banque peut les modifier. Un format
générique par heuristique sert de repli. Non pris en charge : Qonto, et l'export
BNP en `.xls` (il faut le réenregistrer en CSV ; RÉSILIA l'indique à l'import).
Les PDF texte sont lus directement par pdf.js.

### OCR local (PDF scanné, photo)

Un PDF sans texte ou une image (JPG, PNG, WEBP) est lu par reconnaissance optique
dans le navigateur avec tesseract.js (français) : aucune donnée n'est envoyée.
Le worker, le cœur WebAssembly et les données de langue sont des fichiers de
l'application (`public/ocr/`, copiés depuis `node_modules` par
`scripts/copy-ocr-assets.ts`, lancé automatiquement avant `npm run dev` et
`npm run build`) : aucune requête vers un CDN. Le moteur est chargé à la demande
(import dynamique) : il n'alourdit pas le bundle principal ; au premier usage le
navigateur télécharge environ 4,7 Mo (cœur 3,9 Mo + langue 0,7 Mo + worker 0,1 Mo, moins avec la compression du serveur), puis les met en cache. La CSP ajoute
uniquement `'wasm-unsafe-eval'` à `script-src` (compilation WebAssembly, pas
d'`eval`). Limites : qualité du scan (idéalement 200-300 dpi, page droite), temps
de traitement (secondes à dizaines de secondes par page), montants à relire. Les
tests : conversion mots OCR → transactions (`ocrParse.test.ts`), OCR réel sous Node
(`ocr.integration.test.ts`) et parcours e2e (`e2e/ocr.spec.ts`).

## Démo

`npm run demo` déroule un parcours scénarisé (import, abonnements, tableau de
bord, lettre, pages légales, effacement) sur des relevés fictifs uniquement.
Il produit des captures dans `demo/screenshots/` (versionnées) et une vidéo
1280×720 dans `demo/output/` (ignorée par git). Le workflow GitHub « demo »
publie l'artifact `resilia-demo`. Détails, captures et liste honnête de ce qui
ne marche pas encore : [`demo/DEMO.md`](demo/DEMO.md).

## Rappels et bilan PDF

Sur `#/tableau`, chaque abonnement affiche sa prochaine échéance estimée et un bouton « Ajouter un rappel » qui télécharge un fichier `.ics` : événement de 15 minutes à heure locale flottante le jour de l’échéance (heure au choix : 8 h, 9 h, 12 h ou 18 h ; 9 h par défaut), avec une alarme 1, 3 ou 7 jours avant à la même heure. « Exporter le bilan (PDF) » génère un PDF dans le navigateur avec pdf-lib et la police Inter embarquée (`@pdf-lib/fontkit`, fichiers `.woff` de `@fontsource/inter` servis par l’application elle-même) : libellés longs retournés à la ligne, pagination, caractères hors police remplacés par un équivalent lisible. Tout est créé localement par Blob : aucune notification, aucun stockage, rien d’envoyé. Les dates sont des estimations (dernier prélèvement + périodicité).

Sur `#/lettre`, la lettre se copie, se télécharge en `.txt` ou en PDF A4 (même police), s’imprime, ou ouvre l’application de messagerie de l’utilisateur via un lien `mailto:` (adresse du service client facultative ; rien ne transite par nos serveurs, le corps est raccourci avec avertissement au-delà d’environ 1 900 caractères d’URL).

## Coffre local chiffré (facultatif)

Par défaut RÉSILIA ne stocke rien : un rechargement efface tout. Après une
analyse, un panneau propose de la garder sur l'appareil, **uniquement avec
consentement explicite** et une phrase secrète (10 caractères minimum). Les
transactions et la liste « à résilier » sont chiffrées dans le navigateur
(PBKDF2-SHA256 600 000 itérations, sel 16 octets, AES-GCM 256, IV 12 octets)
puis écrites dans IndexedDB, en une seule entrée versionnée
`{ v, salt, iv, iterations, data }`. La phrase n'est jamais stockée : phrase
perdue = données irrécupérables. « Supprimer le coffre » (ou « Effacer les
données » du bandeau, avec confirmation) le supprime. Pas de synchronisation entre
appareils. Code dans `src/lib/vault/` (API : `saveVault`, `hasVault`,
`openVault`, `deleteVault`), test e2e dans `e2e/vault.spec.ts`.

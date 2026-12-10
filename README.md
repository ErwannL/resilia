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

## Variables d'environnement

Aucune. (`PW_CHROMIUM_PATH` est facultative, réservée aux tests e2e.)

## Déploiement

Site statique : publier le contenu de `dist/` sur n'importe quel hébergeur
statique (GitHub Pages, Netlify, etc.). Le routage utilise le hash (`#/...`),
aucune règle de réécriture n'est nécessaire.

## Import : limites connues

Les profils de banques (BNP Paribas, Société Générale, Crédit Agricole, LCL,
Boursorama, Crédit Mutuel/CIC) sont des **approximations** à valider sur de
vrais exports. Un format générique par heuristique sert de repli. Le PDF doit
contenir du texte (pas d'OCR).

## Démo

`npm run demo` déroule un parcours scénarisé (import, abonnements, tableau de
bord, lettre, pages légales, effacement) sur des relevés fictifs uniquement.
Il produit des captures dans `demo/screenshots/` (versionnées) et une vidéo
1280×720 dans `demo/output/` (ignorée par git). Le workflow GitHub « demo »
publie l'artifact `resilia-demo`. Détails, captures et liste honnête de ce qui
ne marche pas encore : [`demo/DEMO.md`](demo/DEMO.md).

## Rappels et bilan PDF

Sur `#/tableau`, chaque abonnement affiche sa prochaine échéance estimée et un bouton « Ajouter un rappel » qui télécharge un fichier `.ics` (délai de 1, 3 ou 7 jours). « Exporter le bilan (PDF) » génère un PDF dans le navigateur avec pdf-lib. Tout est créé localement par Blob : aucune notification, aucun stockage, rien d’envoyé. Les dates sont des estimations (dernier prélèvement + périodicité).

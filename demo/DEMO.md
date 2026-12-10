# Démo RÉSILIA

## But

Montrer le parcours complet de RÉSILIA sur des relevés **entièrement fictifs**
(dossier `fixtures/`) : import, abonnements détectés, tableau de bord, lettre de
résiliation, pages légales, effacement des données. Le script produit une vidéo
1280×720 et des captures de chaque page et état (vide, rempli, erreur, mobile).

Aucun relevé réel n'est utilisé. Le fichier invalide de l'étape « erreur » est
créé à la volée par le script.

## Lancer la démo

```bash
npm ci
npx playwright install --with-deps chromium
npm run demo
```

Le script construit l'application, la sert sur le port 4173 puis déroule le
parcours (`demo/demo.spec.ts`, configuration `demo/playwright.demo.config.ts`,
distincte de celle des tests e2e). Sorties :

- `demo/screenshots/NN-nom.png` : captures, versionnées dans le dépôt ;
- `demo/output/**/video.webm` : vidéo, ignorée par git.

Sur GitHub, le workflow « demo » (déclenchement manuel ou push sur `claude/**`)
publie l'artifact `resilia-demo` (vidéo et captures).

## Captures

### Import vide
![Import vide](screenshots/01-import-vide.png)

### Import : fichier invalide
![Erreur d'import](screenshots/02-import-erreur.png)

### Tableau de bord vide (avant import)
![Tableau vide](screenshots/03-tableau-vide.png)

### Import rempli et abonnements détectés
![Import rempli](screenshots/04-import-rempli.png)

### Tableau de bord rempli
![Tableau rempli](screenshots/05-tableau-rempli.png)

### Case « Je veux résilier » cochée
![Tableau avec coche](screenshots/06-tableau-coche.png)

### Lettre : formulaire pré-rempli
![Formulaire de lettre](screenshots/07-lettre-formulaire.png)

### Lettre générée
![Lettre générée](screenshots/08-lettre-generee.png)

### Mentions légales
![Mentions légales](screenshots/09-mentions-legales.png)

### Politique de confidentialité
![Confidentialité](screenshots/10-confidentialite.png)

### Mobile (390×844)
![Mobile : import rempli](screenshots/11-mobile-import-rempli.png)
![Mobile : tableau](screenshots/12-mobile-tableau.png)
![Mobile : lettre](screenshots/13-mobile-lettre.png)

### Après « Effacer les données »
![Données effacées](screenshots/14-donnees-effacees.png)

### Lecture optique (OCR) d'un relevé scanné fictif, 100 % locale
![OCR en cours](screenshots/15-ocr-progression.png)
![OCR terminé](screenshots/16-ocr-resultat.png)

### Plusieurs relevés d'un coup (CSV + PDF)
![Import de plusieurs fichiers](screenshots/17-import-plusieurs-fichiers.png)

### Coffre local chiffré (facultatif, avec consentement)
![Proposition du coffre](screenshots/18-coffre-proposition.png)
![Coffre verrouillé après rechargement](screenshots/19-coffre-verrouille.png)

### Lettre télécom : base légale citée avec sa source officielle, e-mail préparé
![Lettre télécom](screenshots/20-lettre-telecom-source.png)

## Ce qui ne marche pas encore

- **Profils CSV bancaires non validés sur de vrais exports** : BNP Paribas, Société
  Générale, Crédit Agricole, LCL, Boursorama, Crédit Mutuel/CIC, La Banque Postale,
  Caisse d'Épargne/Banque Populaire, Fortuneo et Revolut sont reconstitués d'après
  des sources publiques (voir `docs/formats-bancaires.md`) et testés sur des relevés
  fictifs uniquement. L'export BNP en `.xls` n'est pas lu (à réenregistrer en CSV) et
  Qonto n'est pas pris en charge. Un format générique par heuristique sert de repli.
- **OCR local, limites réelles** : les PDF scannés et les photos/captures (JPG, PNG,
  WEBP) sont lus dans le navigateur avec tesseract.js (français), sans aucun envoi.
  La qualité dépend du scan : en dessous d'environ 150 dpi, avec reflets, flou ou
  page penchée, des chiffres sont mal lus (un montant faux est possible : relisez
  les transactions importées). Les pages doivent être droites (pas de redressement
  automatique). Le traitement est lent : de quelques secondes à plusieurs dizaines
  de secondes par page selon l'appareil, et c'est plus lent sur mobile. Au premier
  usage le navigateur télécharge le moteur (environ 4,7 Mo, moins avec la compression du serveur : cœur
  WebAssembly et données de langue, servis par l'application elle-même), puis le
  met en cache. Testé uniquement sur des scans fictifs générés (texte net, mise en
  page simple) ; les vrais relevés (logos, fonds colorés, tableaux denses)
  ne sont pas validés. Photos limitées à 3200 px de côté (réduites au-delà).
- **PDF atypiques** : les colonnes Débit/Crédit séparées, le passage d'année
  (décembre → janvier) et les milliers avec espace sont gérés, mais seulement
  testés sur des PDF fictifs générés ; une mise en page très différente
  (en-têtes absents, colonnes fusionnées) peut être mal lue.
- **Montants variables : détection prudente** : une facture au montant changeant
  (énergie, forfait téléphonique) est retenue si les dates sont très régulières
  et si la variation reste modérée (coefficient de variation ≤ 35 %). Au-delà,
  ou avec des dates irrégulières, elle n'est pas présentée comme abonnement ; la
  hausse de prix n'est jamais signalée pour ces séries.
- **Liste de marques connues partielle** : étendue (streaming, télécoms, sport,
  cloud, assurances, énergie, jeux…) mais loin d'être exhaustive ; les marchands
  absents sont moins bien nommés et reçoivent un score de confiance plus bas.
- **Trimestriel et annuel** : testés uniquement sur des données synthétiques.
  Un abonnement annuel n'est retenu qu'avec 2 paiements identiques à un an
  d'intervalle chez un marchand reconnu.
- **Import multiple** : les relevés sont fusionnés et les transactions
  identiques (même date, montant, libellé) présentes dans deux fichiers ne sont
  comptées qu'une fois ; deux vrais paiements identiques le même jour dans deux
  relevés distincts ne se distinguent pas d'un chevauchement. Limites : 20
  fichiers, 10 Mo chacun.
- **Bases légales limitées** : seuls L215-1-1 (résiliation en ligne), L224-39
  (préavis de 10 jours en télécoms) et L215-1 (information sur la reconduction)
  sont cités, avec un lien vers une source officielle (service-public.gouv.fr,
  ARCEP). La loi Hamon pour l'assurance et les autres types de contrat affichent
  « À vérifier » : non confirmés sur une source officielle accessible ici
  (Légifrance refuse les accès automatisés).
- **Mentions légales à compléter** : éditeur et hébergeur sont encore des champs
  « [À compléter par l'éditeur] ».
- **Rappels sans notification** : les rappels avant renouvellement sont des fichiers .ics à importer dans son agenda ; les échéances sont estimées (dernier prélèvement + périodicité). L'événement est à heure fixe locale (09:00 par défaut) mais c'est l'agenda de l'utilisateur qui prévient : RÉSILIA n'envoie aucune notification.
- **Police des PDF limitée au latin** : le bilan et la lettre en PDF embarquent Inter (sous-ensemble latin). Accents, « € » et puces s'affichent ; les flèches et symboles absents de la police sont remplacés (« -> », « OK »), et les écritures non latines (japonais, cyrillique, grec, latin étendu rare) sont remplacées par « […] » dans le PDF.
- **Pas d'envoi recommandé intégré** : la lettre se télécharge (.txt, PDF), s'imprime ou ouvre l'application de messagerie via un lien `mailto:` (pièce jointe à ajouter à la main, lien raccourci si trop long). L'envoi en recommandé (avec accusé de réception) relève d'un service payant tiers non intégré : RÉSILIA se contente de rappeler ce conseil de preuve.
- **Aucun déploiement public** : l'application ne tourne qu'en local ou en CI ; la mise en ligne attend les mentions légales (carte Orqea #314).
- **Navigateurs** : les e2e et l'audit d'accessibilité (axe, WCAG AA) tournent en CI sur Chromium, Firefox et WebKit (moteur de Safari) en version récente ; les versions anciennes (jusqu'à 5 ans) et Safari iOS réel ne sont pas testés automatiquement. L'OCR n'est testé de bout en bout que sur des fixtures nettes.
- **Coffre chiffré optionnel, désactivé par défaut** : sans action de l'utilisateur,
  tout reste en mémoire et un rechargement efface tout. Un coffre local (IndexedDB,
  AES-GCM, phrase secrète) existe sur consentement explicite. Phrase perdue = données
  perdues (irrécupérables, il faut réimporter), et pas de synchronisation entre
  appareils.
  Le coffre est un instantané : les coches faites après l'enregistrement ne sont pas
  réécrites (supprimer puis réenregistrer).
- **Captures limitées** : la démo illustre le CSV BNP fictif, un PDF texte, un PDF
  scanné et le relevé d'exemple ; les autres profils bancaires sont couverts par les
  tests unitaires, pas par les captures.

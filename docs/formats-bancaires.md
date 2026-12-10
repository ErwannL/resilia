# Formats d'export CSV des banques françaises : ce que disent les sources publiques

Recherche du 10/12/2026 (carte Orqea #325). Aucune banque ne publie la liste de ses
colonnes, sauf Qonto. Les pages d'aide donnent au mieux le format proposé et le
séparateur. Le reste vient de dépôts publics d'outils d'import, en privilégiant les
plus anciens (2014-2022) et les fichiers qui ont l'air d'exports réels. Un même
format change selon l'espace client, la date et le type de compte : **rien de ceci
n'a été validé sur un vrai fichier d'un vrai client**. Le profil générique
(heuristique sur les en-têtes puis le contenu) reste le filet de sécurité.

Confiance : **bonne** = plusieurs sources concordantes sur plusieurs années ;
**moyenne** = sources concordantes mais récentes ou indirectes ; **faible** = une
seule source.

## BNP Paribas / Hello bank! (confiance : bonne sur la structure)

- Export actuel proposé en **.xls** (`export_JJ_MM_AAAA_HH_MM_SS.xls`), non lu par
  RÉSILIA : il faut le réenregistrer en CSV.
- Structure (XLS comme CSV de 2018) : ligne 1 de préambule
  `Compte de chèques ****1234 | Solde au jj/mm/aaaa | <solde>`, ligne 2 vide, puis
  l'en-tête `Date operation | Categorie operation | Sous Categorie operation |
  Libelle operation | Montant operation | Pointage operation | Commentaire operation`
  (sans accents ; « Sous Categorie » absente en 2018, séparateur `,` en 2018).
- Dates `jj-mm-aaaa` (tirets). Montant signé dans une seule colonne.
- Ancien export `E<chiffres>.csv` **sans en-tête**, ISO-8859-1 : ligne 1 de solde,
  puis `jj/mm/aaaa;catégorie;sous-catégorie;libellé;montant signé` (virgule
  décimale, espace comme séparateur des milliers).
- Sources : github.com/corentin-core/budget-forecaster (adaptateur BNP, 2025),
  github.com/LauryFyot/finance_tracker (2025), github.com/sctice/bnp2ynab (fixture
  2018), github.com/mincong-h/finance-toolkit (`bnp.py`, fixtures 2020-2022).

## Société Générale (confiance : bonne pour les particuliers)

- Particuliers : préambule
  `="0234500012345678";21/11/2015;19/02/2016;36;19/02/2016;1234,37 EUR` (compte,
  début, fin, nombre d'opérations, date et montant du solde) puis une ligne vide,
  puis `Date de l'opération;Libellé;Détail de l'écriture;Montant de l'opération;Devise`.
  `;`, dates `jj/mm/aaaa`, montant signé à virgule, Windows-1252.
- Comptes pros (et sans doute ancien format) : 5 lignes de préambule (agence, IBAN,
  type de compte, date et montant du solde) puis
  `Date;Nature de l'opération;Débit;Crédit;Devise;Date de valeur;Libellé interbancaire`,
  débit négatif, valeurs entre guillemets, lignes de continuation (date vide, seule
  la 2ᵉ colonne remplie).
- Sources : github.com/cantino/reckon (fixture 2016), github.com/AiroPi/moneymanager
  (2024), BananaAccounting/Europe (import SG, 2025), Mistralys/zephyr-2
  (`docs/csv-formats.md`).

## Crédit Agricole (confiance : bonne)

- Préambule d'environ 10 lignes (`Téléchargement du jj/mm/aaaa;`, titulaire,
  `CCHQ no …;`, `Solde au jj/mm/aa : 13,37 EUR`, `Liste des opérations du compte
  entre le … et le …;`, lignes vides).
- En-tête `Date;Libellé;Débit euros;Crédit euros;` (`;` final, casse variable).
- cp1252, dates `jj/mm/aaaa`, débit et crédit **positifs** dans deux colonnes,
  virgule décimale, espace insécable pour les milliers, libellés entre guillemets
  **sur plusieurs lignes**.
- Sources : github.com/jbleduigou/budgetcategorizer (2019),
  github.com/Guekka/actual-budget-tools (2024), github.com/zdimension/cozy-banks-analysis (2023).

## LCL (confiance : moyenne)

- **Aucun en-tête.** `;`. Colonnes par position : date `jj/mm/aaaa` ; montant signé
  (souvent sans décimales : `300`, `-26,4`) ; type (`Carte`, `Virement`,
  `Prélèvement`, `Chèque`, `Retrait DAB` ou vide) ; n° de chèque ou de compte ;
  libellé (débit) ; libellé (crédit) ; code ; catégorie.
- Première et dernière lignes : soldes `date;solde;;n° de compte` (4 champs).
- Sources (toutes de 2026) : github.com/mikaellecam/kube_demo,
  github.com/andre12230-png/Pecule, github.com/haetios/finemix.

## Boursorama / BoursoBank (confiance : bonne)

- `;`, UTF-8 (BOM dans les exports récents), dates ISO `aaaa-mm-jj`.
- En-têtes successifs : 2019 `dateOp;dateVal;label;category;categoryParent;amount;accountNum;accountLabel;accountbalance` ;
  2022 ajoute `comment` après `amount` ; 2024-2026
  `dateOp;dateVal;label;category;categoryParent;supplierFound;amount;comment;accountNum;accountLabel;accountbalance`.
  `amount` à virgule décimale, `accountbalance` à point.
- Variante française de 2026 : `"Date Opération";"Date Valeur";Libellé;"Libellé Suggéré";Catégorie;"Catégorie Parente";Solde;Commentaire;"Numéro Compte";"Libellé Compte";Solde;Pointage`
  — la **première** colonne « Solde » est le montant de l'opération, la seconde le
  solde du compte ; montants du type `"-3 963,00"`.
- Page officielle (formats seulement) : boursobank.com, aide « Comment et sous quels
  formats puis-je exporter mes mouvements ». Sources : mincong-h/finance-toolkit
  (`boursorama.py`, fixtures 2019 et 2022), dcassou/ffm, vfourny/budget-app.

## Crédit Mutuel / CIC (confiance : bonne)

- Format **réglable** au téléchargement : séparateur, format de date, une ou deux
  colonnes de montant, virgule ou point décimal.
- Deux colonnes : `Date;Date de valeur;Débit;Crédit;Libellé;Solde`, sans préambule,
  ISO-8859-15, débit **négatif** dans la colonne Débit.
- Une colonne : `Date;Date de valeur;Montant;Libellé;Solde`.
- Sources : github.com/mfalaize/proxy-bank (2020), github.com/vrischmann/beancount-importers (2019).

## La Banque Postale (confiance : bonne)

- Formats officiels : TSV, CSV, OFX (FAQ labanquepostale.fr « format de
  téléchargement du détail des opérations »).
- Préambule : `Numéro Compte ;…`, `Type ;CCP`, `Compte tenu en ;euros`,
  `Date ;jj/mm/aaaa`, `Solde (EUROS) ;78,01` (et `Solde (FRANCS)` dans les anciens),
  ligne vide.
- En-tête `Date;Libellé;Montant(EUROS)` (ancien : `;Montant(FRANCS)` en plus).
  Montant signé à virgule, cp1252, libellés entre guillemets complétés d'espaces,
  plus récentes d'abord.
- Sources : github.com/Binnette/homebank-converter (2014), github.com/ericzolf/bookiemoney (2021).

## Caisse d'Épargne / Banque Populaire — groupe BPCE (confiance : bonne)

- Pages officielles : export « Excel (.csv) », séparateur `;`.
- Format actuel, sans préambule :
  `Date de comptabilisation;Libelle simplifie;Libelle operation;Reference;Informations complementaires;Type operation;Categorie;Sous categorie;Debit;Credit;Date operation;Date de valeur;Pointage operation`.
  ISO-8859-1, dates `jj/mm/aaaa`, Debit **négatif** (`-200,00`), Credit avec `+`
  explicite (`+25,00`).
- Ancien format Caisse d'Épargne (2016-2017) : préambule de 3 lignes (codes
  banque/agence, compte, solde de fin), en-tête `Date;Numéro d'opération;Libellé;Débit;Crédit;Détail;`,
  dates `jj/mm/aa` à partir de fin 2017, ligne de solde de début en fin de fichier.
- Sources : mincong-h/finance-toolkit (`caisse_epargne.py`), jdesaintdenis/franC,
  NonoHM/budgetpilot (Banque Populaire), AwesomeFoodCoops/odoo-production (ancien format).

## Fortuneo (confiance : bonne)

- `Date opération;Date valeur;libellé;Débit;Crédit;` (`;` final), ISO-8859-1,
  dates `jj/mm/aaaa`, débit déjà négatif, décimales non complétées (`-6,4`).
- Sources : vrischmann/beancount-importers (2019), mincong-h/finance-toolkit,
  firefly-iii/import-configurations (`fr/fortuneo`).

## Revolut (confiance : bonne en anglais, moyenne en français)

- `,`, UTF-8. `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance`
  (français : `Type,Produit,Date de début,Date de fin,Description,Montant,Frais,Devise,État,Solde`).
- Dates `aaaa-mm-jj HH:MM:SS`, montant signé à point, frais à part, un fichier par
  devise, `State` = `COMPLETED` / `PENDING` / `REVERTED`… (`TERMINÉ` en français).
- Sources : mincong-h/finance-toolkit (`revolut.py`, fixtures 2021-2024),
  Akinaru/atools (français, 2026).

## Qonto (non pris en charge)

Banque pour professionnels, hors cible. Colonnes documentées par Qonto
(github.com/qonto/qonto-faq-benchmark), mais format des dates et du signe des
montants non confirmé.

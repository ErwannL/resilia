# Relevés FICTIFS

Tous les fichiers de ce dossier sont **fictifs**, générés par
`npm run fixtures` (`scripts/generate-fixtures.ts`, `src/lib/fixtures/generate.ts`)
et `npm run fixtures:ocr`. Marques inventées (StreamFlix, GymPlus, MusicBox…),
titulaire fictif et un seul IBAN de test, `FR76 3000 4000 0312 3456 7890 143`,
réutilisé partout pour vérifier qu'il n'apparaît jamais en clair.

Ils reproduisent la **structure** des exports bancaires décrite dans
`docs/formats-bancaires.md` (préambule, encodage, colonnes, lignes de solde).
Certains formats n'ont pas d'en-tête : ils ne peuvent donc pas porter de
bannière « RELEVÉ FICTIF » sans fausser le format, d'où cette note.

Aucune donnée bancaire réelle ne doit être ajoutée ici.

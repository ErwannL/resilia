# RÉSILIA — Chantier 48h

Outil qui détecte les abonnements oubliés, les hausses de prix silencieuses et
les doublons dans les relevés bancaires, et aide à résilier.

> Note de contexte : Fable (l'orchestrateur) est arrêté. Opus est seul maître
> de ce projet : les escalades qui seraient allées à « Bloqué : Fable » vont
> directement en « Bloqué : humain » pour les choix irréversibles (argent,
> clés, juridique, publication publique). Les choix réversibles sont tranchés
> par Opus et notés « DÉCISION PROVISOIRE » en commentaire de carte.

## Organisation des agents

Fable dirige, Opus découpe, Sonnet façonne, Haiku vérifie, et la CI tranche.

| Rôle | Modèle | Où il tourne | Responsabilités | Interdits |
|---|---|---|---|---|
| Orchestrateur | Fable | Tâche planifiée toutes les heures | Lire le tableau Orqea, prioriser, répondre aux questions, arbitrer les sujets inter-projets, créer ou reporter des cartes | Écrire du code |
| Chef de projet | Opus (×4) | 1 session Claude Code web par repo | Découper son projet en lots, lancer les sous-agents, relire, valider, merger, rapporter dans Orqea | Toucher aux repos des autres projets |
| Développeur | Sonnet (sous-agent) | Dans la session Opus | Coder un lot et ses tests sur une branche dédiée | Merger, changer l'architecture sans accord |
| Vérificateur | Haiku (sous-agent) | Dans la session Opus | Lancer tests, lint, build, contrôler la checklist du lot, rendre un rapport court | Corriger le code lui-même |
| Juge final | CI (GitHub Actions) | Sur chaque PR | Tests, lint, build obligatoirement verts avant merge | Aucun contournement |

**Cycle d'un lot :**

1. Opus prend une carte Orqea et la découpe en lots de moins de 2 h chacun.
2. Sonnet code le lot sur `feat/<carte>` avec ses tests.
3. Haiku vérifie et rend « OK » ou la liste des écarts.
4. En cas d'écart, retour à Sonnet, avec 3 allers-retours au maximum, puis escalade à Opus.
5. Opus relit le diff, merge si la CI est verte, puis met la carte à jour.

**Escalade :** si un choix touche un autre projet, l'argent, la sécurité ou le
juridique, Opus passe la carte en « Bloqué : Fable ». Si Fable ne peut pas
trancher, il la passe en « Bloqué : humain ».

## Protocole Orqea

Le tableau « Chantier 48h » est la seule source de vérité. Tout statut, toute
question et toute décision y est écrit.

**Colonnes :** À faire → En cours → En vérification → Fait, plus deux colonnes
de blocage : « Bloqué : Fable » et « Bloqué : humain ».

**Étiquettes :** `filon`, `interlude`, `manga`, `kalyos`, `inter-projets`, et
une priorité P0 / P1 / P2. (Ce projet : étiquette `resilia`.)

**Règles :**

- Seul Fable crée les cartes de premier niveau. Chaque Opus peut créer des sous-cartes dans son propre projet.
- Un Opus ne déplace que les cartes de son étiquette.
- Après chaque lot mergé, Opus commente la carte avec ce format :

```
**Lot :** <nom>  |  **PR :** <lien>  |  **CI :** verte
**Fait :** <1-3 lignes>
**Reste :** <1-2 lignes>
**Question pour Fable :** <ou « aucune »>
```

- Fable répond en commentaire, en commençant par `DÉCISION :` ou `PRIORITÉ :`. Avant chaque nouveau lot, Opus relit les commentaires de ses cartes.
- Une carte en « Bloqué : humain » porte une question fermée, avec 2 ou 3 options et une recommandation, pour qu'Erwann réponde en une ligne depuis son téléphone.
- Toutes les 6 h, Fable publie sur une carte `Point d'étape` un résumé : avancement par projet en %, risques, réaffectations.

**Plan B (si le connecteur Orqea manque dans Claude Code web) :** chaque repo
tient un `STATUS.md` au même format. Fable le lit sur GitHub et répond dans
`DECISIONS.md`.

## Règles communes

Ces règles s'appliquent aux 4 projets et sont recopiées dans chaque `CLAUDE.md`.

**Qualité**

- TypeScript strict partout où c'est possible. Pas de `any` sans commentaire justificatif.
- Chaque lot livre ses tests : unitaires pour la logique, e2e (Playwright) pour les parcours clés.
- La CI GitHub Actions est obligatoire : lint, tests, build. On ne merge jamais avec une CI rouge.
- Commits conventionnels (`feat:`, `fix:`, `test:`, `docs:`). Une PR par lot.
- Un README à jour à chaque fin de jalon : installation, variables d'environnement, déploiement.

**Sécurité**

- Aucun secret dans le code. Uniquement des `.env.example` et les secrets du déploiement.
- Toutes les entrées sont validées côté serveur (zod ou équivalent), les requêtes sont paramétrées et les routes sensibles ont un rate limiting.
- Mots de passe hachés (argon2 ou bcrypt), sessions sécurisées, contrôle d'accès vérifié côté serveur.
- Les clés d'API IA restent côté serveur, avec un quota par utilisateur.

**RGPD**

- Données personnelles minimales, consentement explicite, export et suppression du compte disponibles.
- Les CV et documents importés sont chiffrés au repos. On ne s'en sert jamais pour entraîner un modèle sans accord explicite.
- Mentions légales, politique de confidentialité et CGU/CGV sur chaque produit public.

**Compatibilité**

- Cibles : les navigateurs des 5 dernières années (Chrome, Edge, Firefox, Safari), avec un mode dégradé au-delà.
- Toute 3D ou animation lourde détecte les capacités (WebGL, FPS, `prefers-reduced-motion`) et bascule en version légère.
- Responsive mobile obligatoire. Accessibilité : contrastes AA, navigation clavier.

**Exécution**

- Tout tourne dans le cloud (sessions Claude Code web, CI, hébergeurs). Rien ne dépend du PC d'Erwann.
- Le déploiement suit ce qu'utilise déjà chaque repo. À défaut, Fable choisit et l'inscrit dans Orqea.

## Backlog RÉSILIA

Cartes [P3] étiquette `resilia` dans le tableau Orqea « Chantier 48h ».

| Prio | Lot |
|---|---|
| P0 | Import de relevés CSV (formats des principales banques françaises) et PDF ; parsing testé sur des relevés FICTIFS générés. |
| P0 | Détection des paiements récurrents : abonnements, hausses de prix, doublons, essais gratuits devenus payants, score de confiance. |
| P0 | Tableau de bord : coût mensuel et annuel par abonnement, économies possibles. |
| P0 | Générateur de lettre de résiliation ; loi applicable citée seulement si elle est connue avec certitude, sinon « À vérifier ». |
| P0 | Confidentialité forte : traitement dans le navigateur de préférence, sinon suppression immédiate après analyse ; aucune donnée bancaire stockée ni envoyée à un tiers sans consentement ; aucun numéro de compte affiché en clair. |
| P0 | Mentions légales et politique de confidentialité. |
| P1 | Rappels avant renouvellement, export PDF du bilan. |
| P0 | [Démo] script Playwright `demo/demo.spec.ts` : vidéo 1280×720 + captures de chaque page et état (vide, rempli, erreur, mobile), avec des relevés FICTIFS uniquement ; workflow GitHub Actions « demo » qui publie l'artifact ; `demo/DEMO.md` avec captures et une liste honnête « Ce qui ne marche pas encore ». |

**Ordre :** toutes les P0 jusqu'à un produit démontrable, puis la démo, puis les P1.

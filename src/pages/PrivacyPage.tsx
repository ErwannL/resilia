
export function PrivacyPage() {
  return (
    <section className="legal-page">
      <header className="page-head reveal">
        <span className="kicker">Vos données</span>
        <h1>Confidentialité</h1>
      <p className="lead">
        RÉSILIA fonctionne entièrement dans votre navigateur. Vos relevés bancaires ne quittent jamais votre appareil.
      </p>
      </header>
      <div className="prose glass reveal d1">
      <h2>Traitement 100 % local</h2>
      <p>
        L’import (CSV ou PDF), la lecture des relevés, la détection des abonnements et la génération des lettres sont
        exécutés par du code qui tourne dans votre navigateur. Aucun serveur ne reçoit vos fichiers ni leur contenu.
      </p>

      <h2>Aucune donnée transmise</h2>
      <p>
        L’application n’envoie aucune donnée personnelle ou bancaire à l’éditeur ni à un tiers. Elle ne charge aucun
        service externe (pas d’outil de mesure d’audience, pas de police ou de script tiers). Les numéros de compte sont
        masqués à l’affichage.
      </p>

      <h2>Aucun cookie, aucun traceur</h2>
      <p>
        RÉSILIA ne dépose aucun cookie et aucun traceur, et n’utilise ni <code>localStorage</code> ni{' '}
        <code>sessionStorage</code>. La base de données du navigateur (IndexedDB) n’est utilisée que pour le coffre
        local décrit ci-dessous, et seulement si vous l’activez. Aucun bandeau de consentement aux cookies n’est donc
        nécessaire.
      </p>

      <h2>Par défaut, rien n’est stocké</h2>
      <p>
        Sans action de votre part, les transactions et les résultats de détection restent uniquement en mémoire vive,
        le temps de votre visite. Ils sont effacés dès que vous fermez ou rechargez l’onglet. Les lettres que vous
        téléchargez ou imprimez sont enregistrées par vous, sur votre appareil, et ne sont pas conservées par
        l’application.
      </p>

      <h2>Coffre local chiffré (facultatif)</h2>
      <p>
        Après une analyse, vous pouvez choisir de la garder sur cet appareil pour ne pas réimporter votre relevé à
        chaque visite. Cette option n’est jamais activée par défaut : elle exige votre consentement explicite (case à
        cocher) et le choix d’une phrase secrète.
      </p>
      <ul>
        <li>
          Vos transactions et votre liste « à résilier » sont chiffrées dans votre navigateur (AES-GCM 256, clé dérivée
          de votre phrase par PBKDF2-SHA256, 600 000 itérations) avant d’être écrites dans IndexedDB. Rien n’est
          stocké en clair et rien n’est envoyé.
        </li>
        <li>La phrase secrète n’est jamais stockée ni transmise.</li>
        <li>
          Si vous perdez la phrase, les données sont irrécupérables : personne, pas même l’éditeur, ne peut les
          déchiffrer. Il suffit alors de supprimer le coffre et de réimporter votre relevé.
        </li>
        <li>
          Vous pouvez supprimer le coffre à tout moment (bouton « Supprimer le coffre », ou « Effacer les données »
          puis confirmation). Le coffre reste propre à ce navigateur : il n’est pas synchronisé entre appareils.
        </li>
        <li>
          Sur un ordinateur partagé, ne l’activez pas, ou supprimez-le en partant. Un coffre chiffré avec une phrase
          faible peut être deviné : choisissez une phrase longue.
        </li>
      </ul>

      <h2>Politique de sécurité du contenu (CSP)</h2>
      <p>
        La page déclare une politique de sécurité du contenu qui limite les connexions réseau et le chargement de code
        à sa propre origine, pour empêcher l’envoi de données vers un site tiers.
      </p>

      <h2>Vos droits (RGPD)</h2>
      <p>
        L’éditeur ne collecte aucune donnée vous concernant : il n’y a donc rien à consulter, rectifier ou supprimer
        chez lui. Vous disposez néanmoins des droits prévus par le RGPD (accès, rectification, effacement, opposition,
        limitation, portabilité). Pour toute question, écrivez à l’éditeur (voir les{' '}
        <a href="#/mentions-legales">mentions légales</a>). Vous pouvez aussi saisir la CNIL :{' '}
        <a href="https://www.cnil.fr" rel="noopener noreferrer">cnil.fr</a>.
      </p>

      <h2>Hébergement</h2>
      <p>
        Le site est servi par : <span className="todo">[À compléter]</span>. L’hébergeur peut voir les journaux
        techniques habituels de connexion (par exemple l’adresse IP) quand vous chargez la page ; il ne reçoit pas le
        contenu de vos relevés.
      </p>

      <h2>Contact</h2>
      <p>
        Responsable du traitement et contact : <span className="todo">[À compléter par l’éditeur]</span>.
      </p>
    </div>
    </section>
  );
}

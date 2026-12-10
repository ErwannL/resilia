
const TODO = '[À compléter par l’éditeur]';

export function LegalNoticePage() {
  return (
    <section className="legal-page">
      <header className="page-head reveal">
        <span className="kicker">Informations légales</span>
        <h1>Mentions légales</h1>
      <p className="disclaimer" role="note">
        Les champs ci-dessous doivent être complétés par l’éditeur avant toute mise en ligne publique.
      </p>
      </header>
      <div className="prose glass reveal d1">
      <h2>Éditeur du site</h2>
      <ul>
        <li>Nom ou raison sociale : <span className="todo">{TODO}</span></li>
        <li>Forme juridique et capital (le cas échéant) : <span className="todo">{TODO}</span></li>
        <li>Adresse : <span className="todo">{TODO}</span></li>
        <li>Numéro d’immatriculation (SIRET / RCS, le cas échéant) : <span className="todo">{TODO}</span></li>
        <li>Directeur ou directrice de la publication : <span className="todo">{TODO}</span></li>
      </ul>

      <h2>Hébergeur</h2>
      <ul>
        <li>Nom : <span className="todo">{TODO}</span></li>
        <li>Adresse : <span className="todo">{TODO}</span></li>
        <li>Contact : <span className="todo">{TODO}</span></li>
      </ul>

      <h2>Contact</h2>
      <ul>
        <li>Adresse électronique : <span className="todo">{TODO}</span></li>
        <li>Téléphone (facultatif) : <span className="todo">{TODO}</span></li>
      </ul>

      <h2>Données personnelles</h2>
      <p>
        Voir la <a href="#/confidentialite">politique de confidentialité</a>.
      </p>

      <h2>Avertissement</h2>
      <p>
        RÉSILIA est un outil d’aide. Les lettres générées sont des modèles : <strong>ce modèle n’est pas un conseil
        juridique</strong>. Vérifiez toujours les conditions de votre contrat.
      </p>
    </div>
    </section>
  );
}

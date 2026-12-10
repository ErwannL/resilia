import { LogoMark } from './Logo';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p className="footer-word" aria-hidden="true">
        RÉSILIA
      </p>
      <p>
        <span className="brand" style={{ fontSize: '.9rem' }}>
          <LogoMark />
        </span>{' '}
        Vos relevés sont traités dans votre navigateur : aucune donnée n’est envoyée.
      </p>
      <nav aria-label="Informations légales">
        <ul className="footer-links">
          <li>
            <a href="#/mentions-legales">Mentions légales</a>
          </li>
          <li>
            <a href="#/confidentialite">Politique de confidentialité</a>
          </li>
        </ul>
      </nav>
    </footer>
  );
}

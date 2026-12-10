interface Props {
  onClear: () => void;
}

export function PrivacyBanner({ onClear }: Props) {
  return (
    <aside className="privacy-banner" aria-label="Confidentialité">
      <p>
        <span className="pulse" aria-hidden="true" />
        Vos relevés restent dans votre navigateur. Rien n’est envoyé ni stocké.
      </p>
      <button type="button" className="button secondary small-button" onClick={onClear}>
        Effacer les données
      </button>
    </aside>
  );
}

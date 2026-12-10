import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { Transaction } from '../lib/import';
import {
  deleteVault,
  hasVault,
  MIN_PASSPHRASE_LENGTH,
  openVault,
  passphraseStrength,
  saveVault,
  VaultError,
  type VaultPayload,
} from '../lib/vault';

interface Props {
  transactions: Transaction[] | null;
  toCancel: ReadonlySet<string>;
  /** Appelé avec le contenu déchiffré quand l’utilisateur ouvre le coffre. */
  onRestore: (payload: VaultPayload) => void;
  /** Un coffre existe-t-il ? (état partagé avec l’application). */
  present: boolean;
  onPresence: (present: boolean) => void;
  /** Demande de suppression en cours (depuis ce panneau ou « Effacer les données »). */
  deletePrompt: boolean;
  onDeletePrompt: (open: boolean) => void;
}

const errorMessage = (e: unknown): string =>
  e instanceof VaultError ? e.message : 'Une erreur est survenue avec le coffre. Réessayez.';

/**
 * Coffre local OPTIONNEL : rien n’est écrit sans consentement explicite, et seulement chiffré
 * (phrase secrète jamais stockée).
 */
export function VaultPanel({ transactions, toCancel, onRestore, present, onPresence, deletePrompt, onDeletePrompt }: Props) {
  const ids = useId();
  const [consent, setConsent] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [openPhrase, setOpenPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const checked = useRef(false);

  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    void hasVault().then(onPresence);
  }, [onPresence]);

  const strength = passphraseStrength(phrase);
  const canSave = consent && phrase.length >= MIN_PASSPHRASE_LENGTH && phrase === confirm && !busy;

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!transactions || !canSave) return;
    setBusy(true);
    setMessage(null);
    try {
      await saveVault({ transactions, toCancel: [...toCancel] }, phrase);
      setPhrase('');
      setConfirm('');
      setConsent(false);
      onPresence(true);
      setMessage({ kind: 'ok', text: 'Analyse chiffrée et enregistrée sur cet appareil.' });
    } catch (err) {
      setMessage({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function onOpen(e: FormEvent) {
    e.preventDefault();
    if (!openPhrase || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const payload = await openVault(openPhrase);
      setOpenPhrase('');
      onRestore(payload);
      setMessage({ kind: 'ok', text: 'Coffre ouvert : vos transactions sont de retour.' });
    } catch (err) {
      setMessage({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    setBusy(true);
    try {
      await deleteVault();
      onPresence(false);
      onDeletePrompt(false);
      setMessage({ kind: 'ok', text: 'Coffre supprimé de cet appareil.' });
    } catch (err) {
      setMessage({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  const status = (
    <p role={message?.kind === 'error' ? 'alert' : 'status'} aria-live="polite" className={`vault-status ${message?.kind ?? ''}`}>
      {message?.text}
    </p>
  );

  const deleteBox = present && deletePrompt && (
    <div className="vault-confirm" role="group" aria-label="Confirmer la suppression du coffre">
      <p>Supprimer aussi le coffre chiffré enregistré sur cet appareil ? Cette action est définitive.</p>
      <div className="vault-actions">
        <button type="button" className="button" onClick={() => void onDelete()} disabled={busy}>
          Oui, supprimer le coffre
        </button>
        <button type="button" className="button ghost" onClick={() => onDeletePrompt(false)}>
          Non, le garder
        </button>
      </div>
    </div>
  );

  if (present) {
    return (
      <section className="vault glass" aria-label="Coffre local chiffré">
        <div className="vault-bar">
          <p className="vault-title">
            <LockIcon />
            <span>
              <span className="kicker">Coffre local</span>
              Une analyse chiffrée est enregistrée sur cet appareil.
            </span>
          </p>
          {!transactions && (
            <form className="vault-actions" onSubmit={(e) => void onOpen(e)}>
              <div className="field">
                <label htmlFor={`${ids}-open`}>Phrase secrète du coffre</label>
                <input
                  id={`${ids}-open`}
                  type="password"
                  autoComplete="current-password"
                  value={openPhrase}
                  onChange={(e) => setOpenPhrase(e.target.value)}
                />
              </div>
              <button type="submit" className="button" disabled={busy || !openPhrase}>
                {busy ? 'Déchiffrement…' : 'Ouvrir'}
              </button>
              <button type="button" className="button ghost" onClick={() => onDeletePrompt(true)} disabled={busy}>
                Supprimer le coffre
              </button>
            </form>
          )}
          {transactions && !deletePrompt && (
            <button type="button" className="button ghost" onClick={() => onDeletePrompt(true)} disabled={busy}>
              Supprimer le coffre
            </button>
          )}
        </div>
        {deleteBox}
        {status}
      </section>
    );
  }

  if (!transactions) return <div aria-live="polite">{message && status}</div>;

  return (
    <section className="vault glass" aria-label="Coffre local chiffré">
      <details>
        <summary>
          <LockIcon />
          <span>
            <span className="kicker">Coffre local (facultatif)</span>
            <h2>Garder cette analyse sur cet appareil ?</h2>
          </span>
          <span className="vault-toggle" aria-hidden="true">
            Configurer
          </span>
        </summary>
        <p className="muted vault-intro">
          Par défaut, rien n’est stocké : tout disparaît au rechargement. Si vous le souhaitez, l’analyse peut être
          enregistrée chiffrée (AES-256) dans ce navigateur. La phrase secrète n’est jamais stockée : si vous la perdez,
          les données sont irrécupérables.
        </p>
        <form className="vault-form" onSubmit={(e) => void onSave(e)}>
          <div className="field checkbox vault-consent">
            <input id={`${ids}-consent`} type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <label htmlFor={`${ids}-consent`}>
              J’accepte que mes transactions soient enregistrées, chiffrées, dans ce navigateur
            </label>
          </div>
          <div className="field">
            <label htmlFor={`${ids}-phrase`}>Phrase secrète (au moins {MIN_PASSPHRASE_LENGTH} caractères)</label>
            <input
              id={`${ids}-phrase`}
              type="password"
              autoComplete="new-password"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              aria-describedby={`${ids}-strength`}
            />
            <p id={`${ids}-strength`} className={`strength s${strength.score}`} aria-live="polite">
              {phrase ? `Solidité : ${strength.label}` : '\u00a0'}
            </p>
          </div>
          <div className="field">
            <label htmlFor={`${ids}-confirm`}>Confirmer la phrase secrète</label>
            <input
              id={`${ids}-confirm`}
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <p className="strength s0" role={confirm && phrase !== confirm ? 'alert' : undefined}>
              {confirm && phrase !== confirm ? 'Les deux phrases ne sont pas identiques.' : '\u00a0'}
            </p>
          </div>
          <div className="vault-submit">
            <button type="submit" className="button" disabled={!canSave}>
              {busy ? 'Chiffrement…' : 'Chiffrer et enregistrer'}
            </button>
          </div>
        </form>
      </details>
      {status}
    </section>
  );
}

function LockIcon() {
  return (
    <svg className="vault-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="15.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

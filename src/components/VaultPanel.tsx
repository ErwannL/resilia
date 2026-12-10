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
    <p role={message?.kind === 'error' ? 'alert' : 'status'} aria-live="polite" className="muted">
      {message?.text}
    </p>
  );

  const deleteBox = present && deletePrompt && (
    <div role="group" aria-label="Confirmer la suppression du coffre">
      <p>Supprimer aussi le coffre chiffré enregistré sur cet appareil ? Cette action est définitive.</p>
      <button type="button" className="button" onClick={() => void onDelete()} disabled={busy}>
        Oui, supprimer le coffre
      </button>{' '}
      <button type="button" className="button ghost" onClick={() => onDeletePrompt(false)}>
        Non, le garder
      </button>
    </div>
  );

  if (present) {
    return (
      <section className="glass" aria-label="Coffre local chiffré" style={{ margin: '1rem auto', maxWidth: '60rem', padding: '1rem 1.25rem' }}>
        <span className="kicker">Coffre local</span>
        <p>Une analyse chiffrée est enregistrée sur cet appareil.</p>
        {!transactions && (
          <form onSubmit={(e) => void onOpen(e)}>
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
              Ouvrir
            </button>{' '}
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
        {deleteBox}
        {status}
      </section>
    );
  }

  if (!transactions) return <div aria-live="polite">{message && status}</div>;

  return (
    <section className="glass" aria-label="Coffre local chiffré" style={{ margin: '1rem auto', maxWidth: '60rem', padding: '1rem 1.25rem' }}>
      <span className="kicker">Coffre local (facultatif)</span>
      <h2>Garder cette analyse sur cet appareil ?</h2>
      <p className="muted">
        Par défaut, rien n’est stocké : tout disparaît au rechargement. Si vous le souhaitez, l’analyse peut être
        enregistrée chiffrée dans ce navigateur. La phrase secrète n’est jamais stockée : si vous la perdez, les données
        sont irrécupérables.
      </p>
      <form onSubmit={(e) => void onSave(e)}>
        <div className="field checkbox">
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
          <p id={`${ids}-strength`} className="muted" aria-live="polite">
            {phrase ? `Solidité : ${strength.label}` : ' '}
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
          {confirm && phrase !== confirm && (
            <p role="alert" className="muted">
              Les deux phrases ne sont pas identiques.
            </p>
          )}
        </div>
        <button type="submit" className="button" disabled={!canSave}>
          Chiffrer et enregistrer
        </button>
      </form>
      {status}
    </section>
  );
}

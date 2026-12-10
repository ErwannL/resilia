import { useMemo, useState } from 'react';
import {
  buildLetter, buildMailto, CONTRACT_TYPE_LABELS, CONTRACT_TYPES, DISCLAIMER, LEGAL_BY_TYPE, LetterInputError, mailtoSubject,
  type ContractType,
} from '../lib/letter';
import { MIN_CONFIDENCE } from '../lib/detect/types';
import { useHashParams } from '../router';
import { useDetection } from '../state/DetectionContext';

const OTHER = '__autre__';

export function LetterPage() {
  const params = useHashParams();
  const detection = useDetection();
  const merchants = useMemo(
    () => (detection?.subscriptions ?? []).filter((s) => s.confidence >= MIN_CONFIDENCE).map((s) => s.merchant),
    [detection],
  );
  const queryMerchant = params.get('merchant') ?? '';

  // Saisie de l'utilisateur ; tant qu'elle est vide, on retombe sur ?merchant=.
  const [typedMerchant, setTypedMerchant] = useState<string | null>(null);
  const [selectOther, setSelectOther] = useState(false);
  const merchant = typedMerchant ?? queryMerchant;
  const useSelect = merchants.length > 0;
  const selectValue = !selectOther && merchants.includes(merchant) ? merchant : OTHER;

  const [fullName, setFullName] = useState('');
  const [address, setAddress] = useState('');
  const [customerRef, setCustomerRef] = useState('');
  const [serviceAddress, setServiceAddress] = useState('');
  const [serviceEmail, setServiceEmail] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [reason, setReason] = useState('');
  const [contractType, setContractType] = useState<ContractType>('other');
  const [tacitRenewal, setTacitRenewal] = useState(false);
  const [letter, setLetter] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState('');

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('');
    try {
      setLetter(buildLetter({ merchant, fullName, address, customerRef, serviceAddress, effectiveDate, reason, contractType, tacitRenewal }));
      setErrors([]);
      // Sur petit écran, l'aperçu est sous le formulaire : on l'amène à l'écran.
      if (window.matchMedia('(max-width: 60rem)').matches) {
        requestAnimationFrame(() => document.getElementById('letter-title')?.scrollIntoView({ block: 'start' }));
      }
    } catch (err) {
      setLetter(null);
      setErrors(err instanceof LetterInputError ? err.errors : ['Erreur inattendue.']);
    }
  }

  async function copy() {
    if (!letter) return;
    try {
      await navigator.clipboard.writeText(letter);
      setStatus('Lettre copiée dans le presse-papiers.');
    } catch {
      setStatus('Copie impossible : sélectionnez le texte et copiez-le manuellement.');
    }
  }

  function download() {
    if (!letter) return;
    const url = URL.createObjectURL(new Blob([letter], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lettre-resiliation.txt';
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Fichier lettre-resiliation.txt téléchargé.');
  }

  async function downloadPdf() {
    if (!letter) return;
    setStatus('Génération du PDF…');
    try {
      const { buildLetterPdf } = await import('../lib/letter/pdf');
      const bytes = await buildLetterPdf(letter, { title: `Résiliation - ${merchant.trim()}` });
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lettre-resiliation.pdf';
      a.click();
      URL.revokeObjectURL(url);
      setStatus('Fichier lettre-resiliation.pdf téléchargé.');
    } catch {
      setStatus('Export PDF impossible dans ce navigateur : utilisez « Imprimer » puis « Enregistrer au format PDF ».');
    }
  }

  const mailto = useMemo(
    () => (letter ? buildMailto({ to: serviceEmail, subject: mailtoSubject(merchant, customerRef), body: letter }) : null),
    [letter, serviceEmail, merchant, customerRef],
  );

  return (
    <section className="letter-page">
      <header className="page-head reveal">
        <span className="kicker">Générateur local</span>
        <h1>Lettre de résiliation</h1>
        <p className="lead">Remplissez le formulaire : la lettre est générée dans votre navigateur. Rien n’est envoyé.</p>
        <p className="disclaimer" role="note">
          <strong>{DISCLAIMER}</strong> Vérifiez les conditions de votre contrat avant l’envoi.
        </p>
      </header>

      <div className="letter-layout">
      <form className="letter-form glass reveal d1" onSubmit={onSubmit} noValidate>
        {useSelect && (
          <div className="field">
            <label htmlFor="l-merchant-select">Abonnement détecté</label>
            <select
              id="l-merchant-select"
              value={selectValue}
              onChange={(e) => {
                const v = e.target.value;
                setSelectOther(v === OTHER);
                setTypedMerchant(v === OTHER ? '' : v);
              }}
            >
              {merchants.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
              <option value={OTHER}>Autre (saisie libre)</option>
            </select>
          </div>
        )}
        {(!useSelect || selectValue === OTHER) && (
          <div className="field">
            <label htmlFor="l-merchant">Nom du professionnel (marchand)</label>
            <input id="l-merchant" value={merchant} onChange={(e) => setTypedMerchant(e.target.value)} autoComplete="off" />
          </div>
        )}
        <div className="field">
          <label htmlFor="l-type">Type de contrat</label>
          <select
            id="l-type"
            value={contractType}
            onChange={(e) => setContractType(e.target.value as ContractType)}
            aria-describedby="l-type-legal"
          >
            {CONTRACT_TYPES.map((t) => (
              <option key={t} value={t}>{CONTRACT_TYPE_LABELS[t]}</option>
            ))}
          </select>
          <LegalHint type={contractType} />
        </div>
        <div className="field checkbox">
          <input id="l-tacite" type="checkbox" checked={tacitRenewal} onChange={(e) => setTacitRenewal(e.target.checked)} />
          <label htmlFor="l-tacite">Le contrat est à reconduction tacite</label>
        </div>
        <div className="field">
          <label htmlFor="l-name">Votre nom et prénom</label>
          <input id="l-name" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="l-address">Votre adresse</label>
          <textarea id="l-address" rows={3} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" />
        </div>
        <div className="field">
          <label htmlFor="l-ref">N° client ou contrat (optionnel)</label>
          <input id="l-ref" value={customerRef} onChange={(e) => setCustomerRef(e.target.value)} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="l-service">Adresse du service résiliation (optionnel)</label>
          <textarea id="l-service" rows={3} value={serviceAddress} onChange={(e) => setServiceAddress(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="l-email">E-mail du service client (optionnel)</label>
          <input
            id="l-email"
            type="email"
            value={serviceEmail}
            onChange={(e) => setServiceEmail(e.target.value)}
            autoComplete="off"
            aria-describedby="l-email-help"
          />
          <p id="l-email-help" className="muted small">
            Sert uniquement à pré-remplir votre application de messagerie ; RÉSILIA n’envoie rien.
          </p>
        </div>
        <div className="field">
          <label htmlFor="l-date">Date d’effet</label>
          <input id="l-date" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="l-reason">Motif (optionnel)</label>
          <textarea id="l-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>

        {errors.length > 0 && (
          <div className="error" role="alert">
            <p>Veuillez corriger :</p>
            <ul>
              {errors.map((er) => (
                <li key={er}>{er}</li>
              ))}
            </ul>
          </div>
        )}
        <button type="submit" className="button">Générer la lettre</button>
      </form>

      <div className="letter-preview reveal d2">
      {letter ? (
        <section className="letter-result" aria-labelledby="letter-title">
          <h2 id="letter-title">Votre lettre</h2>
          <div className="paper" key={letter}>
            <pre className="letter-text" aria-label="Texte de la lettre">{letter}</pre>
            <p className="disclaimer print-only">{DISCLAIMER}</p>
          </div>
          <div className="letter-actions">
            <button type="button" className="button" onClick={copy}>Copier</button>
            <button type="button" className="button ghost" onClick={() => void downloadPdf()}>Télécharger (PDF)</button>
            <button type="button" className="button ghost" onClick={download}>Télécharger (.txt)</button>
            {mailto && <a className="button ghost" href={mailto.href}>Préparer un e-mail</a>}
            <button type="button" className="button ghost" onClick={() => window.print()}>Imprimer</button>
          </div>
          <p className="status" role="status">{status}</p>
          {mailto?.truncated && (
            <p className="muted small" role="note" data-testid="mailto-trop-long">
              La lettre est trop longue pour un lien e-mail : le corps a été raccourci. Copiez la lettre complète ou joignez le PDF.
            </p>
          )}
          {mailto?.invalidAddress && (
            <p className="muted small" role="note">L’adresse e-mail saisie n’a pas l’air valide : elle n’a pas été ajoutée au message.</p>
          )}
          <p className="muted small" data-testid="conseil-preuve">
            Conseil pratique (non juridique) : pour garder une preuve, envoyez la lettre en recommandé avec accusé de réception ou
            utilisez l’espace de résiliation en ligne du professionnel.
          </p>
        </section>
      ) : (
        <div className="paper-empty">
          <p>
            Votre lettre apparaîtra ici, prête à copier, télécharger ou imprimer.
            <br />
            <span className="muted small">La base légale n’est citée que lorsqu’elle est certaine ; sinon : « À vérifier ».</span>
          </p>
        </div>
      )}
      </div>
      </div>
    </section>
  );
}

/** Base légale citée pour le type choisi, avec sa source officielle ; sinon « À vérifier ». */
function LegalHint({ type }: { type: ContractType }) {
  const basis = LEGAL_BY_TYPE[type];
  if (!basis.certain) {
    return (
      <p id="l-type-legal" className="legal-hint unsure">
        Base légale : <strong>À vérifier</strong>. Aucun texte n’a pu être confirmé sur une source officielle pour ce type
        de contrat : la lettre n’en cite donc aucun.
      </p>
    );
  }
  const article = basis.citation.split(' (')[0];
  return (
    <p id="l-type-legal" className="legal-hint">
      Base légale citée : {article}.{' '}
      <a href={basis.source} target="_blank" rel="noopener noreferrer">
        Vérifier sur la source officielle<span className="sr-only"> (nouvel onglet)</span>
      </a>
    </p>
  );
}

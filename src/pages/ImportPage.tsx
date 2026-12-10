import { useId, useState, type DragEvent } from 'react';
import { importFiles, ImportError, type ImportProgress, type Transaction } from '../lib/import';
import { TransactionList } from '../components/TransactionList';
import { DetectedSubscriptions } from '../components/DetectedSubscriptions';
import { HeroThreads } from '../components/HeroThreads';
import { useDetection } from '../state/DetectionContext';
import { computeTotals, formatEuro } from '../lib/dashboard';

interface Props {
  transactions: Transaction[] | null;
  onTransactions: (t: Transaction[] | null) => void;
  /** Efface tout (transactions, coches « à résilier ») et propose de supprimer le coffre s’il existe. */
  onClear: () => void;
}

type Status =
  | { kind: 'idle' }
  | { kind: 'loading'; progress: ImportProgress | null }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; profileName: string };

const FALLBACK_ERROR = 'Ce fichier est illisible. Vérifiez qu’il s’agit bien d’un relevé .csv, .pdf ou d’une photo (.jpg, .png, .webp).';

export function ImportPage({ transactions, onTransactions, onClear }: Props) {
  const inputId = useId();
  const [status, setStatus] = useState<Status>(transactions ? { kind: 'ok', profileName: '' } : { kind: 'idle' });
  const detection = useDetection();
  const [dragging, setDragging] = useState(false);

  async function handleFiles(list: FileList | File[] | null | undefined) {
    const files = list ? Array.from(list) : [];
    if (files.length === 0) return;
    setStatus({ kind: 'loading', progress: null });
    try {
      const res = await importFiles(files, { onProgress: (progress) => setStatus({ kind: 'loading', progress }) });
      onTransactions(res.transactions);
      setStatus({ kind: 'ok', profileName: res.profileName });
      window.scrollTo({ top: 0 });
    } catch (e) {
      onTransactions(null);
      setStatus({ kind: 'error', message: e instanceof ImportError ? e.message : FALLBACK_ERROR });
    }
  }

  async function trySample() {
    setStatus({ kind: 'loading', progress: null });
    try {
      const { buildSampleTransactions } = await import('../lib/fixtures/sample');
      onTransactions(buildSampleTransactions());
      setStatus({ kind: 'ok', profileName: 'relevé fictif de démonstration' });
      window.scrollTo({ top: 0 });
    } catch {
      setStatus({ kind: 'error', message: 'Impossible de charger le relevé fictif.' });
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void handleFiles(e.dataTransfer.files);
  }

  const hasData = Boolean(transactions && status.kind !== 'error');
  const totals = detection ? computeTotals(detection) : null;

  const portal = (
    <div className="portal reveal d2">
      <div
        className={`dropzone${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <span className="drop-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 16V4M6 10l6-6 6 6" />
            <path d="M4 20h16" />
          </svg>
        </span>
        <h2>Importez votre relevé bancaire</h2>
        <p>Glissez-déposez un ou plusieurs relevés ici.</p>
        <div className="drop-actions">
          <input
            id={inputId}
            className="file-input"
            type="file"
            multiple
            accept=".csv,.xls,.xlsx,.pdf,.jpg,.jpeg,.png,.webp,text/csv,application/pdf,image/*"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <label htmlFor={inputId} className="button">
            Choisir un fichier (.csv, .pdf ou photo)
          </label>
          <button type="button" className="button ghost" onClick={() => void trySample()}>
            Essayer avec un relevé fictif
          </button>
        </div>
        <p className="formats">CSV · BNP · Société Générale · Crédit Agricole · LCL · BoursoBank · Crédit Mutuel / CIC · La Banque Postale · Caisse d’Épargne / Banque Populaire · Fortuneo · Revolut · PDF texte · PDF scanné · photo (OCR)</p>
      </div>
    </div>
  );

  const feedback = (
    <>
      <div aria-live="polite" className="status">
        {status.kind === 'loading' && (
          <>
            <p>{status.progress?.stage ?? 'Lecture du fichier…'}</p>
            {status.progress && (
              <progress
                max={100}
                value={Math.round(status.progress.ratio * 100)}
                aria-label="Progression de la lecture optique"
              />
            )}
          </>
        )}
        {status.kind === 'ok' && transactions && (
          <p>
            {transactions.length} transactions importées{status.profileName ? ` (${status.profileName})` : ''}.
          </p>
        )}
      </div>
      {status.kind === 'error' && (
        <p role="alert" className="error">
          {status.message}
        </p>
      )}
    </>
  );

  if (hasData && transactions) {
    return (
      <section aria-labelledby="resultat-titre">
        <header className="page-head reveal">
          <span className="kicker">Analyse terminée · 100 % dans votre navigateur</span>
          <h1 id="resultat-titre">Voici où part votre argent.</h1>
        </header>

        {totals && (
          <div className="result-hero glass spot reveal d1">
            <div>
              <span className="kicker">Abonnements détectés, par an</span>
              <p className="big figure">
                {formatEuro(totals.yearly)}
                <small> /an</small>
              </p>
              <p className="muted">
                Soit {formatEuro(totals.monthly)} par mois, prélevés en silence.
              </p>
            </div>
            <div className="side">
              <a className="button" href="#/tableau">
                Voir le tableau de bord <span className="arrow" aria-hidden="true">→</span>
              </a>
              <a className="button ghost" href="#/lettre">
                Rédiger une lettre de résiliation
              </a>
            </div>
          </div>
        )}

        {feedback}
        {detection && <DetectedSubscriptions result={detection} />}

        <section className="section" aria-labelledby="tx-titre">
          <div className="section-head">
            <span className="kicker">Données lues</span>
            <h2 id="tx-titre">Vos transactions</h2>
            <p className="muted">Les numéros de compte et de carte sont masqués dès la lecture du fichier.</p>
          </div>
          <TransactionList transactions={transactions} />
          <div className="cta-row">
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                onClear();
                setStatus({ kind: 'idle' });
              }}
            >
              Effacer les données
            </button>
          </div>
        </section>

        <section className="section" aria-label="Importer un autre relevé">
          {portal}
        </section>
      </section>
    );
  }

  return (
    <>
      <section className="hero" aria-labelledby="hero-titre">
        <div>
          <span className="eyebrow reveal">
            <span className="pulse" aria-hidden="true" /> Détecteur d’abonnements fantômes · 100 % local
          </span>
          <h1 id="hero-titre" className="reveal d1">
            Coupez les <span className="gradient-text">fils</span> qui vident votre compte.
          </h1>
          <p className="lead reveal d2">
            Abonnements oubliés, hausses de prix silencieuses, doublons, essais gratuits devenus payants : RÉSILIA lit
            votre relevé bancaire, débusque chaque prélèvement récurrent et vous aide à résilier. Le fichier ne quitte
            jamais votre navigateur.
          </p>
          {portal}
          {feedback}
        </div>
        <div className="hero-visual reveal d3">
          <HeroThreads />
        </div>
      </section>

      <section className="section" aria-labelledby="detecte-titre">
        <div className="section-head on-scroll">
          <span className="kicker">Ce que RÉSILIA repère</span>
          <h2 id="detecte-titre">Les fuites qu’on ne voit plus.</h2>
          <p className="lead">
            Chaque prélèvement est regroupé par marchand, sa périodicité est calculée, et un score de confiance explique
            pourquoi il est retenu.
          </p>
        </div>
        <div className="bento">
          <article className="tile tile-wide glass spot on-scroll">
            <div className="tile-visual" aria-hidden="true">
              <div className="price-jump">
                <span style={{ height: '42%' }} />
                <span style={{ height: '42%' }} />
                <span style={{ height: '42%' }} />
                <span className="up" style={{ height: '78%' }} />
                <span className="up" style={{ height: '78%' }} />
              </div>
              <div className="price-legend">
                <span>13,49 €</span>
                <span className="up">15,99 € · +18,5 %</span>
              </div>
            </div>
            <div>
              <h3>Hausses de prix silencieuses</h3>
              <p>Le même service, un montant qui grimpe sans prévenir : l’ancien et le nouveau prix, et le surcoût sur un an.</p>
            </div>
          </article>
          <article className="tile tile-narrow glass spot on-scroll">
            <div className="tile-visual dup-pair" aria-hidden="true">
              <div>
                <span>12/11</span>
                <span>10,99 €</span>
              </div>
              <div>
                <span>12/11</span>
                <span>10,99 €</span>
              </div>
            </div>
            <div>
              <h3>Doublons</h3>
              <p>Deux prélèvements identiques à quelques jours d’écart.</p>
            </div>
          </article>
          <article className="tile tile-mid glass spot on-scroll">
            <div className="tile-visual trial-line" aria-hidden="true">
              <span className="pill">essai 0,00 €</span>
              <span>→</span>
              <span className="pill paid">7,99 €/mois</span>
            </div>
            <div>
              <h3>Essais devenus payants</h3>
              <p>L’essai gratuit oublié qui s’est transformé en abonnement.</p>
            </div>
          </article>
          <article className="tile tile-mid glass spot on-scroll">
            <p className="zero-bytes" aria-hidden="true">
              0 octet
              <small>envoyé sur Internet</small>
            </p>
            <div>
              <h3>Confidentialité par construction</h3>
              <p>
                Pas de serveur, pas de compte, pas de cookie. L’analyse tourne dans votre navigateur et s’efface quand
                vous fermez l’onglet.
              </p>
            </div>
          </article>
        </div>
      </section>

      <section className="section" aria-labelledby="etapes-titre">
        <div className="section-head on-scroll">
          <span className="kicker">Trois étapes</span>
          <h2 id="etapes-titre">Du relevé à la lettre de résiliation.</h2>
        </div>
        <ol className="steps">
          <li className="glass spot on-scroll">
            <span className="step-dot" aria-hidden="true" />
            <h3>Importez</h3>
            <p>Un export CSV de votre banque ou un relevé PDF. Plusieurs mois d’un coup, c’est encore mieux.</p>
          </li>
          <li className="glass spot on-scroll">
            <span className="step-dot" aria-hidden="true" />
            <h3>Comprenez</h3>
            <p>Coût mensuel et annuel de chaque abonnement, alertes, économies possibles, rappels avant échéance.</p>
          </li>
          <li className="glass spot on-scroll">
            <span className="step-dot" aria-hidden="true" />
            <h3>Résiliez</h3>
            <p>Une lettre prête à envoyer, avec la base légale citée seulement quand elle est certaine.</p>
          </li>
        </ol>
      </section>

      <section className="section on-scroll" aria-labelledby="cta-titre">
        <div className="final-cta glass">
          <h2 id="cta-titre">
            Combien vous coûtent vos <span className="gradient-text">abonnements fantômes</span> ?
          </h2>
          <p className="lead">Testez sans rien risquer avec un relevé entièrement fictif.</p>
          <button type="button" className="button" onClick={() => void trySample()}>
            Lancer l’analyse fictive <span className="arrow" aria-hidden="true">→</span>
          </button>
        </div>
      </section>
    </>
  );
}

import { useId, useState, type DragEvent } from 'react';
import { importFile, ImportError, type Transaction } from '../lib/import';
import { TransactionList } from '../components/TransactionList';
import { DetectedSubscriptions } from '../components/DetectedSubscriptions';
import { useDetection } from '../state/DetectionContext';

interface Props {
  transactions: Transaction[] | null;
  onTransactions: (t: Transaction[] | null) => void;
}

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ok'; profileName: string };

export function ImportPage({ transactions, onTransactions }: Props) {
  const inputId = useId();
  const [status, setStatus] = useState<Status>(
    transactions ? { kind: 'ok', profileName: '' } : { kind: 'idle' },
  );
  const detection = useDetection();
  const [dragging, setDragging] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setStatus({ kind: 'loading' });
    try {
      const res = await importFile(file);
      onTransactions(res.transactions);
      setStatus({ kind: 'ok', profileName: res.profileName });
    } catch (e) {
      onTransactions(null);
      const message =
        e instanceof ImportError ? e.message : 'Ce fichier est illisible. Vérifiez qu’il s’agit bien d’un relevé .csv ou .pdf.';
      setStatus({ kind: 'error', message });
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files[0]);
  }

  return (
    <section>
      <h1>Importez votre relevé bancaire</h1>
      <p className="lead">
        Détectez abonnements oubliés, hausses de prix et doublons. Le fichier est lu dans votre navigateur et n’est
        jamais envoyé.
      </p>

      <div
        className={`dropzone${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          id={inputId}
          className="file-input"
          type="file"
          accept=".csv,.pdf,text/csv,application/pdf"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <label htmlFor={inputId} className="button">
          Choisir un fichier (.csv ou .pdf)
        </label>
        <p>ou glissez-déposez votre relevé ici</p>
      </div>

      <div aria-live="polite" className="status">
        {status.kind === 'loading' && <p>Lecture du fichier…</p>}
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

      {transactions && detection && status.kind !== 'error' && <DetectedSubscriptions result={detection} />}

      {transactions && (
        <>
          <TransactionList transactions={transactions} />
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              onTransactions(null);
              setStatus({ kind: 'idle' });
            }}
          >
            Effacer les données
          </button>
        </>
      )}
    </section>
  );
}

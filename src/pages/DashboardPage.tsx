import { useState } from 'react';
import { PERIOD_LABELS } from '../lib/detect';
import { buildRows, computeSavings, computeTotals, formatEuro, letterHref } from '../lib/dashboard';
import { DEFAULT_LEAD_DAYS, DEFAULT_REMINDER_TIME, REMINDER_LEAD_DAYS, REMINDER_TIMES, buildIcs, type ReminderEvent } from '../lib/reminders';
import { useDetection } from '../state/DetectionContext';

function saveBlob(content: BlobPart, type: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function frDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)),
  );
}

function slug(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'abonnement';
}

interface Props {
  toCancel: ReadonlySet<string>;
  onToggle: (id: string) => void;
}

export function DashboardPage({ toCancel, onToggle }: Props) {
  const detection = useDetection();
  const [leadDays, setLeadDays] = useState<number>(DEFAULT_LEAD_DAYS);
  const [reminderTime, setReminderTime] = useState<string>(DEFAULT_REMINDER_TIME);
  const [status, setStatus] = useState('');

  if (!detection) {
    return (
      <section>
        <header className="page-head reveal">
          <span className="kicker">Tableau de bord</span>
          <h1>Tableau de bord</h1>
        </header>
        <div className="paper-empty glass reveal d1">
          <div>
            <p className="zero-bytes" aria-hidden="true">
              0,00 €<small>en attente d’un relevé</small>
            </p>
            <p data-testid="etat-vide">Aucun relevé importé pour le moment : le tableau de bord se remplit après l’import.</p>
            <a className="button" href="#/">
              Importer un relevé
            </a>
          </div>
        </div>
      </section>
    );
  }

  const rows = buildRows(detection);
  const totals = computeTotals(detection);
  const savings = computeSavings(detection, toCancel);

  const toEvent = (r: (typeof rows)[number]): ReminderEvent => ({
    id: r.id,
    merchant: r.merchant,
    date: r.nextDate,
    amountLabel: formatEuro(r.lastAmount),
  });

  function downloadReminders(list: ReminderEvent[], filename: string) {
    saveBlob(buildIcs(list, { leadDays, time: reminderTime }), 'text/calendar;charset=utf-8', filename);
    setStatus(`Fichier ${filename} téléchargé : ouvrez-le avec votre agenda.`);
  }

  async function downloadReport() {
    setStatus('Génération du PDF…');
    try {
      const { buildReportPdf } = await import('../lib/report');
      const bytes = await buildReportPdf({ rows, totals, savings }, new Date());
      saveBlob(bytes as BlobPart, 'application/pdf', 'bilan-resilia.pdf');
      setStatus('Fichier bilan-resilia.pdf téléchargé.');
    } catch {
      setStatus('Export PDF impossible dans ce navigateur.');
    }
  }

  return (
    <section aria-labelledby="dash-titre">
      <header className="page-head reveal">
        <span className="kicker">Vos abonnements, chiffrés</span>
        <h1 id="dash-titre">Tableau de bord</h1>
      </header>

      <dl className="summary reveal d1" aria-label="Récapitulatif">
        <div className="glass spot">
          <dt>Coût mensuel</dt>
          <dd data-testid="total-mensuel">{formatEuro(totals.monthly)}</dd>
        </div>
        <div className="glass spot">
          <dt>Coût annuel</dt>
          <dd data-testid="total-annuel">{formatEuro(totals.yearly)}</dd>
        </div>
        <div className="glass spot highlight">
          <dt>Économies possibles par an</dt>
          <dd data-testid="economies">{formatEuro(savings.total)}</dd>
        </div>
      </dl>
      <p className="savings-detail">
        Économies : doublons remboursables {formatEuro(savings.duplicates)} + surcoût annuel des hausses de prix{' '}
        {formatEuro(savings.priceIncreases)} + abonnements à résilier {formatEuro(savings.cancelled)}.
      </p>

      {rows.length > 0 && (
        <div className="actions-bar glass">
          <label htmlFor="lead-days">
            Me rappeler{' '}
            <select id="lead-days" value={leadDays} onChange={(e) => setLeadDays(Number(e.target.value))}>
              {REMINDER_LEAD_DAYS.map((n) => (
                <option key={n} value={n}>
                  {n} jour{n > 1 ? 's' : ''} avant
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="reminder-time">
            Heure du rappel{' '}
            <select id="reminder-time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)}>
              {REMINDER_TIMES.map((t) => (
                <option key={t} value={t}>
                  {t.replace(':', ' h ')}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="button secondary small-button" onClick={() => downloadReminders(rows.map(toEvent), 'rappels-resilia.ics')}>
            Tous les rappels (.ics)
          </button>
          <button type="button" className="button small-button" onClick={() => void downloadReport()}>
            Exporter le bilan (PDF)
          </button>
        </div>
      )}
      {rows.length > 0 && (
        <p className="muted small">
          Les rappels sont de simples fichiers de calendrier créés dans votre navigateur : RÉSILIA n’envoie aucune notification et ne
          conserve rien, c’est votre agenda qui vous prévient. Les dates sont des estimations à vérifier.
        </p>
      )}
      <p className="sr-only" role="status" data-testid="statut-export">{status}</p>

      {rows.length === 0 ? (
        <p>Aucun abonnement détecté dans ce relevé.</p>
      ) : (
        <div className="table-wrap stack-table" role="region" aria-label="Abonnements par coût annuel" tabIndex={0}>
          <table className="dash-table">
            <caption>Abonnements triés par coût annuel</caption>
            <thead>
              <tr>
                <th scope="col">Abonnement</th>
                <th scope="col" className="num">Mensuel</th>
                <th scope="col" className="num">Annuel</th>
                <th scope="col">Prochaine échéance</th>
                <th scope="col">Part du coût annuel</th>
                <th scope="col">Je veux résilier</th>
                <th scope="col">Lettre</th>
                <th scope="col">Rappel</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const checkId = `resilier-${r.id}`;
                return (
                  <tr key={r.id} data-testid={`ligne-${r.id}`} className={toCancel.has(r.id) ? 'is-cancelled' : undefined}>
                    <th scope="row">
                      {r.merchant}
                      <span className="period">{PERIOD_LABELS[r.period]}</span>
                    </th>
                    <td className="num" data-label="Mensuel">{formatEuro(r.monthlyCost)}</td>
                    <td className="num" data-label="Annuel">{formatEuro(r.yearlyCost)}</td>
                    <td data-testid={`echeance-${r.id}`} data-label="Échéance">
                      <time className="nowrap" dateTime={r.nextDate}>{frDay(r.nextDate)}</time>
                    </td>
                    <td data-label="Part">
                      <div className="bar-row">
                        <div className="bar-track" aria-hidden="true">
                          <div className="bar-fill" style={{ width: `${r.barPercent}%` }} />
                        </div>
                        <span className="bar-label">{formatEuro(r.yearlyCost)}</span>
                      </div>
                    </td>
                    <td data-label="Résilier">
                      <label htmlFor={checkId} className="check">
                        <input
                          id={checkId}
                          type="checkbox"
                          checked={toCancel.has(r.id)}
                          onChange={() => onToggle(r.id)}
                        />{' '}
                        Je veux résilier<span className="sr-only"> {r.merchant}</span>
                      </label>
                    </td>
                    <td data-label="Lettre">
                      <a className="button small-button" href={letterHref(r.merchant)}>
                        Générer la lettre<span className="sr-only"> pour {r.merchant}</span>
                      </a>
                    </td>
                    <td data-label="Rappel">
                      <button
                        type="button"
                        className="button secondary small-button"
                        onClick={() => downloadReminders([toEvent(r)], `rappel-${slug(r.merchant)}.ics`)}
                      >
                        Ajouter un rappel<span className="sr-only"> pour {r.merchant}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

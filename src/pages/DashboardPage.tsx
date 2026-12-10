import { PERIOD_LABELS } from '../lib/detect';
import { buildRows, computeSavings, computeTotals, formatEuro, letterHref } from '../lib/dashboard';
import { useDetection } from '../state/DetectionContext';

interface Props {
  toCancel: ReadonlySet<string>;
  onToggle: (id: string) => void;
}

export function DashboardPage({ toCancel, onToggle }: Props) {
  const detection = useDetection();

  if (!detection) {
    return (
      <section>
        <h1>Tableau de bord</h1>
        <p data-testid="etat-vide">Aucun relevé importé pour le moment : le tableau de bord se remplit après l’import.</p>
        <p>
          <a className="button" href="#/">
            Importer un relevé
          </a>
        </p>
      </section>
    );
  }

  const rows = buildRows(detection);
  const totals = computeTotals(detection);
  const savings = computeSavings(detection, toCancel);

  return (
    <section aria-labelledby="dash-titre">
      <h1 id="dash-titre">Tableau de bord</h1>

      <dl className="summary" aria-label="Récapitulatif">
        <div>
          <dt>Coût mensuel</dt>
          <dd data-testid="total-mensuel">{formatEuro(totals.monthly)}</dd>
        </div>
        <div>
          <dt>Coût annuel</dt>
          <dd data-testid="total-annuel">{formatEuro(totals.yearly)}</dd>
        </div>
        <div className="highlight">
          <dt>Économies possibles par an</dt>
          <dd data-testid="economies">{formatEuro(savings.total)}</dd>
        </div>
      </dl>
      <p className="muted">
        Économies : doublons remboursables {formatEuro(savings.duplicates)} + surcoût annuel des hausses de prix{' '}
        {formatEuro(savings.priceIncreases)} + abonnements à résilier {formatEuro(savings.cancelled)}.
      </p>

      {rows.length === 0 ? (
        <p>Aucun abonnement détecté dans ce relevé.</p>
      ) : (
        <div className="table-wrap" role="region" aria-label="Abonnements par coût annuel" tabIndex={0}>
          <table className="dash-table">
            <caption>Abonnements triés par coût annuel</caption>
            <thead>
              <tr>
                <th scope="col">Abonnement</th>
                <th scope="col" className="num">Mensuel</th>
                <th scope="col" className="num">Annuel</th>
                <th scope="col">Part du coût annuel</th>
                <th scope="col">Je veux résilier</th>
                <th scope="col">Lettre</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const checkId = `resilier-${r.id}`;
                return (
                  <tr key={r.id} data-testid={`ligne-${r.id}`}>
                    <th scope="row">
                      {r.merchant}
                      <span className="muted small"> · {PERIOD_LABELS[r.period]}</span>
                    </th>
                    <td className="num">{formatEuro(r.monthlyCost)}</td>
                    <td className="num">{formatEuro(r.yearlyCost)}</td>
                    <td>
                      <div className="bar-row">
                        <div className="bar-track" aria-hidden="true">
                          <div className="bar-fill" style={{ width: `${r.barPercent}%` }} />
                        </div>
                        <span className="bar-label">{formatEuro(r.yearlyCost)}</span>
                      </div>
                    </td>
                    <td>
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
                    <td>
                      <a className="button small-button" href={letterHref(r.merchant)}>
                        Générer la lettre<span className="sr-only"> pour {r.merchant}</span>
                      </a>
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

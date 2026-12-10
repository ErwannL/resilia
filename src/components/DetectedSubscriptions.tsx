import {
  ALERT_LABELS,
  MIN_CONFIDENCE,
  PERIOD_LABELS,
  type Alert,
  type DetectionResult,
} from '../lib/detect';
import { letterHref } from '../lib/dashboard';

const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

const ALERT_ICON: Record<Alert['type'], string> = {
  price_increase: '▲',
  duplicate: '⧉',
  trial_converted: '⚠',
};

export function DetectedSubscriptions({ result }: { result: DetectionResult }) {
  const likely = result.subscriptions.filter((s) => s.confidence >= MIN_CONFIDENCE);
  const alertsBySub = new Map<string, Alert[]>();
  for (const a of result.alerts) alertsBySub.set(a.subscriptionId, [...(alertsBySub.get(a.subscriptionId) ?? []), a]);

  return (
    <section aria-labelledby="abos-titre" className="detected">
      <div className="section-head">
        <span className="kicker">Prélèvements récurrents</span>
        <h2 id="abos-titre">Abonnements détectés</h2>
        {likely.length > 0 && (
          <p className="muted">
            {likely.length} abonnement{likely.length > 1 ? 's' : ''} probable{likely.length > 1 ? 's' : ''}
            {result.alerts.length > 0
              ? `, ${result.alerts.length} alerte${result.alerts.length > 1 ? 's' : ''} à examiner`
              : ''}
            .
          </p>
        )}
      </div>

      {likely.length === 0 ? (
        <p>Aucun abonnement détecté dans ce relevé.</p>
      ) : (
        <>
          {result.alerts.length > 0 && (
            <ul className="alerts" aria-label="Détail des alertes">
              {result.alerts.map((a) => (
                <li key={a.id} className={`glass ${a.type}`}>
                  <strong>
                    <span aria-hidden="true">{ALERT_ICON[a.type]} </span>
                    {ALERT_LABELS[a.type]}
                  </strong>{' '}
                  : {a.message}
                </li>
              ))}
            </ul>
          )}

          <div className="table-wrap stack-table" role="region" aria-label="Abonnements détectés" tabIndex={0}>
            <table>
              <caption>Abonnements détectés</caption>
              <thead>
                <tr>
                  <th scope="col">Marchand</th>
                  <th scope="col">Périodicité</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                  <th scope="col">Confiance</th>
                  <th scope="col">Alertes</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {likely.map((s) => {
                  const alerts = alertsBySub.get(s.id) ?? [];
                  return (
                    <tr key={s.id} data-testid={`abo-${s.id}`}>
                      <th scope="row">{s.merchant}</th>
                      <td data-label="Périodicité">{PERIOD_LABELS[s.period]}</td>
                      <td data-label="Montant" className="num">
                        {s.amountKind === 'variable' ? (
                          <>
                            ≈ {money.format(s.averageAmount)}
                            <span className="period">montant variable</span>
                          </>
                        ) : (
                          money.format(s.lastAmount)
                        )}
                      </td>
                      <td data-label="Confiance" title={s.reasons.join(' ')}>
                        <span className="confidence">
                          <span className="confidence-meter" aria-hidden="true">
                            <span style={{ width: `${s.confidence}%` }} />
                          </span>
                          <span className="figure">{s.confidence} %</span>
                        </span>
                      </td>
                      <td data-label="Alertes">
                        {alerts.length === 0 ? (
                          <span className="muted">Aucune</span>
                        ) : (
                          <ul className="badges">
                            {alerts.map((a) => (
                              <li key={a.id} className={`badge badge-${a.type}`}>
                                <span aria-hidden="true">{ALERT_ICON[a.type]}</span>
                                {ALERT_LABELS[a.type]}
                                {a.signal.type === 'price_increase' && ` (+${String(a.signal.percent).replace('.', ',')} %)`}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td data-label="Action">
                        <a className="button ghost small-button" href={letterHref(s.merchant)}>
                          Résilier<span className="sr-only"> {s.merchant}</span>
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <details>
            <summary>Pourquoi ces scores ?</summary>
            <ul>
              {likely.map((s) => (
                <li key={s.id}>
                  <strong>{s.merchant}</strong> ({s.confidence} %) : {s.reasons.join(' ')}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      <div className="cta-row">
        <a className="button" href="#/tableau">
          Passer au tableau de bord <span className="arrow" aria-hidden="true">→</span>
        </a>
      </div>
    </section>
  );
}

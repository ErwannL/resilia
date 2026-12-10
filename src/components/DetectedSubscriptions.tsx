import {
  ALERT_LABELS,
  MIN_CONFIDENCE,
  PERIOD_LABELS,
  type Alert,
  type DetectionResult,
} from '../lib/detect';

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
      <h2 id="abos-titre">Abonnements détectés</h2>
      {likely.length === 0 ? (
        <p>Aucun abonnement détecté dans ce relevé.</p>
      ) : (
        <>
          <p>
            {likely.length} abonnement{likely.length > 1 ? 's' : ''} probable{likely.length > 1 ? 's' : ''}
            {result.alerts.length > 0
              ? `, ${result.alerts.length} alerte${result.alerts.length > 1 ? 's' : ''} à examiner`
              : ''}
            .
          </p>
          <div className="table-wrap" role="region" aria-label="Abonnements détectés" tabIndex={0}>
            <table>
              <caption>Abonnements détectés</caption>
              <thead>
                <tr>
                  <th scope="col">Marchand</th>
                  <th scope="col">Périodicité</th>
                  <th scope="col" className="num">
                    Montant
                  </th>
                  <th scope="col" className="num">
                    Confiance
                  </th>
                  <th scope="col">Alertes</th>
                </tr>
              </thead>
              <tbody>
                {likely.map((s) => (
                  <tr key={s.id} data-testid={`abo-${s.id}`}>
                    <th scope="row">{s.merchant}</th>
                    <td>{PERIOD_LABELS[s.period]}</td>
                    <td className="num">{money.format(s.lastAmount)}</td>
                    <td className="num" title={s.reasons.join(' ')}>
                      {s.confidence} %
                    </td>
                    <td>
                      {(alertsBySub.get(s.id) ?? []).length === 0 ? (
                        <span className="muted">Aucune</span>
                      ) : (
                        <ul className="badges">
                          {(alertsBySub.get(s.id) ?? []).map((a) => (
                            <li key={a.id} className={`badge badge-${a.type}`}>
                              <span aria-hidden="true">{ALERT_ICON[a.type]} </span>
                              {ALERT_LABELS[a.type]}
                              {a.signal.type === 'price_increase' && ` (+${String(a.signal.percent).replace('.', ',')} %)`}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.alerts.length > 0 && (
            <>
              <h3>Détail des alertes</h3>
              <ul className="alert-list">
                {result.alerts.map((a) => (
                  <li key={a.id}>
                    <strong>{ALERT_LABELS[a.type]}</strong> : {a.message}
                  </li>
                ))}
              </ul>
            </>
          )}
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
      <p>
        <a className="button" href="#/tableau">
          Voir le tableau de bord
        </a>
      </p>
    </section>
  );
}

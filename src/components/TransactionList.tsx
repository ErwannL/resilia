import type { Transaction } from '../lib/import';

const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

function formatDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

export function TransactionList({ transactions }: { transactions: Transaction[] }) {
  return (
    <div className="table-wrap tall" role="region" aria-label="Transactions importées" tabIndex={0}>
      <table>
        <caption>Transactions importées</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Libellé</th>
            <th scope="col" className="num">
              Montant
            </th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((t) => (
            <tr key={t.id}>
              <td>{formatDate(t.date)}</td>
              <td>{t.label}</td>
              <td className={`num ${t.amount < 0 ? 'debit' : 'credit'}`}>{money.format(t.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

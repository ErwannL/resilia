import { useEffect, useMemo, useRef, useState } from 'react';
import { ImportPage } from './pages/ImportPage';
import { Placeholder } from './pages/Placeholder';
import { ROUTES, useHashRoute } from './router';
import type { Transaction } from './lib/import';
import { detectSubscriptions } from './lib/detect';
import { DetectionContext } from './state/DetectionContext';

export function App() {
  const route = useHashRoute();
  // Les transactions restent en mémoire uniquement : jamais stockées, jamais envoyées.
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const detection = useMemo(() => (transactions ? detectSubscriptions(transactions) : null), [transactions]);
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    mainRef.current?.focus();
  }, [route]);

  const current = ROUTES.find((r) => r.path === route);

  return (
    <DetectionContext.Provider value={detection}>
      <a className="skip-link" href="#contenu" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
        Aller au contenu
      </a>
      <header className="site-header">
        <a className="brand" href="#/" aria-label="RÉSILIA, accueil">
          RÉSILIA
        </a>
        <nav aria-label="Navigation principale">
          <ul>
            {ROUTES.map((r) => (
              <li key={r.path}>
                <a href={`#${r.path}`} aria-current={r.path === route ? 'page' : undefined}>
                  {r.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="contenu" ref={mainRef} tabIndex={-1}>
        {route === '/' ? (
          <ImportPage transactions={transactions} onTransactions={setTransactions} />
        ) : (
          <Placeholder title={current?.label ?? ''} />
        )}
      </main>
      <footer className="site-footer">
        <p>Vos relevés sont traités dans votre navigateur : aucune donnée n’est envoyée.</p>
      </footer>
    </DetectionContext.Provider>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImportPage } from './pages/ImportPage';
import { Placeholder } from './pages/Placeholder';
import { LetterPage } from './pages/LetterPage';
import { LegalNoticePage } from './pages/LegalNoticePage';
import { PrivacyPage } from './pages/PrivacyPage';
import { SiteFooter } from './components/SiteFooter';
import { ROUTES, useHashRoute } from './router';
import type { Transaction } from './lib/import';
import { detectSubscriptions } from './lib/detect';
import { DashboardPage } from './pages/DashboardPage';
import { PrivacyBanner } from './components/PrivacyBanner';
import { DetectionContext } from './state/DetectionContext';

export function App() {
  const route = useHashRoute();
  // Les transactions restent en mémoire uniquement : jamais stockées, jamais envoyées.
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const detection = useMemo(() => (transactions ? detectSubscriptions(transactions) : null), [transactions]);
  // Abonnements cochés « à résilier » : en mémoire uniquement.
  const [toCancel, setToCancel] = useState<ReadonlySet<string>>(new Set());
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    mainRef.current?.focus();
  }, [route]);

  const toggleCancel = (id: string) =>
    setToCancel((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const clearAll = () => {
    setTransactions(null);
    setToCancel(new Set());
    window.location.hash = '#/';
  };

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
      <PrivacyBanner onClear={clearAll} />
      <main id="contenu" ref={mainRef} tabIndex={-1}>
        {route === '/' ? (
          <ImportPage transactions={transactions} onTransactions={setTransactions} />
        ) : route === '/tableau' ? (
          <DashboardPage toCancel={toCancel} onToggle={toggleCancel} />
        ) : route === '/lettre' ? (
          <LetterPage />
        ) : route === '/mentions-legales' ? (
          <LegalNoticePage />
        ) : route === '/confidentialite' ? (
          <PrivacyPage />
        ) : (
          <Placeholder title={current?.label ?? ''} />
        )}
      </main>
      <SiteFooter />
    </DetectionContext.Provider>
  );
}

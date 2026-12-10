import { useEffect, useMemo, useRef, useState } from 'react';
import { ImportPage } from './pages/ImportPage';
import { LetterPage } from './pages/LetterPage';
import { LegalNoticePage } from './pages/LegalNoticePage';
import { PrivacyPage } from './pages/PrivacyPage';
import { SiteFooter } from './components/SiteFooter';
import { LogoMark } from './components/Logo';
import { ROUTES, useHashRoute } from './router';
import type { Transaction } from './lib/import';
import { detectSubscriptions } from './lib/detect';
import { DashboardPage } from './pages/DashboardPage';
import { PrivacyBanner } from './components/PrivacyBanner';
import { VaultPanel } from './components/VaultPanel';
import { DetectionContext } from './state/DetectionContext';

/** Halo qui suit le pointeur sur les surfaces `.spot` (décoratif, sans effet si le pointeur est absent). */
function useSpotlight(): void {
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target.closest<HTMLElement>('.spot') : null;
      if (!target) return;
      const r = target.getBoundingClientRect();
      target.style.setProperty('--mx', `${e.clientX - r.left}px`);
      target.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
}

export function App() {
  const route = useHashRoute();
  // Les transactions restent en mémoire, jamais envoyées. Seul le coffre chiffré OPTIONNEL (consentement) les persiste.
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const detection = useMemo(() => (transactions ? detectSubscriptions(transactions) : null), [transactions]);
  // Abonnements cochés « à résilier » : en mémoire uniquement.
  const [toCancel, setToCancel] = useState<ReadonlySet<string>>(new Set());
  const [vaultPresent, setVaultPresent] = useState(false);
  const [deletePrompt, setDeletePrompt] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);
  useSpotlight();

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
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
    if (vaultPresent) setDeletePrompt(true);
    window.location.hash = '#/';
  };

  return (
    <DetectionContext.Provider value={detection}>
      <div className="aurora" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="grid-lines" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      <a
        className="skip-link"
        href="#contenu"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Aller au contenu
      </a>
      <header className="site-header">
        <a className="brand" href="#/" aria-label="RÉSILIA, accueil">
          <LogoMark />
          RÉSILIA
        </a>
        <nav aria-label="Navigation principale">
          <ul>
            {ROUTES.filter((r) => r.nav).map((r) => (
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
      {route === '/' && (
        <VaultPanel
          transactions={transactions}
          toCancel={toCancel}
          onRestore={(p) => {
            setTransactions(p.transactions);
            setToCancel(new Set(p.toCancel));
          }}
          present={vaultPresent}
          onPresence={setVaultPresent}
          deletePrompt={deletePrompt}
          onDeletePrompt={setDeletePrompt}
        />
      )}
      <main id="contenu" ref={mainRef} tabIndex={-1}>
        {route === '/tableau' ? (
          <DashboardPage toCancel={toCancel} onToggle={toggleCancel} />
        ) : route === '/lettre' ? (
          <LetterPage />
        ) : route === '/mentions-legales' ? (
          <LegalNoticePage />
        ) : route === '/confidentialite' ? (
          <PrivacyPage />
        ) : (
          <ImportPage transactions={transactions} onTransactions={setTransactions} onClear={clearAll} />
        )}
      </main>
      <SiteFooter />
    </DetectionContext.Provider>
  );
}

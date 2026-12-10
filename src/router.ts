import { useEffect, useState } from 'react';

export const ROUTES = [
  { path: '/', label: 'Import' },
  { path: '/tableau', label: 'Tableau de bord' },
  { path: '/lettre', label: 'Lettre de résiliation' },
  { path: '/mentions-legales', label: 'Mentions légales' },
  { path: '/confidentialite', label: 'Confidentialité' },
] as const;

export type RoutePath = (typeof ROUTES)[number]['path'];

export function parseHash(hash: string): RoutePath {
  // La partie « ?query » (ex. #/lettre?merchant=…) n'intervient pas dans le choix de la page.
  const p = (hash.replace(/^#/, '').split('?')[0] ?? '') || '/';
  return ROUTES.find((r) => r.path === p)?.path ?? '/';
}

export function useHashRoute(): RoutePath {
  const [route, setRoute] = useState<RoutePath>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

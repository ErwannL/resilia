import { defineConfig, devices } from '@playwright/test';

// PW_PORT (optionnel) : port du serveur de test, pour lancer plusieurs suites en parallèle.
const port = Number(process.env.PW_PORT ?? 4173);
// PW_CHROMIUM_PATH (optionnel) : chemin d'un Chromium préinstallé si le navigateur
// attendu par Playwright est introuvable. Sans la variable : comportement par défaut.
const executablePath = process.env.PW_CHROMIUM_PATH;
// PW_BROWSERS (optionnel) : liste séparée par des virgules (ex. « chromium »). Par défaut : les trois moteurs.
const wanted = (process.env.PW_BROWSERS ?? 'chromium,firefox,webkit').split(',').map((s) => s.trim());

const all = [
  {
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      ...(executablePath ? { launchOptions: { executablePath } } : {}),
    },
  },
  { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  { name: 'webkit', use: { ...devices['Desktop Safari'] } },
];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
  },
  projects: all.filter((p) => wanted.includes(p.name)),
  webServer: {
    command: `npm run build && npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

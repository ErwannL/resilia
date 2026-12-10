import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// La Content-Security-Policy est posée par balise meta dans index.html.
export default defineConfig({
  plugins: [react()],
  // Aucun asset en data: URI : la CSP (font-src → 'self') bloquerait les polices inlinées.
  build: { assetsInlineLimit: 0 },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});

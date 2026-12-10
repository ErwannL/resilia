import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// La Content-Security-Policy est posée par balise meta dans index.html.
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});

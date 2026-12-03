import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative adresser, spillet ligger under /spil/tog/ på portalens domæne og må ikke vide det (docs/spil-regler.md i mini-games).
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  // Browsertests i e2e/ køres med "npm run e2e" mod en kørende vært, ikke af vitest.
  test: { include: ['src/**/*.test.ts'] },
});

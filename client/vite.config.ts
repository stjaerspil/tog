import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Spillet ligger på https://stjaerspillet.dk/spil/tog/. Absolutte adresser, så filerne også findes, når siden åbnes
  // som /spil/tog uden skråstreg (Martin 3/12-2026; her går det forud for "relativ base" i spil-reglerne).
  base: '/spil/tog/',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  // Browsertests i e2e/ køres med "npm run e2e" mod en kørende vært, ikke af vitest.
  test: { include: ['src/**/*.test.ts'] },
});

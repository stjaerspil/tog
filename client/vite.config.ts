import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative adresser, så spillet virker både i roden af eget subdomæne og under en sti (fx /spil/tog/ på portalen).
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  // Browsertests i e2e/ køres med "npm run e2e" mod en kørende vært, ikke af vitest.
  test: { include: ['src/**/*.test.ts'] },
});

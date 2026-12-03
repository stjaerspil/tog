# Tog: regler for arbejdet

- Spillet ligger på `https://stjaerspillet.dk/spil/tog/`. Følg de fælles regler i stjaerspil/mini-games `docs/spil-regler.md`
  (portalen fra roden, lagernøgler `stjaer:tog:...`, intet manifest). De går forud for `docs/portal-api.md`.
  Undtagelse (Martin 3/12-2026): Vite bygger med `base: '/spil/tog/'`, så `/spil/tog` uden skråstreg også virker, og `public/sti.js` sender den videre til `/spil/tog/`.
- Læs [docs/plan.md](docs/plan.md) (afsnit 12 går forud for resten) og [docs/portal-api.md](docs/portal-api.md).
- Svar og skriv på dansk. Kode, tests og kommentarer på dansk, som i stjaerspil/age-of-stjaer.
- Små PR'er. Hver PR: acceptkrav først, tests, browsertest med skærmbilleder, licenstjek, review, merge, tjek live.
  PR'er merges og deployes uden at vente på Martin, når CI er grøn.
- Kun gratis og open source pakker. `node tools/licenstjek.mjs` skal være grøn (når den findes).
- Børnene kan ikke læse: ingen tekst i spillet, kun billeder, tal og tale. Knapper mindst 64 punkter.
- Alt skal kunne bruges med fingre alene: ingen hover, højreklik eller tastatur.
- `client/src/core/` må ikke importere Phaser eller DOM.
- Streng CSP fra værten: ingen inline scripts, ingen `style="..."`, intet hentet udefra ud over portalen.
- Værten må aldrig logge cookies eller request-headers.
- Ingen hemmeligheder i repoet eller chatten. Repoet er offentligt. Kun miljøvariabler i Coolify.
- Kode genbrugt fra stjaerspil/age-of-stjaer kopieres hertil med en linje øverst: `// Kopieret fra age-of-stjaer @ <commit>`.
  Age Of Stjær må ikke ændres for Togs skyld.
- `client/public/shared/` er en kopi fra stjaerspil/mini-games. Ret dér og kopiér hertil.
- `stjaerspil/borgvogterne` (version 1) må ikke ændres.
- Coolify-appen `tog.stjaerspillet.dk` (uuid `ghwjyqx6nxfeo6ysy2gmtuho`) bygger `Dockerfile` på `main`, port 8080, health `/healthz`.
